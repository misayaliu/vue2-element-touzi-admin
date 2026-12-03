<template>
  <div class="packing-page">
    <div class="packing-toolbar">
      <div>
        <h2>我的待打包</h2>
        <p>只显示当前登录人认领、采购完成且捷达尚未打包的商品。</p>
      </div>
      <div class="toolbar-actions">
        <el-input
          v-model.trim="keyword"
          size="small"
          clearable
          prefix-icon="el-icon-search"
          placeholder="订单号 / SKU / 商品名"
        />
        <el-input
          v-model.trim="expressCode"
          size="small"
          class="express-code"
          placeholder="物流商代码"
          title="捷达物流商代码，默认 other"
        >
          <template slot="prepend">物流代码</template>
        </el-input>
        <el-upload
          action=""
          accept="image/jpeg,image/png,image/webp"
          :show-file-list="false"
          :http-request="recognizeScreenshot"
          :before-upload="beforeScreenshotUpload"
        >
          <el-button
            size="small"
            type="primary"
            icon="el-icon-camera"
            :loading="recognizing"
          >识别供应商截图</el-button>
        </el-upload>
        <el-button size="small" icon="el-icon-refresh" :loading="loading" @click="loadQueue">刷新</el-button>
      </div>
    </div>

    <el-alert
      v-if="ocrMessage"
      class="ocr-result"
      :type="ocrType"
      :closable="true"
      show-icon
      :title="ocrMessage"
      @close="ocrMessage = ''"
    />

    <el-alert
      v-if="!loading && rows.length"
      type="info"
      :closable="false"
      show-icon
      :title="`共 ${groupedOrders.length} 个订单、${rows.length} 件商品待处理；同一订单已合并显示。`"
    />

    <div v-loading="loading" class="packing-list">
      <section v-for="(order, orderIndex) in groupedOrders" :key="order.orderSn" class="packing-order">
        <header class="order-header">
          <div class="queue-index">{{ orderIndex + 1 }}</div>
          <div class="order-info">
            <strong>{{ order.orderSn }}</strong>
            <span>{{ order.shopName || '-' }} · {{ order.country || '-' }}</span>
          </div>
          <span class="order-deadline">截止：{{ order.autoCancelTime || '-' }}</span>
          <el-tag size="small" type="info">{{ order.items.length }} 件商品</el-tag>
          <el-button
            size="small"
            type="success"
            icon="el-icon-s-promotion"
            :loading="!!shipping[order.orderSn]"
            @click="shipOrder(order)"
          >直接发货</el-button>
        </header>
        <div v-for="row in order.items" :key="rowKey(row)" class="packing-item">
          <el-image class="product-image" :src="row.imageUrl" fit="cover">
            <div slot="error" class="image-error"><i class="el-icon-picture-outline" /></div>
          </el-image>
          <div class="product-info">
            <strong>{{ row.itemName || '未命名商品' }}</strong>
            <span>{{ row.variationName || row.modelSku || '-' }}</span>
            <span>SKU：{{ row.modelSku || '-' }}　数量：{{ row.quantity || 1 }}</span>
          </div>
          <div class="packing-status">
            <el-tag size="mini" :type="displayStatusType(row)">{{ displayStatus(row) }}</el-tag>
            <span>负责人：{{ row.assigneeName || '未认领' }}</span>
            <span v-if="row.trackingNo">运单：{{ row.trackingNo }}</span>
            <span v-if="row.boundStockCode">库存编码：{{ row.boundStockCode }}</span>
          </div>
          <div v-if="row.editable" class="tracking-entry">
            <el-input
              v-model.trim="trackingValues[rowKey(row)]"
              class="tracking-input"
              clearable
              autocomplete="off"
              :placeholder="row.registered ? '修改已登记运单号，按 Enter' : '扫描或粘贴运单号，按 Enter'"
              @keyup.enter.native="submit(row)"
            >
              <el-button
                slot="append"
                :loading="!!submitting[rowKey(row)]"
                @click="submit(row)"
              >{{ row.registered ? '修改' : '回填' }}</el-button>
            </el-input>
          </div>
          <div v-else class="readonly-entry">
            {{ row.ownedByCurrentUser ? '当前状态不可修改' : '非本人负责，只读' }}
          </div>
        </div>
      </section>
      <el-empty v-if="!loading && !groupedOrders.length" :description="rows.length ? '没有匹配的订单' : '当前没有需要你打包的商品'" />
    </div>
  </div>
</template>

<script>
import { getMyPackingQueue, submitJdTracking, recognizePackingScreenshot, shipJdPackingOrder } from '@/api/jdPacking'

