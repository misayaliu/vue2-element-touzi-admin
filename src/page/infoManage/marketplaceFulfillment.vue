<template>
  <main class="fulfillment" :class="{ embedded }">
    <header v-if="!embedded" class="heading">
      <div><h1>平台履约</h1><p>处理 TikTok Shop 卖家仓订单。按平台包裹核对商品、打包和发货。</p></div>
      <el-button icon="el-icon-refresh" :loading="loading" @click="load">刷新订单</el-button>
    </header>
    <section v-if="!embedded" class="worklist">
      <el-form inline @submit.native.prevent="load">
        <el-form-item label="订单号">
          <el-input v-model.trim="orderId" placeholder="输入完整订单号" maxlength="64" clearable />
        </el-form-item>
        <el-form-item><el-button native-type="submit" type="primary">查询</el-button></el-form-item>
      </el-form>
      <el-table v-loading="loading" :data="orders" empty-text="暂无符合条件的 TikTok Shop 订单">
        <el-table-column prop="orderId" label="订单号" min-width="220" />
        <el-table-column prop="shopId" label="店铺 ID" min-width="190" />
        <el-table-column prop="region" label="市场" width="95" />
        <el-table-column label="平台状态" min-width="145" v-slot="{ row }">{{ orderStatus(row.status) }}</el-table-column>
        <el-table-column label="发货截止" min-width="180" v-slot="{ row }">{{ formatDate(row.shipBy) }}</el-table-column>
        <el-table-column label="操作" width="120" v-slot="{ row }">
          <el-button type="text" @click="open(row)">处理包裹</el-button>
        </el-table-column>
      </el-table>
    </section>
    <el-dialog :visible.sync="visible" :title="selected ? selected.orderId : '处理包裹'" width="760px"
      :close-on-click-modal="!working" :close-on-press-escape="!working" :show-close="!working">
      <section v-loading="working" class="details">
        <el-alert v-if="detailsError" title="平台订单加载失败" type="error" :closable="false" show-icon />
        <template v-if="details">
          <div class="package-bar">
            <el-tag>{{ orderStatus(details.status) }}</el-tag>
            <span>{{ shippingLabel }}</span>
            <el-select v-if="details.packages.length" v-model="packageId" placeholder="选择包裹" @change="resetDraft">
              <el-option v-for="item in details.packages" :key="item.id" :value="item.id"
                :label="`${item.id} · ${localStatus(item.local.state)}`" />
            </el-select>
            <el-button size="small" icon="el-icon-refresh" @click="run(refreshDetails)">同步平台状态</el-button>
          </div>
          <el-alert v-if="!details.packages.length" title="平台订单尚无包裹" type="info" :closable="false" show-icon />
          <el-alert v-if="details.buyerCancellationRequested" title="买家已申请取消，暂缓打包和发货"
            type="warning" :closable="false" show-icon />
          <el-table :data="shownItems" size="small" empty-text="平台未返回此包裹的商品明细">
            <el-table-column prop="name" label="商品" min-width="220" />
            <el-table-column prop="variation" label="规格" min-width="120" />
            <el-table-column prop="sku" label="SKU" min-width="110" />
            <el-table-column prop="quantity" label="数量" width="68" />
          </el-table>
          <el-alert v-if="details.labelPurchase && ['VERIFY_REQUIRED','SUBMITTING'].includes(details.labelPurchase.state)"
            title="面单申请结果待核对。请在 TikTok Shop 核对包裹和费用，避免重复购买。"
            type="warning" :closable="false" show-icon class="label-notice" />
          <section v-if="details.canPurchaseLabel" class="label-purchase">
            <h3>申请平台面单</h3>
            <form class="parcel-measures" @submit.prevent="queryLabelOptions">
              <label v-for="field in parcelFields" :key="field.key">
                <span>{{ field.label }}</span>
                <input v-model.trim="parcel[field.key]" :aria-label="field.label" maxlength="9"
                  inputmode="decimal" @input="clearLabelOptions" />
              </label>
              <el-button native-type="submit" size="small" :disabled="!validParcel">查询配送报价</el-button>
            </form>
            <p v-if="labelOptions && !labelOptions.length">平台没有为当前尺寸和重量返回可购买的渠道。</p>
            <div v-if="labelOptions && labelOptions.length" class="label-choices">
              <el-select v-model="labelService" size="small" placeholder="选择配送渠道">
                <el-option v-for="option in labelOptions" :key="option.id" :value="option.id"
                  :label="`${option.name} · ${option.currency} ${option.price}`" />
              </el-select>
              <el-button v-if="!$store.getters.roles.includes('warehouse-worker')" size="small" type="primary" :disabled="!labelService" @click="purchaseLabel">确认购买面单</el-button>
              <span v-else>付费面单由仓库管理员购买。</span>
            </div>
          </section>
          <template v-if="activePackage">
            <div class="package-bar actions">
              <el-tag :type="activePackage.local.state === 'SUBMITTED' ? 'success' : 'info'">{{ localStatus(activePackage.local.state) }}</el-tag>
              <el-button v-if="canPack" size="small" type="primary" @click="pack">确认打包</el-button>
              <el-button v-if="details.shippingType === 'TIKTOK'" size="small" @click="getLabel">获取平台面单</el-button>
              <a v-if="label" :href="label.url" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">打开面单 PDF</a>
              <span v-if="activePackage.local.trackingNumber || (label && label.trackingNumber)">
                运单号 {{ activePackage.local.trackingNumber || label.trackingNumber }}
              </span>
            </div>
            <el-alert v-if="['VERIFY_REQUIRED','SUBMITTING'].includes(activePackage.local.state)"
              title="请在 TikTok Shop 核对这笔包裹的发货状态" type="warning" :closable="false" show-icon />
            <div v-if="canShip" class="tracking">
              <el-select v-model="providerId" placeholder="选择承运商" @visible-change="loadProviders">
                <el-option v-for="provider in providers" :key="provider.id" :value="provider.id" :label="provider.name" />
              </el-select>
              <el-input v-model.trim="trackingNumber" maxlength="100" placeholder="扫描或输入运单号" />
              <el-button type="success" :disabled="!providerId || !trackingNumber" @click="ship">提交发货</el-button>
            </div>
          </template>
        </template>
      </section>
    </el-dialog>
  </main>
