<template>
  <main class="warehouse-operations">
    <section class="ops-queue" aria-label="销售订单作业队列">
      <div class="ops-stages" role="group" aria-label="作业阶段">
        <button v-for="item in tabs" :key="item" type="button" :aria-pressed="stage === item"
          @click="chooseStage(item)">{{ labels[item] }}</button>
      </div>
      <form class="ops-filters" @submit.prevent="load(1)">
        <select v-model="searchType" aria-label="搜索类型">
          <option value="orderIds">订单号</option><option value="trackingNumber">运单号</option><option value="sku">SKU / 商品</option>
        </select>
        <input v-model.trim="search" type="search" maxlength="120" aria-label="搜索作业订单" placeholder="扫描或输入后按回车">
        <el-button type="primary" native-type="submit" icon="el-icon-search">查找订单</el-button>
      </form>
      <div class="ops-list" v-loading="loading">
        <div class="ops-list-heading"><h2>{{ labels[stage] }}</h2><span>{{ total }} 单</span></div>
        <div v-if="failed" class="ops-empty"><span>订单加载失败</span><el-button type="text" @click="load(page)">重新加载</el-button></div>
        <p v-else-if="!orders.length && !loading" class="ops-empty">当前没有{{ stage === 'ALL' ? '匹配的' : labels[stage] + '的' }}订单。</p>
        <ul v-else class="ops-orders">
          <li v-for="order in orders" :key="orderKey(order)">
            <button class="ops-order" type="button" @click="openWork(order)">
              <span class="ops-order-reference"><strong>{{ order.orderId }}</strong><small>{{ platforms[order.platform] }} · 店铺 {{ order.shopId }}</small></span>
              <span class="ops-order-product"><span>{{ order.items.map(item => item.name || item.sku).filter(Boolean).join('、') || '等待同步商品明细' }}</span>
                <small>{{ order.items.reduce((sum, item) => sum + item.quantity, 0) }} 件 · {{ order.assignedWarehouse || '未分配仓库' }}</small></span>
              <span class="ops-order-due"><span>{{ order.deadline ? formatTime(order.deadline) : '未提供截止时间' }}</span><small>平台发货截止</small></span>
              <span class="ops-order-action">{{ stage === 'DISPATCHED' ? '查看' : '处理' }} <i class="el-icon-arrow-right" aria-hidden="true" /></span>
            </button>
          </li>
        </ul>
        <el-pagination v-if="total > 20" :current-page="page" :page-size="20" :total="total" layout="prev, pager, next" @current-change="load" />
      </div>
    </section>

    <el-dialog title="订单作业" :visible.sync="visible" width="min(830px, 96vw)" :close-on-click-modal="false"
      :close-on-press-escape="!saving" :show-close="!saving" @closed="clearDetail">
      <section class="ops-detail" v-loading="detailLoading">
        <div v-if="detailFailed" class="ops-empty"><span>作业详情加载失败</span><el-button type="text" @click="refreshDetail">重新加载</el-button></div>
        <template v-if="detail && activeOrder">
          <header class="ops-detail-heading">
            <div><p>{{ platforms[activeOrder.platform] }} · 店铺 {{ activeOrder.shopId }}</p><h2>{{ activeOrder.orderId }}</h2></div>
            <el-tag effect="plain" :type="detail.eligible || detail.stage === 'DISPATCHED' ? 'info' : 'warning'">{{ labels[detail.stage] }}</el-tag>
          </header>
          <el-alert v-if="!detail.eligible && detail.stage !== 'DISPATCHED'" title="平台状态已变化，请核对平台包裹和订单。如果停止本次作业，撤回会释放占用库存。"
            type="warning" :closable="false" show-icon />
          <el-alert v-else-if="detail.platformShipped && detail.stage === 'READY'" title="平台已回传发货。核对实际交运后，可确认仓库出库并扣减库存。"
            type="info" :closable="false" show-icon />
          <p v-if="detail.inventory.warehouse && !awaitingAssignment" class="ops-current-warehouse">
            <i class="el-icon-location-outline" aria-hidden="true" /> {{ detail.inventory.warehouse }}
          </p>

          <section aria-labelledby="work-products">
            <div class="ops-section-heading"><h3 id="work-products">商品与库位</h3><span v-if="detail.stage === 'PICKING'">逐行核对数量与库位</span></div>
            <form v-if="detail.stage === 'PICKING' && detail.eligible && !detail.inventory.expressOnly" class="ops-scan" @submit.prevent="scanSku">
              <el-checkbox v-model="scanEnabled">扫码复核</el-checkbox>
              <template v-if="scanEnabled">
                <el-input ref="skuScan" v-model.trim="scanValue" label="扫描商品二维码或输入 SKU" placeholder="扫描商品二维码或输入 SKU"
                  :readonly="scanning || saving || detailLoading" size="small" />
                <el-button size="small" native-type="submit" :disabled="!scanValue || scanning || saving || detailLoading">核对一件</el-button>
              </template>
            </form>
            <p v-if="detail.inventory.expressOnly" class="ops-empty">全部商品走采购快递，无需拣仓库库存。</p>
            <p v-else-if="!detail.inventory.items.length" class="ops-empty">订单缺少商品明细，请先同步平台订单。</p>
            <p v-for="source in (detail.inventory.sourceMatches || []).filter(line => line.expressUnits && !line.stale)"
              :key="source.sourceLine" class="ops-empty">{{ source.sourceSku || source.sourceName || '无平台 SKU' }} · {{ source.expressUnits }} 件走采购快递</p>
            <ul v-else class="ops-products">
              <li v-for="item in detail.inventory.items" :key="item.sku">
                <div class="ops-product">
                  <el-image v-if="orderImage(item.sku)" :src="orderImage(item.sku)" class="ops-picture" fit="cover" :alt="productName(item.sku)"
                    :preview-src-list="[orderImage(item.sku)]"><span slot="error"><i class="el-icon-picture-outline" /></span></el-image>
                  <span v-else class="ops-picture" aria-hidden="true"><i class="el-icon-picture-outline" /></span>
                  <div><strong>{{ productName(item.sku) }}</strong><small>{{ item.sku || '缺少 SKU' }}</small></div>
                </div>
                <div class="ops-product-picks">
                  <span v-if="detail.stage === 'DISPATCHED'">{{ item.locationDetail || '无库位记录' }}</span>
                  <span v-else-if="locations(item).length">{{ locations(item).map(pick => (pick.code || '未分配库位') + ' × ' + pick.quantity).join(' · ') }}</span>
                  <span v-else>无可拣库位</span>
                  <small v-if="detail.stage !== 'DISPATCHED'">本单可用 {{ item.available == null ? 0 : item.available }} 件</small>
                </div>
                <strong class="ops-quantity">{{ item.required }} 件</strong>
                <span v-if="detail.stage === 'PICKING' && scanEnabled">{{ scanned[item.sku] || 0 }} / {{ item.required }} 已扫</span>
                <el-checkbox v-else-if="detail.stage === 'PICKING'" v-model="checked" :label="item.sku" :disabled="!detail.eligible || saving"
                  :aria-label="'核对 SKU ' + item.sku">已核对</el-checkbox>
              </li>
            </ul>
          </section>

          <section v-if="!awaitingAssignment" aria-labelledby="package-work">
            <div class="ops-section-heading"><h3 id="package-work">包裹与面单</h3>
              <span>{{ detail.hasTracking ? '已登记运单' : '待登记运单' }}</span></div>
            <div class="ops-package">
              <span v-for="item in detail.tracking" :key="item.id">{{ item.carrier }} · {{ item.trackingNumber }}</span>
              <div class="ops-actions">
                <el-button size="small" icon="el-icon-printer" :loading="downloadingLabel" @click="downloadPartnerLabel">下载卖家面单</el-button>
                <el-button v-if="detail.stage !== 'DISPATCHED'" size="small" icon="el-icon-truck" @click="showPartnerTracking = !showPartnerTracking">登记运单</el-button>
              </div>
              <el-form v-if="showPartnerTracking" inline size="small" @submit.native.prevent="savePartnerTracking">
                <el-form-item label="快递公司"><warehouse-carrier-select v-model="partnerTracking.carrier" :disabled="savingTracking" /></el-form-item>
                <el-form-item label="运单号"><el-input v-model.trim="partnerTracking.trackingNumber" maxlength="100" label="运单号" /></el-form-item>
                <el-button native-type="submit" size="small" type="primary" :loading="savingTracking"
                  :disabled="!partnerTracking.carrier || !partnerTracking.trackingNumber">保存运单</el-button>
              </el-form>
            </div>
          </section>

          <details v-if="detail.events.length" class="ops-history">
            <summary>作业记录 <span>{{ detail.events.length }} 条</span></summary>
            <ul><li v-for="(event, i) in detail.events" :key="i">
              <strong>{{ labels[event.stage] }}</strong><span>{{ event.operator }} · {{ event.warehouse }}</span><time>{{ event.createdAt }}</time>
            </li></ul>
          </details>
          <footer class="ops-footer">
            <div class="ops-actions">
              <el-button v-if="canManage && inProgress" size="small" type="text" :disabled="saving" @click="act('CANCEL')">撤回作业</el-button>
              <el-button v-if="canManage && detail.eligible && !detail.platformShipped && ['PACKING','READY'].includes(detail.stage)" size="small" :disabled="saving" @click="act('REPICK')">重新拣货</el-button>
            </div>
            <div class="ops-actions">
              <el-button size="small" :disabled="saving" icon="el-icon-refresh" @click="refreshDetail">刷新</el-button>
              <el-button v-if="primary && detail.eligible" type="primary" :disabled="!primaryEnabled" :loading="saving"
                @click="act(primary.operation)">{{ primary.label }}</el-button>
            </div>
          </footer>
          <p v-if="detail.stage === 'READY' && !detail.hasTracking" class="ops-hint">登记出库运单后可确认出库。</p>
        </template>
      </section>
    </el-dialog>
  </main>