export default {
  name: 'JdPackingQueue',
  data() {
    return {
      loading: false,
      rows: [],
      keyword: '',
      expressCode: window.sessionStorage.getItem('jdPackingExpressCode') || 'other',
      trackingValues: {},
      submitting: {},
      shipping: {},
      recognizing: false,
      ocrMessage: '',
      ocrType: 'success'
    }
  },
  computed: {
    groupedOrders() {
      const keyword = this.keyword.trim().toLowerCase()
      const orders = new Map()
      this.rows.forEach(row => {
        const orderSn = String(row.orderSn || '')
        if (!orders.has(orderSn)) {
          orders.set(orderSn, {
            orderSn,
            shopName: row.shopName,
            country: row.country,
            autoCancelTime: row.autoCancelTime,
            items: []
          })
        }
        orders.get(orderSn).items.push(row)
      })
      const result = Array.from(orders.values())
      if (!keyword) return result
      return result.filter(order => [order.orderSn, order.shopName, order.country]
        .concat(...order.items.map(row => [row.itemName, row.variationName, row.modelSku]))
        .some(value => String(value || '').toLowerCase().includes(keyword)))
    }
  },
  watch: {
    expressCode(value) {
      window.sessionStorage.setItem('jdPackingExpressCode', value || 'other')
    }
  },
  mounted() {
    this.loadQueue()
  },
  methods: {
    rowKey(row) {
      return `${row.assignId}:${row.jdItemId}`
    },
    beforeScreenshotUpload(file) {
      const supported = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
      if (!supported) {
        this.ocrType = 'error'
        this.ocrMessage = '仅支持 JPG、PNG、WEBP 图片'
        return false
      }
      if (file.size > 10 * 1024 * 1024) {
        this.ocrType = 'error'
        this.ocrMessage = '截图不能超过 10MB'
        return false
      }
      return true
    },
    async recognizeScreenshot(options) {
      this.recognizing = true
      this.ocrMessage = ''
      try {
        const response = await recognizePackingScreenshot(options.file)
        const result = response.data || {}
        const matches = Array.isArray(result.matches) ? result.matches : []
        const queueOrders = new Map()
        this.rows.forEach(row => {
          const orderSn = this.normalizeOrderSn(row.orderSn)
          if (!queueOrders.has(orderSn)) queueOrders.set(orderSn, [])
          queueOrders.get(orderSn).push(row)
        })
        const matchedOrders = new Set()
        let filledItems = 0
        const unmatchedOrders = []
        matches.forEach(match => {
          const orderSn = this.normalizeOrderSn(match.orderSn)
          const rows = queueOrders.get(orderSn)
          if (!rows || !rows.length || !match.trackingNo) {
            if (match.orderSn) unmatchedOrders.push(match.orderSn)
            return
          }
          matchedOrders.add(orderSn)
          rows.filter(row => row.editable).forEach(row => {
            this.$set(this.trackingValues, this.rowKey(row), String(match.trackingNo).replace(/\s+/g, ''))
            filledItems += 1
          })
        })
        if (matchedOrders.size) {
          this.ocrType = unmatchedOrders.length ? 'warning' : 'success'
          this.ocrMessage = `已识别并填入 ${matchedOrders.size} 个订单、${filledItems} 件商品，请确认后回填${unmatchedOrders.length ? `；${unmatchedOrders.length} 个订单不在当前队列` : ''}`
          await this.focusFirstFilled()
        } else {
          this.ocrType = 'warning'
          this.ocrMessage = matches.length ? '识别出的订单不在当前待打包队列' : '没有识别到可用的订单号和运单号'
        }
        if (options.onSuccess) options.onSuccess(response)
      } catch (error) {
        this.ocrType = 'error'
        this.ocrMessage = '图片识别失败，请重试或手工填写'
        if (options.onError) options.onError(error)
      } finally {
        this.recognizing = false
      }
    },
    normalizeOrderSn(value) {
      return String(value || '').replace(/\s+/g, '').toUpperCase()
    },
    async loadQueue() {
      this.loading = true
      try {
        const response = await getMyPackingQueue()
        this.rows = response.data || []
        this.rows.forEach(row => {
          if (row.editable && row.trackingNo) {
            this.$set(this.trackingValues, this.rowKey(row), String(row.trackingNo).replace(/\s+/g, ''))
          }
        })
        await this.focusFirst()
      } finally {
        this.loading = false
      }
    },
    async submit(row) {
      const key = this.rowKey(row)
      const wasRegistered = !!row.registered
      const trackingNo = String(this.trackingValues[key] || '').replace(/\s+/g, '')
      if (!trackingNo) {
        this.$message.warning('请先输入运单号')
        return
      }
      if (this.submitting[key]) return
      this.$set(this.submitting, key, true)
      try {
        await submitJdTracking({
          assignId: row.assignId,
          orderSn: row.orderSn,
          jdItemId: row.jdItemId,
          trackingNo,
          expressCode: this.expressCode || 'other'
        })
        this.$set(row, 'trackingNo', trackingNo)
        this.$set(row, 'registered', true)
        this.$set(row, 'packingStatus', '物流已登记')
        this.$message.success(wasRegistered
          ? `运单号已修改为 ${trackingNo}`
          : `运单号 ${trackingNo} 已回填捷达`)
      } finally {
        this.$delete(this.submitting, key)
      }
    },
    async shipOrder(order) {
      if (this.shipping[order.orderSn]) return
      const trackings = order.items
        .filter(row => row.editable && String(this.trackingValues[this.rowKey(row)] || '').trim())
        .map(row => ({
          assignId: row.assignId,
          orderSn: row.orderSn,
          jdItemId: row.jdItemId,
          trackingNo: String(this.trackingValues[this.rowKey(row)] || '').replace(/\s+/g, ''),
          expressCode: this.expressCode || 'other'
        }))
      this.$set(this.shipping, order.orderSn, true)
      try {
        await shipJdPackingOrder({ orderSn: order.orderSn, trackings })
        this.rows = this.rows.filter(row => row.orderSn !== order.orderSn)
        order.items.forEach(row => this.$delete(this.trackingValues, this.rowKey(row)))
        this.$message.success(`订单 ${order.orderSn} 已提交捷达发货`)
      } finally {
        this.$delete(this.shipping, order.orderSn)
      }
    },
    isReady(row) {
      return !!(row.registered || row.trackingNo ||
        (row.stockMatchStatus === '已匹配' && !row.stockShortage))
    },
    displayStatus(row) {
      if (this.isReady(row)) return '已就绪'
      return '待处理'
    },
    displayStatusType(row) {
      if (this.isReady(row)) return 'success'
      return 'info'
    },
    async focusFirst() {
      await this.$nextTick()
      const input = this.$el && this.$el.querySelector('.tracking-input input:not([disabled])')
      if (input) input.focus()
    },
    async focusFirstFilled() {
      await this.$nextTick()
      const inputs = this.$el ? this.$el.querySelectorAll('.tracking-input input:not([disabled])') : []
      const input = Array.from(inputs).find(item => item.value)
      if (input) input.focus()
    }
  }
}
</script>

