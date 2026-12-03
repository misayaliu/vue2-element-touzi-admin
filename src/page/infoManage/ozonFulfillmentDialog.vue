<template>
  <el-dialog :title="order ? 'Ozon · ' + order.orderId : 'Ozon 履约'" :visible.sync="visible" width="680px"
    :close-on-click-modal="!working" :close-on-press-escape="!working" :show-close="!working">
    <section v-loading="working" class="body">
      <el-alert v-if="error" title="无法加载 Ozon 货件" type="error" :closable="false" show-icon />
      <template v-if="detail">
        <div class="toolbar">
          <el-button v-if="parent" size="small" icon="el-icon-back" @click="run(back)">返回原货件</el-button>
          <el-tag>{{ status(detail.status) }}</el-tag>
          <span v-if="detail.trackingNumber">运单 {{ detail.trackingNumber }}</span>
          <span v-if="detail.scanit" class="scanit">面单条码 {{ detail.scanit }}</span>
          <el-button size="small" icon="el-icon-refresh" @click="run(refresh)">同步平台状态</el-button>
        </div>
        <el-table :data="detail.items" size="small">
          <el-table-column prop="name" label="商品" min-width="220" />
          <el-table-column prop="sku" label="商家 SKU" min-width="130" />
          <el-table-column prop="quantity" label="数量" width="70" />
        </el-table>
        <el-alert v-if="['VERIFY_REQUIRED','SUBMITTING','SUBMITTED'].includes(detail.assemblyState)"
          title="组包结果待 Ozon 确认，可以刷新平台状态" type="warning" :closable="false" show-icon />
        <div v-if="detail.splitPostings && detail.splitPostings.length" class="split-links">
          <strong>拆分货件</strong>
          <el-button v-for="id in detail.splitPostings" :key="id" size="small" plain
            @click="run(() => showChild(id))">{{ id }}</el-button>
        </div>
        <div class="toolbar">
          <el-button v-if="detail.canPack" type="primary" size="small" @click="pack(null)">整单组包</el-button>
          <el-button v-if="detail.canPack && totalUnits > 1" size="small" @click="toggleSplit">拆分组包</el-button>
          <el-button v-if="detail.canLabel && (!detail.labelRequested || (label && label.status === 'FAILED'))" size="small" @click="requestLabel">{{ detail.labelRequested ? '重新申请面单' : '申请面单' }}</el-button>
          <el-button v-if="detail.labelRequested" size="small" @click="run(refreshLabel)">查询面单</el-button>
          <el-tag v-if="label && !label.url" size="mini">{{ { PROCESSING: '面单生成中', FAILED: '面单生成失败', VERIFY_REQUIRED: '申请结果待核对' }[label.status] || label.status }}</el-tag>
          <template v-if="label && label.variants && label.variants.length">
            <a v-for="variant in label.variants.filter(item => item.url)" :key="variant.format" :href="variant.url" target="_blank"
              rel="noopener noreferrer" referrerpolicy="no-referrer">{{ formatLabel(variant.format) }}</a>
          </template>
          <a v-else-if="label && label.url" :href="label.url" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">打开面单 PDF</a>
        </div>
        <p v-if="label && label.message" class="scanit">{{ label.message }}</p>
        <section v-if="detail.canPack && parcels.length" class="split-editor">
          <article v-for="(parcel, box) in parcels" :key="box" class="parcel">
            <div class="parcel-heading">
              <strong>包裹 {{ box + 1 }}</strong>
              <el-button v-if="parcels.length > 2" size="mini" type="text" @click="parcels.splice(box, 1)">移除包裹</el-button>
            </div>
            <label v-for="(item, row) in detail.items" :key="item.productId" class="parcel-item">
              <span>{{ item.sku || item.name || item.productId }} · 共 {{ item.quantity }} 件</span>
              <el-input-number v-model="parcel[row]" :aria-label="'包裹 ' + (box + 1) + ' ' + (item.sku || item.name)"
                :min="0" :max="item.quantity" :step="1" :precision="0" size="mini" />
              <span :class="{ over: remaining[row] < 0 }">{{ remaining[row] < 0 ? '超出 ' + -remaining[row] : '待分配 ' + remaining[row] }}</span>
            </label>
          </article>
          <div class="toolbar">
            <el-button size="small" :disabled="parcels.length >= Math.min(totalUnits, 20)" @click="addParcel">添加包裹</el-button>
            <el-button type="primary" size="small" :disabled="!canSubmitSplit" @click="submitSplit">提交拆分组包</el-button>
          </div>
        </section>
        <el-input v-if="detail.canSetTracking" v-model.trim="tracking" maxlength="100" placeholder="扫描或输入自发货运单号">
          <el-button slot="append" :disabled="!tracking" @click="saveTracking">回填运单</el-button>
        </el-input>
        <warehouse-order-notice v-if="visible" :key="order.shopId + ':' + order.orderId" :order="order" />
      </template>
    </section>
  </el-dialog>