</template>

<script>
import dayjs from 'dayjs'
import WarehouseCarrierSelect from '@/components/warehouseCarrierSelect.vue'
import { scannedWarehouseLabel } from '@/utils/warehouseLabel'
import { getPartnerJobs, getPartnerJob, advancePartnerJob, savePartnerWaybill, getPartnerSkuLabel, getPartnerLabelPdf } from '@/api/warehouseNetwork'

const tabs = ['TO_PICK', 'PICKING', 'PACKING', 'READY', 'DISPATCHED', 'EXCEPTION', 'ALL']
const labels = { ALL: '全部订单', UNASSIGNED: '待分仓', TO_PICK: '待拣货', PICKING: '拣货中',
  PACKING: '待打包', READY: '待出库', DISPATCHED: '已出库', EXCEPTION: '异常订单', CANCELLED: '已撤回' }
const actions = {
  TO_PICK: { operation: 'START_PICK', label: '开始拣货' }, PICKING: { operation: 'CONFIRM_PICK', label: '确认已拣货' },
  PACKING: { operation: 'CONFIRM_PACK', label: '确认已打包' }, READY: { operation: 'SHIP', label: '确认出库' }
}
const confirmations = { CANCEL: '撤回作业后会释放订单占用的库存。', REPICK: '清除原拣货确认，按当前库位重新拣货。',
  SHIP: '确认包裹已交仓库出库？系统将扣减本单对应的库存。' }