<style lang="less" scoped>
.packing-page { min-height: calc(100vh - 118px); padding: 18px; background: #f5f7fa; box-sizing: border-box; }
.packing-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 20px; margin-bottom: 14px; padding: 18px 20px; background: #fff; border-radius: 8px; box-shadow: 0 1px 4px rgba(31, 45, 61, .08); }
.packing-toolbar h2 { margin: 0 0 6px; color: #27313a; font-size: 20px; }
.packing-toolbar p { margin: 0; color: #8a949d; font-size: 13px; }
.toolbar-actions { display: flex; align-items: center; gap: 10px; }
.toolbar-actions > .el-input:first-child { width: 240px; }
.express-code { width: 225px; }
.ocr-result { margin-bottom: 12px; }
.packing-list { min-height: 260px; margin-top: 12px; }
.packing-order { margin-bottom: 12px; overflow: hidden; background: #fff; border: 1px solid #e2e8ee; border-radius: 8px; box-shadow: 0 1px 3px rgba(31, 45, 61, .05); }
.order-header { display: grid; grid-template-columns: 34px minmax(220px, 1fr) minmax(180px, auto) auto auto; align-items: center; gap: 14px; padding: 12px 16px; background: #f8fafc; border-bottom: 1px solid #e8edf2; }
.packing-item { display: grid; grid-template-columns: 64px minmax(240px, 1fr) minmax(150px, .55fr) minmax(300px, 1fr); align-items: center; gap: 14px; padding: 14px 16px 14px 64px; }
.packing-item + .packing-item { border-top: 1px solid #edf1f5; }
.queue-index { color: #a1aab2; font-weight: 600; text-align: center; }
.product-image { width: 60px; height: 60px; border-radius: 6px; background: #f2f4f6; }
.image-error { display: flex; width: 100%; height: 100%; align-items: center; justify-content: center; color: #b9c1c8; font-size: 20px; }
.product-info, .order-info { display: flex; min-width: 0; flex-direction: column; gap: 5px; }
.product-info strong, .order-info strong { overflow: hidden; color: #34404a; font-size: 14px; text-overflow: ellipsis; white-space: nowrap; }
.product-info span, .order-info span { overflow: hidden; color: #87919a; font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.order-deadline { color: #87919a; font-size: 12px; white-space: nowrap; }
.tracking-entry { min-width: 0; }
.packing-status { display: flex; min-width: 0; flex-direction: column; align-items: flex-start; gap: 5px; color: #87919a; font-size: 12px; }
.packing-status span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.readonly-entry { color: #a1aab2; font-size: 13px; }
@media (max-width: 1100px) {
  .packing-toolbar { align-items: flex-start; flex-direction: column; }
  .toolbar-actions { width: 100%; flex-wrap: wrap; }
  .order-header { grid-template-columns: 30px minmax(180px, 1fr) auto auto; }
  .order-deadline { display: none; }
  .packing-item { grid-template-columns: 58px minmax(180px, 1fr) minmax(130px, .6fr); padding-left: 16px; }
  .tracking-entry, .readonly-entry { grid-column: 1 / -1; }
}
</style>
