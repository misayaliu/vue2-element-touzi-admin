<template>
  <main class="inbound-page">
    <header class="page-heading">
      <div><h1>{{ canReview ? '入库审核' : '入库申请' }}</h1>
        <p>{{ canReview ? '审核客户申请，签收后按实收数量、库位验收入库。' : '向合作仓提交商品和采购运单，查看审核及入库进度。' }}</p></div>
      <div v-if="canSeePurchases || canSubmit"><el-button v-if="canSeePurchases" @click="$router.push({ name: 'warehousePurchases' })">采购单</el-button>
        <el-button v-if="canSubmit" type="primary" icon="el-icon-plus" @click="openCreate()">新建入库申请</el-button></div>
    </header>
    <section class="panel" v-loading="loading">
      <el-form class="filters" inline @submit.native.prevent="load(1)">
        <el-form-item v-if="!scope" label="收货仓库"><warehouse-directory-select v-model="warehouse" clearable include-inactive placeholder="全部仓库" @change="load(1)" /></el-form-item>
        <el-form-item label="状态"><el-select v-model="state" clearable placeholder="全部状态" @change="load(1)">
          <el-option v-for="(label, key) in statusLabels" :key="key" :label="label" :value="key" />
        </el-select></el-form-item>
        <el-form-item label="单号"><el-input v-model.trim="search" clearable maxlength="120" placeholder="采购单号、运单号或入库单号" /></el-form-item>
        <el-form-item><el-button type="primary" native-type="submit" icon="el-icon-search">搜索</el-button></el-form-item>
      </el-form>
      <el-table :data="rows" empty-text="暂无入库申请">
        <el-table-column label="来源单号" min-width="160">
          <template slot-scope="{ row }"><strong>{{ row.purchaseRef }}</strong><small class="muted">{{ row.id }}</small></template>
        </el-table-column>
        <el-table-column prop="warehouse" label="仓库" min-width="115" />
        <el-table-column label="采购快递" min-width="160">
          <template slot-scope="{ row }">{{ row.carrier }}<small><el-button type="text" class="tracking-link" :aria-label="`查询快递 ${row.trackingNumber} 的物流轨迹`"
            @click="$refs.tracking.openInbound(row, scope)">{{ row.trackingNumber }}</el-button></small></template>
        </el-table-column>
        <el-table-column label="状态" width="110"><template slot-scope="{ row }"><el-tag size="mini" :type="row.state === 'RECEIVED' ? 'success' : 'info'">{{ statusLabels[row.state] }}</el-tag></template></el-table-column>
        <el-table-column prop="createdAt" label="申请时间" min-width="150" />
        <el-table-column label="操作" min-width="108"><template slot-scope="{ row }">
          <el-button type="text" @click="openDetail(row.id)">{{ row.state === 'PENDING' && canReview ? '审核' :
            canWrite && row.state === 'APPROVED' ? '签收' : canWrite && row.state === 'ARRIVED' ? '验收入库' : '查看' }}</el-button>
        </template></el-table-column>
      </el-table>
      <el-pagination :current-page="page" :page-size="20" :total="total" layout="total, prev, pager, next" @current-change="load" />
    </section>

    <el-dialog title="新建入库申请" :visible.sync="creating" width="min(960px, 96vw)" :close-on-click-modal="false" :show-close="!saving">
      <el-form label-position="top" @submit.native.prevent="create">
        <div class="two-columns">
          <el-form-item label="收货仓库" required>
            <el-input v-if="draft.purchaseId" :value="draft.warehouse" readonly label="收货仓库" />
            <warehouse-directory-select v-else-if="creating" :key="draft.id" v-model="draft.warehouse" :disabled="saving" receiving-options auto-select label="收货仓库" />
          </el-form-item>
          <el-form-item label="采购单号或来源单号" required><el-input v-model.trim="draft.purchaseRef" :readonly="!!draft.purchaseId" maxlength="120" /></el-form-item>
          <el-form-item label="快递公司" required>
            <warehouse-carrier-select :key="draft.id" v-model="draft.carrier" :disabled="saving" />
          </el-form-item>
          <el-form-item label="采购运单号" required><el-input v-model.trim="draft.trackingNumber" maxlength="100" /></el-form-item>
        </div>
        <section class="draft-items" aria-labelledby="inbound-items-title">
          <header class="draft-head">
            <h2 id="inbound-items-title">商品明细</h2>
            <span>{{ inboundItems.length }} 个 SKU · {{ plannedQuantity }} 件</span>
          </header>
          <div class="draft-columns" aria-hidden="true">
            <span>图片</span><span>SKU</span><span>商品名称</span><span>预计件数</span><span>操作</span>
          </div>
          <div v-for="(item, index) in draft.items" :key="item.key" class="draft-row" v-workspace-enter>
            <div class="draft-photo">
              <warehouse-sku-photo :sku="item.sku" :name="item.name" :src="item.photo" :available="item.photoAvailable" preview />
              <div class="draft-photo-actions">
                <label v-if="!saving" class="photo-control" :class="{ 'is-loading': item.photoLoading }">
                  <input type="file" accept="image/jpeg,image/png,image/webp" :disabled="item.photoLoading"
                    :aria-label="'上传第 ' + (index + 1) + ' 行商品图片'" @change="selectPhoto(item, $event)">
                  {{ item.photoLoading ? '处理中' : item.photo || item.photoAvailable ? '更换' : '上传' }}
                </label>
                <el-button v-if="item.photo && !item.photoLoading" type="text" class="remove-photo" @click="item.photo = ''">撤销</el-button>
              </div>
            </div>
            <el-input v-if="draft.purchaseId" :value="item.sku" readonly :label="'第 ' + (index + 1) + ' 行 SKU'" />
            <el-autocomplete v-else v-model.trim="item.sku" maxlength="150" :label="'第 ' + (index + 1) + ' 行 SKU'" placeholder="搜索或输入 SKU"
              :trigger-on-focus="false" :fetch-suggestions="(query, done) => suggestProducts(item, query, done)"
              @input="onSkuInput(item)" @select="selectSku(item, $event)">
              <template slot-scope="{ item: choice }">
                <span class="sku-option">{{ choice.sku }}</span><span class="sku-option-name">{{ choice.name }}</span>
              </template>
            </el-autocomplete>
            <el-input v-model.trim="item.name" :readonly="!!draft.purchaseId || !!item.catalogueSku" maxlength="200"
              :label="'第 ' + (index + 1) + ' 行商品名称'" placeholder="商品名称" />
            <el-input-number v-model="item.quantity" :min="draft.purchaseId ? 0 : 1" :max="item.remaining || 2147483647"
              :precision="0" :label="'第 ' + (index + 1) + ' 行预计件数'" />
            <el-button v-if="!draft.purchaseId" type="text" :disabled="draft.items.length === 1 || saving"
              @click="draft.items.splice(index, 1)">移除</el-button>
          </div>
          <footer class="draft-footer">
            <el-button v-if="!draft.purchaseId" :disabled="draft.items.length >= 50 || saving" icon="el-icon-plus" @click="addLine">添加 SKU</el-button>
            <span v-if="duplicateSkus" class="input-warning" role="status">同一入库单的 SKU 不能重复。</span>
            <span v-else-if="photoLength > maxPhotoLength" class="input-warning" role="status">本单图片过多，请减少图片或分批申请。</span>
            <span v-else-if="draft.purchaseId" class="muted">填 0 的 SKU 留待后续批次。</span>
          </footer>
        </section>
        <div class="dialog-actions">
          <el-button :disabled="saving" @click="creating = false">取消</el-button>
          <el-button type="primary" native-type="submit" :disabled="!canCreate" :loading="saving">提交申请</el-button>
        </div>
      </el-form>
    </el-dialog>

    <warehouse-tracking-dialog ref="tracking" />
    <el-dialog title="入库单明细" :visible.sync="detailVisible" width="min(850px, 96vw)" :close-on-click-modal="false" :show-close="!saving">
      <section v-loading="detailLoading" class="detail">
        <template v-if="detail">
          <div class="bill-info"><strong>{{ detail.bill.purchaseRef }}</strong><span>{{ detail.bill.warehouse }}</span><el-tag size="mini">{{ statusLabels[detail.bill.state] }}</el-tag></div>
          <p>{{ detail.bill.carrier }} · <el-button type="text" class="tracking-link" :aria-label="`查询快递 ${detail.bill.trackingNumber} 的物流轨迹`"
            @click="$refs.tracking.openInbound(detail.bill, scope)">{{ detail.bill.trackingNumber }}</el-button></p>
          <p v-if="detail.bill.reviewedAt" class="muted">{{ detail.bill.reviewedBy }} 于 {{ detail.bill.reviewedAt }} 审核<span v-if="detail.bill.reviewNote"> · {{ detail.bill.reviewNote }}</span></p>
          <p v-if="detail.bill.arrivedAt" class="muted">{{ detail.bill.arrivedBy }} 已于 {{ detail.bill.arrivedAt }} 签收</p>
          <p v-if="detail.bill.receivedAt" class="muted">{{ detail.bill.receivedBy }} 已于 {{ detail.bill.receivedAt }} 验收入库</p>
          <el-table :data="detail.items">
            <el-table-column label="库存商品" min-width="204"><template slot-scope="{ row }">
              <div class="detail-product"><warehouse-sku-photo :sku="row.sku" :name="row.name" :src="photoUrl(row)" preview />
                <div>{{ row.name }}<small class="muted">{{ row.sku }}</small></div></div>
            </template></el-table-column>
            <el-table-column prop="expected" label="申请件数" width="110" align="right" />
            <el-table-column label="实际验收" min-width="155" align="right">
              <template slot-scope="{ row, $index }">
                <el-input-number v-if="canWrite && detail.bill.state === 'ARRIVED'" v-model="actual[$index]" :min="0" :max="row.expected" :precision="0" size="small" :aria-label="row.sku + '实际验收件数'" />
                <span v-else>{{ row.received == null ? '—' : row.received }}</span>
              </template>
            </el-table-column>
            <el-table-column v-if="canWrite && ['ARRIVED', 'RECEIVED'].includes(detail.bill.state)" label="入库库位" min-width="165">
              <template slot-scope="{ row, $index }">
                <el-select v-if="canWrite && detail.bill.state === 'ARRIVED'" v-model="placements[$index]" size="small" filterable clearable
                  :disabled="!actual[$index] || locationsLoading" placeholder="未分配库位">
                  <el-option v-for="location in locations" :key="location.code" :value="location.code" :label="`${location.shelf} / ${location.code}`" />
                </el-select>
                <span v-else>{{ row.locationCode || (row.received ? '未分配' : '—') }}</span>
              </template>
            </el-table-column>
          </el-table>
          <el-form v-if="canWrite && detail.bill.state === 'ARRIVED' && variance" label-position="top" class="variance">
            <el-form-item label="差异说明" required><el-input v-model.trim="varianceNote" type="textarea" maxlength="300" :rows="2" /></el-form-item>
          </el-form>
          <p v-if="detail.bill.varianceNote">差异说明 · {{ detail.bill.varianceNote }}</p>
          <template v-if="canReview && detail.bill.state === 'PENDING'">
            <el-form label-position="top" class="variance">
              <el-form-item label="审核说明"><el-input v-model.trim="reviewNote" type="textarea" maxlength="300" :rows="2" placeholder="驳回申请时填写原因" /></el-form-item>
            </el-form>
            <div class="dialog-actions">
              <el-button :disabled="!reviewNote || saving" @click="review(false)">驳回</el-button>
              <el-button type="primary" :loading="saving" @click="review(true)">审核通过</el-button>
            </div>
          </template>
          <div v-else-if="canWrite" class="dialog-actions">
            <el-button v-if="detail.bill.state === 'APPROVED'" type="primary" :loading="saving" @click="arrive">确认到仓签收</el-button>
            <el-button v-if="detail.bill.state === 'ARRIVED'" type="primary" :loading="saving" :disabled="!canReceive || locationsLoading" @click="receive">确认验收并入库</el-button>
          </div>
        </template>
      </section>
    </el-dialog>
  </main>