export default {
  name: 'WarehouseOperations',
  props: { partnership: { type: Object, required: true }, site: { type: Object, required: true } },
  components: { WarehouseCarrierSelect },
  data: () => ({ tabs, labels, platforms: { shopee: 'Shopee', tiktok: 'TikTok Shop', ozon: 'Ozon' },
    stage: 'TO_PICK', search: '', searchType: 'orderIds', orders: [], total: 0, page: 1, loading: false, failed: false,
    visible: false, activeOrder: null, detail: null, detailLoading: false, detailFailed: false, saving: false, checked: [],
    listSequence: 0, detailSequence: 0, scanEnabled: false, scanValue: '', scanned: Object.create(null), scanning: false,
    showPartnerTracking: false, partnerTracking: { carrier: '', trackingNumber: '' }, savingTracking: false, downloadingLabel: false,
    scannedOrderOpen: false }),
  computed: {
    canManage() { return this.$store.getters.roles.includes('warehouse-network-manager') },
    awaitingAssignment() { return this.detail && ['UNASSIGNED', 'CANCELLED'].includes(this.detail.stage) },
    inProgress() { return this.detail && ['TO_PICK', 'PICKING', 'PACKING', 'READY'].includes(this.detail.stage) },
    primary() { return this.detail && actions[this.detail.stage] },
    primaryEnabled() {
      if (this.saving || this.detailLoading || !this.detail || !this.detail.eligible) return false
      if (this.detail.stage === 'PICKING') {
        if (this.detail.inventory.expressOnly) return true
        const items = this.detail.inventory.items
        return items.length > 0 && items.every(item => this.isChecked(item) && item.picks.reduce((sum, pick) => sum + pick.quantity, 0) === item.required)
      }
      return this.detail.stage !== 'READY' || this.detail.hasTracking
    }
  },
  watch: {
    '$route.query': { immediate: true, handler: 'fromRoute' },
    scanEnabled(active) {
      this.resetChecks()
      if (active) this.$nextTick(() => { if (this.$refs.skuScan) this.$refs.skuScan.focus() })
    }
  },
  methods: {
    async openScanned(match) {
      if (this.saving) return false
      this.stage = 'ALL'
      this.searchType = 'orderIds'
      this.search = match.orderId
      const rows = await this.load(1)
      const order = (rows || []).find(row => row.orderId === match.orderId && row.platform === match.platform &&
        String(row.shopId) === String(match.shopId))
      if (!order) return false
      this.scannedOrderOpen = true
      this.openWork(order)
      return true
    },
    orderKey(order) { return [order.platform, order.shopId, order.orderId].join('/') },
    formatTime(seconds) { return dayjs.unix(seconds).format('MM-DD HH:mm') },
    async fromRoute(query) {
      if (!query.order) return this.load(1)
      this.stage = 'ALL'
      this.searchType = 'orderIds'
      this.search = query.order
      const rows = await this.load(1)
      const row = (rows || []).find(order => order.orderId === query.order && order.platform === query.platform && String(order.shopId) === query.shop)
      if (row && this.$route.query === query) this.openWork(row)
    },
    chooseStage(stage) {
      this.stage = stage
      this.load(1)
    },
    async load(page) {
      this.page = page
      const sequence = ++this.listSequence
      this.loading = true
      this.failed = false
      try {
        const filters = { stage: this.stage, siteId: this.site.id, page, [this.searchType]: this.search }
        const { data } = await getPartnerJobs(this.partnership.id, filters)
        if (sequence !== this.listSequence) return
        if (!data.orders.length && data.total > 0 && page > 1) return this.load(page - 1)
        this.orders = data.orders
        this.total = data.total
        return data.orders
      } catch (_) { if (sequence === this.listSequence) { this.failed = true; this.total = 0 } }
      finally { if (sequence === this.listSequence) this.loading = false }
    },
    openWork(order) {
      this.activeOrder = order
      this.detail = null
      this.showPartnerTracking = false
      this.partnerTracking = { carrier: '', trackingNumber: '' }
      this.visible = true
      this.refreshDetail()
    },
    clearDetail() {
      this.detailSequence++
      this.activeOrder = null
      this.detail = null
      this.scanEnabled = false
      if (this.scannedOrderOpen) {
        this.scannedOrderOpen = false
        this.$emit('scan-closed')
      }
    },
    async refreshDetail() {
      if (!this.activeOrder || !this.visible) return
      const sequence = ++this.detailSequence
      this.detailLoading = true
      this.detailFailed = false
      this.resetChecks()
      try {
        const { data } = await getPartnerJob(this.partnership.id, this.site.id, this.activeOrder)
        if (sequence === this.detailSequence) this.detail = data
      } catch (_) { if (sequence === this.detailSequence) { this.detail = null; this.detailFailed = true } }
      finally { if (sequence === this.detailSequence) this.detailLoading = false }
    },
    product(sku) { return this.activeOrder.items.find(item => item.sku === sku) || {} },
    productName(sku) { return this.product(sku).name || sku || '待同步商品' },
    orderImage(sku) { return this.product(sku).image || '' },
    locations(item) {
      return Object.prototype.hasOwnProperty.call(this.detail.confirmedPicks, item.sku) ? this.detail.confirmedPicks[item.sku] : item.picks
    },
    async savePartnerTracking() {
      if (this.savingTracking || !this.partnerTracking.carrier || !this.partnerTracking.trackingNumber) return
      const order = this.activeOrder
      this.savingTracking = true
      try {
        await savePartnerWaybill(this.partnership.id, this.site.id, order, this.partnerTracking)
        if (order !== this.activeOrder) return
        this.showPartnerTracking = false
        this.$message.success('运单已登记')
        await this.refreshDetail()
      } catch (_) { /* The request interceptor reports errors. */ }
      finally { this.savingTracking = false }
    },
    async downloadPartnerLabel() {
      if (this.downloadingLabel) return
      this.downloadingLabel = true
      const order = this.activeOrder
      try {
        const response = await getPartnerLabelPdf(this.partnership.id, this.site.id, order)
        const url = URL.createObjectURL(response.data)
        const link = document.createElement('a')
        link.href = url
        link.download = order.orderId + '-面单.pdf'
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 2000)
      } catch (_) { /* The request interceptor reports errors. */ }
      finally { this.downloadingLabel = false }
    },
    resetChecks() { this.checked = []; this.scanned = Object.create(null); this.scanValue = '' },
    isChecked(item) {
      return this.scanEnabled ? this.scanned[item.sku] === item.required : this.checked.includes(item.sku)
    },
    async scanSku() {
      if (!this.scanEnabled || !this.scanValue || this.scanning || this.detailLoading || this.saving) return
      const sequence = this.detailSequence
      const text = this.scanValue
      this.scanValue = ''
      this.scanning = true
      try {
        let sku = text
        const label = scannedWarehouseLabel(text)
        if (label) {
          const { data } = await getPartnerSkuLabel(this.partnership.id, this.site.id, label)
          if (sequence !== this.detailSequence || !this.scanEnabled || !this.detail || this.detail.stage !== 'PICKING') return
          if (data.kind !== 'SKU' || data.warehouse !== this.detail.inventory.warehouse) {
            return this.$message.warning('请扫描本作业仓库的商品二维码')
          }
          sku = data.reference
        }
        const item = this.detail.inventory.items.find(row => row.sku === sku)
        if (!item) return this.$message.warning('该 SKU 不在本单拣货清单中')
        const count = this.scanned[sku] || 0
        if (count >= item.required) return this.$message.warning('该 SKU 已复核到需求件数')
        this.$set(this.scanned, sku, count + 1)
      } catch (_) { /* The request interceptor reports errors. */ }
      finally {
        this.scanning = false
        if (sequence === this.detailSequence && this.$refs.skuScan) this.$refs.skuScan.focus()
      }
    },
    async act(operation) {
      if (!this.detail || this.saving || this.detailLoading) return
      const data = { operation, version: this.detail.version }
      if (operation === 'CONFIRM_PICK') {
        data.picks = Object.fromEntries(this.detail.inventory.items.filter(this.isChecked).map(item => [item.sku, item.picks]))
      }
      this.saving = true
      try {
        if (confirmations[operation]) {
          try { await this.$confirm(confirmations[operation], '确认作业', { type: 'warning', confirmButtonText: '确认', cancelButtonText: '取消' }) }
          catch (_) { return }
        }
        this.detail = (await advancePartnerJob(this.partnership.id, this.site.id, this.activeOrder, data)).data
        this.resetChecks()
        this.$message.success(labels[this.detail.stage])
        await this.load(this.page)
      } catch (_) { await this.refreshDetail() }
      finally { this.saving = false }
    }
  }
}
</script>