</template>

<script>
import {
  fulfillmentQueue, fulfillmentDetails, fulfillmentProviders, fulfillmentLabel, packFulfillment, shipFulfillment,
  fulfillmentLabelOptions, purchaseFulfillmentLabel
} from '@/api/fulfillment'

const orderStates = {
  AWAITING_SHIPMENT: '待发货', PARTIALLY_SHIPPING: '部分发货', AWAITING_COLLECTION: '待揽收',
  IN_TRANSIT: '运输中', DELIVERED: '已送达', COMPLETED: '已完成', CANCELLED: '已取消'
}
const localStates = { UNPACKED: '待打包', PACKED: '已打包', SUBMITTING: '提交中', VERIFY_REQUIRED: '待核对', SUBMITTED: '平台已接收' }

export default {
  name: 'MarketplaceFulfillment',
  props: { embedded: Boolean },
  data() {
    return { orderId: '', orders: [], loading: false, selected: null, visible: false, working: false,
      detailsError: false, details: null, packageId: '', providers: [], providerId: '', trackingNumber: '', label: null,
      parcel: { length: '', width: '', height: '', weight: '' }, labelOptions: null, labelService: '' }
  },
  computed: {
    activePackage() { return this.details && this.details.packages.find(item => item.id === this.packageId) },
    shippingLabel() { return { SELLER: '卖家自发货', TIKTOK: '平台物流' }[this.details.shippingType] || '其他配送方式' },
    shownItems() {
      const items = this.details.items
      if (this.details.labelPurchase && this.details.labelPurchase.packageId === this.packageId) return items
      if (!this.packageId || (this.details.packages.length === 1 && items.every(item => !item.packageId))) return items
      return items.filter(item => item.packageId === this.packageId)
    },
    canPack() {
      return !this.details.buyerCancellationRequested && this.activePackage.local.state === 'UNPACKED' && ['SELLER', 'TIKTOK'].includes(this.details.shippingType) &&
        ['AWAITING_SHIPMENT', 'PARTIALLY_SHIPPING', 'AWAITING_COLLECTION'].includes(this.details.status)
    },
    canShip() {
      return !this.details.buyerCancellationRequested && this.activePackage.local.state === 'PACKED' && this.details.shippingType === 'SELLER' &&
        ['AWAITING_SHIPMENT', 'PARTIALLY_SHIPPING'].includes(this.details.status)
    },
    parcelFields() {
      const unit = this.details.labelDimensionUnit === 'INCH' ? '英寸' : '厘米'
      return [{ key: 'length', label: `长（${unit}）` }, { key: 'width', label: `宽（${unit}）` },
        { key: 'height', label: `高（${unit}）` }, { key: 'weight', label: '重量（克）' }]
    },
    validParcel() {
      return Object.values(this.parcel).every(value => /^\d{1,6}(\.\d{1,2})?$/.test(value) && Number(value) > 0 && Number(value) <= 999999)
    }
  },
  created() { if (!this.embedded) this.load() },
  methods: {
    async load() {
      if (this.loading) return
      this.loading = true
      try {
        const response = await fulfillmentQueue(this.orderId)
        this.orders = response.data || []
      } catch (_) {
        // The request interceptor displays the specific error.
      } finally { this.loading = false }
    },
    async open(row) {
      this.selected = row
      this.details = null
      this.detailsError = false
      this.packageId = ''
      this.resetDraft()
      this.parcel = { length: '', width: '', height: '', weight: '' }
      this.clearLabelOptions()
      this.visible = true
      await this.run(async () => {
        try {
          await this.refreshDetails()
        } catch (_) { this.detailsError = true }
      })
    },
    resetDraft() { this.label = null; this.providerId = ''; this.trackingNumber = '' },
    async refreshDetails() {
      const previousPackage = this.packageId
      this.details = (await fulfillmentDetails(this.selected)).data
      this.detailsError = false
      const purchased = this.details.labelPurchase && this.details.labelPurchase.packageId
      if (purchased) this.packageId = purchased
      else if (this.details.packages.length === 1) this.packageId = this.details.packages[0].id
      else if (!this.details.packages.some(item => item.id === this.packageId)) this.packageId = ''
      if (previousPackage !== this.packageId) this.resetDraft()
    },
    clearLabelOptions() { this.labelOptions = null; this.labelService = '' },
    queryLabelOptions() {
      if (!this.validParcel) return
      this.clearLabelOptions()
      return this.run(async () => {
        this.labelOptions = (await fulfillmentLabelOptions(this.selected, this.parcel)).data
      })
    },
    async purchaseLabel() {
      const quote = this.labelOptions.find(item => item.id === this.labelService)
      if (!quote) return
      try {
        await this.$confirm(`确认选择 ${quote.name}？预计费用 ${quote.currency} ${quote.price}，实际费用以 TikTok Shop 为准。`,
          '确认购买面单', { type: 'warning' })
      } catch (_) { return }
      return this.run(async () => {
        try {
          const { data } = await purchaseFulfillmentLabel(this.selected, {
            parcel: { ...this.parcel }, serviceId: quote.id, price: quote.price, currency: quote.currency
          })
          this.details.labelPurchase = data
          this.details.canPurchaseLabel = false
          if (!this.details.packages.some(item => item.id === data.packageId)) {
            this.details.packages.push({ id: data.packageId, local: { state: 'UNPACKED' } })
          }
          this.packageId = data.packageId
          this.resetDraft()
          this.$message.success('平台已接收面单申请，可获取面单')
        } catch (_) { await this.refreshDetails() }
        finally { this.clearLabelOptions() }
      })
    },
    async run(action) {
      if (this.working) return
      this.working = true
      try { await action() } catch (_) {
        // API errors are displayed by the request interceptor.
      } finally { this.working = false }
    },
    pack() {
      const current = this.activePackage
      return this.run(async () => {
        const response = await packFulfillment(this.selected, current.id)
        current.local = response.data
        this.$message.success('已确认打包')
      })
    },
    getLabel() {
      return this.run(async () => {
        const response = await fulfillmentLabel(this.selected, this.packageId)
        this.label = response.data
      })
    },
    loadProviders(opened) {
      if (!opened || this.providers.length) return
      return this.run(async () => {
        const response = await fulfillmentProviders(this.selected)
        this.providers = response.data || []
      })
    },
    async ship() {
      const current = this.activePackage
      try {
        await this.$confirm(`将运单 ${this.trackingNumber} 提交给 TikTok Shop？`, '确认发货', { type: 'warning' })
      } catch (_) { return }
      return this.run(async () => {
        try {
          const response = await shipFulfillment(this.selected, current.id, {
            providerId: this.providerId, trackingNumber: this.trackingNumber
          })
          current.local = response.data
          this.$message.success('TikTok Shop 已接收运单')
        } catch (_) {
          const response = await fulfillmentDetails(this.selected)
          this.details = response.data
        }
      })
    },
    orderStatus(value) { return orderStates[value] || value || '—' },
    localStatus(value) { return localStates[value] || value || '—' },
    formatDate(value) { return value ? new Date(value * 1000).toLocaleString('zh-CN') : '—' }
  },
  watch: {
    selected() { this.providers = [] },
    visible(value) { if (!value && this.embedded) this.$emit('closed') }
  }
}
</script>