</template>

<script>
import { createInbound, getInbound, getInboundCatalog, getInboundDetail, getWarehouseLocations, getWarehousePurchase,
  inboundPhotoUrl, receiveInbound, reviewInbound, signInbound, warehouseOperationId } from '@/api/warehouse'
import WarehouseTrackingDialog from './warehouseTrackingDialog.vue'
import WarehouseCarrierSelect from '@/components/warehouseCarrierSelect.vue'
import WarehouseSkuPhoto from '@/components/warehouseSkuPhoto.vue'
import WarehouseDirectorySelect from '@/components/warehouseDirectorySelect.vue'
import workspaceEnter from '@/utils/workspaceEnter'
import { MAX_INBOUND_PHOTO_LENGTH, prepareInboundPhoto } from '@/utils/inboundPhoto'

const statusLabels = { PENDING: '待审核', APPROVED: '待到货', REJECTED: '已驳回', ARRIVED: '已签收', RECEIVED: '已入库' }

export default {
  name: 'WarehouseInbound',
  props: { scope: Object },
  components: { WarehouseCarrierSelect, WarehouseTrackingDialog, WarehouseSkuPhoto, WarehouseDirectorySelect },
  directives: { workspaceEnter },
  data() {
    return { statusLabels, state: '', search: '', warehouse: '', page: 1, total: 0, rows: [], loading: false, sequence: 0, saving: false,
      creating: false, draft: { items: [] }, detailVisible: false, detailLoading: false, detail: null, actual: [], varianceNote: '', reviewNote: '',
      placements: [], locations: [], locationsLoading: false, locationSequence: 0, maxPhotoLength: MAX_INBOUND_PHOTO_LENGTH }
  },
  computed: {
    canWrite() { return !!this.scope || (this.$store.getters.roles.includes('warehouse-staff') && this.$store.getters.hasPermission('WAREHOUSE_WORK')) },
    canReview() { return !!this.scope || (this.canWrite && this.$store.getters.hasPermission('WAREHOUSE_WRITE')) },
    canSubmit() { return !this.scope && !this.$store.getters.roles.includes('warehouse-staff') && this.$store.getters.hasPermission('WAREHOUSE_WRITE') },
    canSeePurchases() { return !this.scope && !this.$store.getters.roles.includes('warehouse-worker') },
    inboundItems() {
      return this.draft.purchaseId ? this.draft.items.filter(item => item.quantity !== 0) : this.draft.items
    },
    plannedQuantity() { return this.inboundItems.reduce((total, item) => total + (Number(item.quantity) || 0), 0) },
    duplicateSkus() {
      const skus = this.inboundItems.map(item => item.sku.trim().toLowerCase()).filter(Boolean)
      return skus.length !== new Set(skus).size
    },
    photoLength() { return this.inboundItems.reduce((length, item) => length + (item.photo || '').length, 0) },
    canCreate() {
      const { warehouse, purchaseRef, carrier, trackingNumber } = this.draft
      const items = this.inboundItems
      return warehouse && purchaseRef && carrier && trackingNumber && items.length &&
        !this.duplicateSkus && this.photoLength <= this.maxPhotoLength &&
        items.every(item => !item.photoLoading && item.sku && item.name && Number.isInteger(item.quantity) && item.quantity > 0)
    },
    variance() { return this.detail && this.detail.items.some((item, index) => this.actual[index] !== item.expected) },
    canReceive() {
      return this.detail && this.actual.length === this.detail.items.length && this.actual.every((quantity, index) =>
        Number.isInteger(quantity) && quantity >= 0 && quantity <= this.detail.items[index].expected) && (!this.variance || !!this.varianceNote)
    }
  },
  watch: { '$route.query': { immediate: true, handler: 'openFromRoute' } },
  methods: {
    async load(page = 1) {
      this.page = page
      const sequence = ++this.sequence
      this.loading = true
      try {
        const { data } = await getInbound({ page, state: this.state, search: this.search, warehouse: this.warehouse }, this.scope)
        if (sequence === this.sequence) { this.rows = data.rows; this.total = data.total }
      } catch (_) { /* The request interceptor reports errors. */ }
      finally { if (sequence === this.sequence) this.loading = false }
    },
    async openFromRoute() {
      const { purchaseId, open, warehouse, state, search } = this.$route.query
      this.state = Object.prototype.hasOwnProperty.call(statusLabels, state) ? state : ''
      this.warehouse = typeof warehouse === 'string' ? warehouse : ''
      this.search = typeof search === 'string' ? search : ''
      this.load()
      if (open) return this.openDetail(open)
      if (!purchaseId || !this.canSubmit) return
      try {
        const { data } = await getWarehousePurchase(purchaseId)
        if (this.$route.query.purchaseId !== purchaseId) return
        if (!data.items.some(item => item.remaining > 0)) return this.$message.info('该采购单暂无待分批数量')
        this.openCreate(data)
      } catch (_) { /* The request interceptor displays the error. */ }
    },
    openCreate(data) {
      const purchase = data && data.purchase
      this.draft = { id: warehouseOperationId(), purchaseId: purchase ? purchase.id : null,
        warehouse: purchase ? purchase.warehouse : '', purchaseRef: purchase ? purchase.reference : '', carrier: '',
        trackingNumber: '', items: purchase ? data.items.filter(item => item.remaining > 0).map(item => ({
          ...item, key: item.sku, quantity: 0, photo: '', photoLoading: false
        })) : [] }
      if (!purchase) this.addLine()
      this.creating = true
    },
    addLine() {
      this.draft.items.push({ key: warehouseOperationId(), sku: '', name: '', quantity: 1,
        catalogueSku: '', photo: '', photoAvailable: false, photoLoading: false })
    },
    async suggestProducts(item, query, done) {
      const term = query.trim()
      if (!term || !this.draft.warehouse) return done([])
      try {
        const { data } = await getInboundCatalog(this.draft.warehouse, term)
        if (item.sku.trim() !== term) return
        done(data.map(row => ({ ...row, value: row.sku })))
      } catch (_) { if (item.sku.trim() === term) done([]) }
    },
    onSkuInput(item) {
      if (!item.catalogueSku || item.catalogueSku === item.sku) return
      item.catalogueSku = ''
      item.name = ''
      item.photoAvailable = false
      item.photo = ''
    },
    selectSku(item, row) {
      item.sku = row.sku
      item.name = row.name
      item.catalogueSku = row.sku
      item.photoAvailable = !!row.photoAvailable
    },
    async selectPhoto(item, event) {
      const file = event.target.files[0]
      event.target.value = ''
      if (!file) return
      const sku = item.sku
      item.photoLoading = true
      try {
        const photo = await prepareInboundPhoto(file)
        if (item.sku === sku && this.draft.items.includes(item)) item.photo = photo
      } catch (error) { this.$message.error(error.message) }
      finally { item.photoLoading = false }
    },
    async create() {
      if (this.saving || !this.canCreate) return
      this.saving = true
      try {
        const { data } = await createInbound({ ...this.draft, items: this.inboundItems.map(({ sku, name, quantity, photo }) => ({
          sku, name, quantity, ...(photo ? { photo } : {})
        })) })
        this.creating = false
        this.detailVisible = true
        this.apply(data)
        this.$message.success('入库申请已提交')
        await this.load()
      } catch (_) { /* The request interceptor reports errors. */ }
      finally { this.saving = false }
    },
    apply(data) {
      this.detail = data
      this.reviewNote = ''
      this.actual = data.items.map(item => item.received == null ? item.expected : item.received)
      this.placements = data.items.map(item => item.locationCode || '')
      this.varianceNote = data.bill.varianceNote || ''
      this.loadLocations(data.bill)
    },
    async loadLocations(bill) {
      const sequence = ++this.locationSequence
      this.locations = []
      this.locationsLoading = this.canWrite && bill.state === 'ARRIVED'
      if (!this.locationsLoading) return
      try {
        const { data } = await getWarehouseLocations(bill.warehouse, this.scope)
        if (sequence === this.locationSequence) this.locations = data
      } catch (_) { /* The request interceptor displays the error. */ }
      finally { if (sequence === this.locationSequence) this.locationsLoading = false }
    },
    async openDetail(id) {
      this.detail = null
      this.detailVisible = true
      this.detailLoading = true
      try { this.apply((await getInboundDetail(id, this.scope)).data) }
      catch (_) { /* The request interceptor reports errors. */ }
      finally { this.detailLoading = false }
    },
    photoUrl(row) { return row.photoAvailable ? inboundPhotoUrl(this.detail.bill.id, row.sku, this.scope) : '' },
    review(approved) {
      return this.update(() => reviewInbound(this.detail.bill.id, { approved, note: this.reviewNote }, this.scope),
        approved ? '入库申请已通过' : '入库申请已驳回')
    },
    arrive() { return this.update(() => signInbound(this.detail.bill.id, this.scope), '已签收，等待 SKU 验收') },
    async receive() {
      if (this.saving || !this.canReceive || this.locationsLoading) return
      try { await this.$confirm('确认按实际验收数量增加库存并完成本单？', '验收入库', { type: 'warning' }) } catch (_) { return }
      const items = this.detail.items.map((item, index) => ({ sku: item.sku, quantity: this.actual[index], locationCode: this.placements[index] || null }))
      await this.update(() => receiveInbound(this.detail.bill.id, { items, varianceNote: this.varianceNote }, this.scope), '验收完成，库存已更新')
    },
    async update(action, message) {
      if (this.saving || !this.detail) return
      this.saving = true
      try {
        this.apply((await action()).data)
        this.$message.success(message)
        await this.load(this.page)
      } catch (_) { /* The request interceptor reports errors. */ }
      finally { this.saving = false }
    }
  }
}
</script>