<style scoped>
.warehouse-operations { display: grid; gap: 22px; padding: 12px 28px 26px; color: var(--erp-ink); }
.ops-detail-heading,.ops-list-heading,.ops-section-heading,.ops-footer { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
.ops-detail-heading p { margin: 0; color: var(--erp-muted); font-size: 13px; }
.ops-queue { min-width: 0; overflow: hidden; background: var(--erp-surface); border: 1px solid var(--erp-line); border-radius: var(--erp-radius); }
.ops-stages { display: flex; flex-wrap: wrap; gap: 5px; padding: 9px 14px; border-bottom: 1px solid var(--erp-line); }
.ops-stages button,.ops-order { cursor: pointer; font: inherit; color: inherit; border: 0; background: none; }
.ops-stages button { padding: 0 12px; min-height: 36px; border-radius: 7px; font-weight: 600; color: var(--erp-muted); }
.ops-stages button[aria-pressed=true],.ops-stages button:hover { background: var(--erp-soft); color: var(--erp-primary); }
.ops-filters { display: grid; box-sizing: border-box; grid-template-columns: 106px minmax(95px, 335px) max-content; gap: 8px; padding: 15px; border-bottom: 1px solid var(--erp-line); }
.ops-filters input,.ops-filters select { box-sizing: border-box; width: 100%; min-height: 38px; padding: 0 8px; border: 1px solid var(--erp-line); border-radius: 7px; background: var(--erp-surface); color: var(--erp-ink); font: inherit; }
.ops-filters input { padding-inline: 11px; }
.ops-filters input:focus,.ops-filters select:focus { outline: 2px solid var(--erp-primary); outline-offset: 1px; }
.ops-list { min-height: 150px; }
.ops-list-heading { padding: 13px 17px; background: var(--erp-canvas, transparent); border-bottom: 1px solid var(--erp-line); }
.ops-list-heading h2,.ops-section-heading h3 { margin: 0; font-size: 15px; }
.ops-list-heading span,.ops-section-heading span,.ops-empty,.ops-order small,.ops-products small,.ops-history span,.ops-history time,.ops-hint { color: var(--erp-muted); font-size: 13px; }
.ops-empty { display: flex; align-items: center; gap: 8px; justify-content: center; padding: 24px 12px; margin: 0; }
.ops-orders,.ops-products,.ops-history ul { margin: 0; padding: 0; list-style: none; }
.ops-order { display: grid; width: 100%; grid-template-columns: minmax(130px, 1fr) minmax(120px, 1.55fr) minmax(95px, .8fr) auto; align-items: center; gap: 15px; padding: 14px 17px; text-align: left; border-bottom: 1px solid var(--erp-line); }
.ops-order:hover,.ops-order:focus-visible { background: var(--erp-soft); }
.ops-order:focus-visible { outline: 2px solid var(--erp-primary); outline-offset: -2px; }
.ops-order-reference,.ops-product,.ops-order-due,.ops-order-product { min-width: 0; overflow-wrap: anywhere; }
.ops-order small,.ops-products small { display: block; margin-top: 4px; }
.ops-order-action { white-space: nowrap; color: var(--erp-primary); font-weight: 650; }
.ops-list ::v-deep .el-pagination { padding: 12px 16px; text-align: right; }
.ops-detail { display: grid; gap: 15px; min-height: 100px; }
.ops-detail-heading h2 { margin: 4px 0 0; font-size: 22px; overflow-wrap: anywhere; }
.ops-current-warehouse { margin: 0; color: var(--erp-muted); }
.ops-section-heading { margin-bottom: 8px; }
.ops-scan { display: grid; align-items: center; gap: 8px; grid-template-columns: max-content minmax(0, 1fr) max-content; margin-bottom: 10px; }
.ops-products,.ops-package { border: 1px solid var(--erp-line); border-radius: 8px; }
.ops-product { display: flex; gap: 9px; align-items: center; }
.ops-products li { display: grid; align-items: center; grid-template-columns: minmax(0, 2fr) minmax(0, 1.4fr) auto auto; gap: 12px; padding: 9px; }
.ops-products li + li,.ops-history li + li { border-top: 1px solid var(--erp-line); }
.ops-product-picks { overflow-wrap: anywhere; }
.ops-picture { display: inline-grid; place-items: center; flex: 0 0 42px; width: 42px; height: 42px; border-radius: 5px; background: var(--erp-soft); color: var(--erp-muted); }
.ops-quantity { white-space: nowrap; }
.ops-package { display: grid; gap: 8px; padding: 10px; }
.ops-actions { display: flex; flex-wrap: wrap; gap: 7px; align-items: center; }
.ops-actions .el-button { margin: 0; }
.ops-history { border-block: 1px solid var(--erp-line); padding: 10px 0; }
.ops-history summary { cursor: pointer; font-weight: 650; }
.ops-history li { display: flex; flex-wrap: wrap; gap: 8px; padding: 8px 0; }
.ops-history time { margin-left: auto; }
.ops-hint { margin: -8px 0 0; text-align: right; }
@media (prefers-reduced-motion: no-preference) {
  .ops-order,.ops-stages button { transition: background-color 160ms ease,color 160ms ease,border-color 160ms ease; }
}
@media (max-width: 760px) {
  .warehouse-operations { gap: 15px; padding: 8px 12px 20px; }
  .ops-stages button { min-height: 44px; }
  .ops-filters { grid-template-columns: minmax(95px, .85fr) minmax(112px, 1fr); }
  .ops-filters .el-button { grid-column: 1/-1; }
  .ops-filters input,.ops-filters select,.ops-filters .el-button,.ops-filters ::v-deep .el-input__inner { min-height: 44px; }
  .ops-order { grid-template-columns: minmax(0, 1fr) auto; gap: 8px 14px; }
  .ops-order-product { grid-column: 1; }
  .ops-order-due { grid-column: 2; grid-row: 1; text-align: right; }
  .ops-order-action { text-align: right; }
  .ops-products li { grid-template-columns: minmax(0, 1fr) auto; }
  .ops-scan { grid-template-columns: minmax(0, 1fr) max-content; }
  .ops-scan .el-checkbox { grid-column: 1/-1; }
  .ops-product-picks { grid-column: 1; grid-row: 2; }
  .ops-quantity { grid-column: 2; grid-row: 1; }
}
</style>