<style scoped>
.fulfillment { min-height: calc(100vh - 120px); background: #f5f7fa; padding: 24px; }
.fulfillment.embedded { min-height: 0; padding: 0; }
.heading { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 18px; }
h1 { margin: 0 0 6px; font-size: 24px; color: #253449; }
p { margin: 0; color: #63738a; }
.worklist { background: #fff; border: 1px solid #e1e8f0; border-radius: 10px; padding: 18px; }
.details { min-height: 160px; }
.package-bar,.tracking { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin: 0 0 14px; }
.package-bar .el-select { min-width: 245px; }
.actions,.tracking { margin: 15px 0 0; }
.tracking .el-input { width: 220px; }
.actions a { color: #245dae; }
.label-purchase { margin-top: 16px; padding: 14px; border: 1px solid #e1e8f0; border-radius: 8px; background: #f7faff; }
.label-purchase h3 { margin: 0 0 10px; color: #253449; font-size: 15px; }
.label-purchase p { margin-top: 10px; }
.parcel-measures,.label-choices { display: flex; align-items: end; flex-wrap: wrap; gap: 10px; }
.parcel-measures label { display: grid; gap: 5px; width: 100px; font-size: 12px; }
.parcel-measures input { width: 100%; box-sizing: border-box; padding: 0 9px; height: 32px; border: 1px solid #dcdfe6; border-radius: 4px; color: #253449; }
.parcel-measures input:focus { border-color: #409eff; outline: 2px solid #cfe6ff; }
.label-choices { margin-top: 10px; }
.label-choices .el-select { min-width: 240px; }
.label-notice { margin-top: 12px; }
</style>