</template>

<script>
import { ozonOrder } from '@/api/ozon'
import WarehouseOrderNotice from './warehouseOrderNotice.vue'

export default {
  components: { WarehouseOrderNotice },
  data() {
    return { visible: false, working: false, error: false, order: null, parent: null, detail: null, label: null, tracking: '', parcels: [] }
  },
  computed: {
    totalUnits() { return this.detail ? this.detail.items.reduce((sum, item) => sum + item.quantity, 0) : 0 },
    remaining() {
      return this.detail.items.map((item, row) =>
        this.parcels.reduce((quantity, parcel) => quantity - (parcel[row] || 0), item.quantity))
    },
    canSubmitSplit() {
      return this.parcels.length > 1 && this.remaining.every(quantity => quantity === 0) &&
        this.parcels.every(parcel => parcel.some(quantity => quantity > 0))
    }
  },
  watch: { visible(value) { if (!value) this.$emit('closed') } },
  methods: {
    formatLabel(format) { return { BIG: '打开大版 PDF', SMALL: '打开小版 PDF' }[format] || '打开面单 PDF' },
    open(order) {
      this.order = order; this.parent = null; this.detail = null; this.label = null; this.error = false
      this.tracking = ''; this.parcels = []; this.visible = true
      return this.run(async () => { try { await this.refresh() } catch (_) { this.error = true } })
    },
    async run(action) {
      if (this.working) return
      this.working = true
      try { await action() } catch (_) { /* API interceptor reports errors. */ } finally { this.working = false }
    },
    async refresh() {
      this.detail = (await ozonOrder(this.order)).data
      this.parcels = []
    },
    async showChild(id) {
      const parent = this.parent || this.order
      const order = { ...this.order, orderId: id }
      this.detail = (await ozonOrder(order)).data
      this.order = order
      this.parent = parent
      this.label = null
      this.tracking = ''
      this.parcels = []
    },
    async back() {
      this.detail = (await ozonOrder(this.parent)).data
      this.order = this.parent
      this.parent = null
      this.label = null
      this.tracking = ''
      this.parcels = []
    },
    toggleSplit() {
      if (this.parcels.length) {
        this.parcels = []
        return
      }
      this.parcels = [this.detail.items.map(item => item.quantity)]
      this.addParcel()
    },
    addParcel() { this.parcels.push(this.detail.items.map(() => 0)) },
    submitSplit() {
      const parcels = this.parcels.map(parcel => this.detail.items.map((item, row) => ({
        productId: item.productId, quantity: parcel[row]
      })).filter(item => item.quantity > 0))
      return this.pack(parcels)
    },
    async pack(parcels) {
      const message = parcels ? '确认按当前分配拆成 ' + parcels.length + ' 个包裹并提交 Ozon？' :
        '确认将货件的全部商品组为一个包裹并提交 Ozon？'
      try { await this.$confirm(message, '确认组包', { type: 'warning' }) } catch (_) { return }
      return this.run(async () => {
        try {
          this.detail = (await ozonOrder(this.order, '/pack', 'post', parcels ? { parcels } : undefined)).data
          this.parcels = []
        } catch (_) { await this.refresh() }
      })
    },
    async refreshLabel() { this.label = (await ozonOrder(this.order, '/label')).data },
    requestLabel() {
      return this.run(async () => {
        await ozonOrder(this.order, '/label', 'post')
        this.detail.labelRequested = true
        this.label = { status: 'PROCESSING' }
      })
    },
    saveTracking() {
      return this.run(async () => {
        await ozonOrder(this.order, '/tracking', 'put', { trackingNumber: this.tracking })
        this.detail.trackingNumber = this.tracking
        this.tracking = ''
        this.$message.success('Ozon 已接收运单号')
      })
    },
    status(value) { return { awaiting_packaging: '待组包', awaiting_deliver: '待交运', delivering: '运输中', delivered: '已送达' }[value] || value }
  }
}
</script>

<style scoped>
.body { min-height: 140px; }
.toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin: 12px 0; }
.split-links { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 12px 0; }
.split-links .el-button { margin: 0; }
.split-editor { display: grid; gap: 10px; }
.parcel { border: 1px solid #e2e9f0; border-radius: 8px; padding: 12px; }
.parcel-heading { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.parcel-item { display: grid; grid-template-columns: minmax(110px, 1fr) auto 72px; align-items: center; gap: 10px; padding: 5px 0; }
.parcel-item .over { color: #c03939; }
</style>