<style scoped>
.inbound-page { padding: 16px clamp(14px,2vw,28px) 28px; }
.page-heading,.filters,.bill-info,.dialog-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 14px; }
.page-heading { justify-content: space-between; margin-bottom: 20px; }
.page-heading h1 { margin: 0 0 6px; font-size: clamp(24px,2.2vw,33px); }
.page-heading p,.muted { color: var(--erp-muted); }
.muted { display: block; overflow-wrap: anywhere; }
.tracking-link { padding: 2px 0; }
.panel { padding: 16px; border: 1px solid var(--erp-line); border-radius: var(--erp-radius); background: var(--erp-surface); }
.filters { margin-bottom: 12px; }
.filters ::v-deep .el-form-item { margin: 0; }
.el-pagination { margin-top: 12px; text-align: right; white-space: normal; }
.two-columns { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 0 12px; }
.draft-items { overflow: hidden; border: 1px solid var(--erp-line); border-radius: 10px; }
.draft-head,.draft-footer,.detail-product { display: flex; align-items: center; gap: 10px; }
.draft-head { justify-content: space-between; padding: 13px; color: var(--erp-muted); font-size: 13px; }
.draft-head h2 { margin: 0; font-size: 16px; color: var(--erp-ink); }
.draft-columns,.draft-row { display: grid; grid-template-columns: 105px minmax(0,1fr) minmax(0,1.4fr) minmax(90px,115px) 44px; gap: 10px; align-items: center; padding: 8px 12px; }
.draft-columns { background: var(--erp-canvas); color: var(--erp-muted); font-size: 12px; font-weight: 650; }
.draft-row { min-height: 65px; border-bottom: 1px solid var(--erp-line); }
.draft-photo { display: flex; align-items: center; gap: 8px; }
.draft-photo-actions { display: grid; justify-items: start; gap: 2px; }
.photo-control { position: relative; color: var(--erp-primary); cursor: pointer; padding: 3px 2px; white-space: nowrap; }
.photo-control:focus-within { outline: 2px solid var(--erp-primary); border-radius: 4px; }
.photo-control input { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.photo-control.is-loading { color: var(--erp-muted); cursor: wait; }
.remove-photo { padding: 0; }
.draft-row .el-autocomplete { min-width: 0; }
.draft-footer { flex-wrap: wrap; min-height: 40px; padding: 8px 12px; }
.input-warning { color: #9a3d28; font-size: 13px; }
.sku-option { font-weight: 650; }
.sku-option-name { display: block; overflow: hidden; text-overflow: ellipsis; line-height: 1.3; padding-bottom: 4px; color: var(--erp-muted); }
.draft-row .el-input-number { width: 100%; }
.dialog-actions { justify-content: flex-end; margin-top: 16px; }
.dialog-actions .el-button { margin: 0; }
.detail { min-height: 90px; }
.variance { margin-top: 16px; }
@media(max-width: 620px) {
  .draft-columns { display: none; }
  .draft-row { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .draft-photo { grid-column: 1 / -1; }
}
</style>
