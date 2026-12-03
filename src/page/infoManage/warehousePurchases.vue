<template>
  <main class="purchase-page">
    <header class="purchase-heading">
      <div><h1>采购单</h1><p>按供应商登记采购，跟踪已入库、在途和待分批数量。</p></div>
      <el-button v-if="canWrite" type="primary" icon="el-icon-plus" @click="openCreate">新建采购单</el-button>
    </header>
    <section class="purchase-panel" v-loading="loading">
      <el-form class="purchase-search" inline @submit.native.prevent="load(1)">
        <el-form-item><el-input v-model.trim="search" clearable aria-label="搜索采购单" maxlength="150" placeholder="采购单号或供应商" /></el-form-item>
        <el-form-item><el-button native-type="submit" icon="el-icon-search">搜索</el-button></el-form-item>
      </el-form>
      <el-table :data="rows" empty-text="暂无采购单">
        <el-table-column prop="reference" label="采购单号" min-width="145" />
        <el-table-column prop="supplier" label="供应商" min-width="165" />
        <el-table-column prop="warehouse" label="收货仓库" min-width="135" />
        <el-table-column prop="createdAt" label="创建时间" min-width="145" />
        <el-table-column label="操作" width="105" v-slot="{ row }"><el-button type="text" @click="openDetail(row.id)">查看采购单</el-button></el-table-column>
      </el-table>
      <el-pagination :current-page="page" :page-size="20" :total="total" layout="total, prev, pager, next" @current-change="load" />
    </section>
    <el-dialog title="新建采购单" :visible.sync="creating" width="min(840px, 96vw)" :close-on-click-modal="false" :show-close="!saving">
      <el-form label-position="top" @submit.native.prevent="create">
        <div class="purchase-fields">
          <el-form-item label="采购单号" required><el-input v-model.trim="draft.reference" maxlength="120" /></el-form-item>
          <el-form-item label="供应商" required><el-autocomplete v-model.trim="draft.supplier" maxlength="150"
            :fetch-suggestions="suggestSuppliers" placeholder="选择或输入供应商" /></el-form-item>
          <el-form-item label="收货仓库" required>
            <warehouse-directory-select v-if="creating" v-model="draft.warehouse" :disabled="saving" auto-select label="收货仓库" />
          </el-form-item>
        </div>
        <div v-for="(item, index) in draft.items" :key="item.key" class="purchase-line">
          <el-input v-model.trim="item.sku" maxlength="150" aria-label="SKU" placeholder="SKU" />
          <el-input v-model.trim="item.name" maxlength="200" aria-label="商品名称" placeholder="商品名称" />
          <el-input-number v-model="item.quantity" :min="1" :max="2147483647" :precision="0" aria-label="采购数量" />
          <el-button :disabled="draft.items.length === 1" @click="draft.items.splice(index, 1)">移除</el-button>
        </div>
        <div class="purchase-actions"><el-button :disabled="draft.items.length >= 50" icon="el-icon-plus" @click="addLine">添加 SKU</el-button>
          <el-button type="primary" native-type="submit" :loading="saving" :disabled="!canCreate">创建采购单</el-button></div>
      </el-form>
    </el-dialog>
    <el-dialog title="采购单明细" :visible.sync="viewing" width="min(820px, 96vw)">
      <section v-loading="detailLoading" class="purchase-detail" v-if="viewing">
        <template v-if="detail">
          <p><strong>{{ detail.purchase.reference }}</strong> · {{ detail.purchase.supplier }} · {{ detail.purchase.warehouse }}</p>
          <el-table :data="detail.items" size="small">
            <el-table-column label="商品" min-width="175" v-slot="{ row }">{{ row.name }}<small>{{ row.sku }}</small></el-table-column>
            <el-table-column prop="ordered" label="采购件数" width="88" align="right" />
            <el-table-column prop="received" label="已入库" width="88" align="right" />
            <el-table-column prop="incoming" label="在途／待验收" width="110" align="right" />
            <el-table-column prop="remaining" label="待分批" width="88" align="right" />
          </el-table>
          <h3>入库批次</h3>
          <el-table :data="detail.batches" size="small" empty-text="暂无入库批次">
            <el-table-column prop="carrier" label="快递公司" min-width="110" />
            <el-table-column prop="trackingNumber" label="运单号" min-width="155" />
            <el-table-column label="状态" min-width="100" v-slot="{ row }">{{ statuses[row.state] }}</el-table-column>
            <el-table-column label="操作" width="110" v-slot="{ row }">
              <router-link :to="{ name: 'warehouseInbound', query: { open: row.id } }">查看入库单</router-link>
            </el-table-column>
          </el-table>
          <div v-if="canWrite" class="purchase-actions"><el-button type="primary" :disabled="!detail.items.some(item => item.remaining > 0)"
            @click="$router.push({ name: 'warehouseInbound', query: { purchaseId: detail.purchase.id } })">登记下一批</el-button></div>
        </template>
      </section>
    </el-dialog>
  </main>
</template>

<script>
import { createWarehousePurchase, getWarehousePurchase, getWarehousePurchases, getWarehouseSuppliers, warehouseOperationId } from '@/api/warehouse'
import WarehouseDirectorySelect from '@/components/warehouseDirectorySelect.vue'

export default {
  name: 'WarehousePurchases',
  components: { WarehouseDirectorySelect },
  data() {
    return { search: '', page: 1, total: 0, rows: [], loading: false, sequence: 0, detailSequence: 0, suppliers: [],
      creating: false, saving: false, draft: { items: [] }, viewing: false, detailLoading: false, detail: null,
      statuses: { PENDING: '待审核', APPROVED: '待到货', REJECTED: '已驳回', ARRIVED: '已签收', RECEIVED: '已入库' } }
  },
  computed: {
    canWrite() { return this.$store.getters.hasPermission('WAREHOUSE_WRITE') },
    canCreate() {
      const { reference, supplier, warehouse, items } = this.draft
      return reference && supplier && warehouse && items.every(item => item.sku && item.name && Number.isInteger(item.quantity) && item.quantity > 0)
    }
  },
  created() { this.load() },
  methods: {
    async load(page = 1) {
      this.page = page
      const sequence = ++this.sequence
      this.loading = true
      try {
        const { data } = await getWarehousePurchases({ page, search: this.search })
        if (sequence === this.sequence) { this.rows = data.rows; this.total = data.total }
      } catch (_) { /* The request interceptor displays the error. */ }
      finally { if (sequence === this.sequence) this.loading = false }
    },
    async openCreate() {
      this.draft = { id: warehouseOperationId(), reference: '', supplier: '', warehouse: '', items: [] }
      this.addLine()
      this.creating = true
      try { this.suppliers = (await getWarehouseSuppliers()).data } catch (_) { /* A new supplier can still be entered. */ }
    },
    suggestSuppliers(query, callback) {
      const term = query.trim().toLowerCase()
      callback(this.suppliers.filter(name => name.toLowerCase().includes(term)).map(value => ({ value })))
    },
    addLine() { this.draft.items.push({ key: warehouseOperationId(), sku: '', name: '', quantity: 1 }) },
    async create() {
      if (!this.canCreate || this.saving) return
      this.saving = true
      try {
        const { data } = await createWarehousePurchase({ ...this.draft, items: this.draft.items.map(({ sku, name, quantity }) => ({ sku, name, quantity })) })
        this.creating = false
        this.detail = data
        this.viewing = true
        await this.load()
      } catch (_) { /* The request interceptor displays the error. */ }
      finally { this.saving = false }
    },
    async openDetail(id) {
      const sequence = ++this.detailSequence
      this.viewing = true
      this.detailLoading = true
      this.detail = null
      try {
        const { data } = await getWarehousePurchase(id)
        if (sequence === this.detailSequence) this.detail = data
      } catch (_) { /* The request interceptor displays the error. */ }
      finally { if (sequence === this.detailSequence) this.detailLoading = false }
    }
  }
}
</script>

<style scoped>
.purchase-page { display: grid; gap: 20px; }
.purchase-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; }
.purchase-heading h1 { margin: 0 0 6px; font-size: 26px; color: #172235; }
.purchase-heading p, .purchase-detail small { margin: 0; color: #637084; }
.purchase-panel { background: white; border: 1px solid #e4e9f0; border-radius: 12px; padding: 16px; min-width: 0; }
.purchase-panel .el-pagination { margin-top: 14px; text-align: right; }
.purchase-search .el-form-item { margin-bottom: 12px; }
.purchase-fields, .purchase-line { display: grid; gap: 10px; grid-template-columns: repeat(3, minmax(0, 1fr)); }
.purchase-fields .el-autocomplete { width: 100%; }
.purchase-line { grid-template-columns: minmax(110px, 1fr) minmax(160px, 2fr) 140px auto; margin-bottom: 8px; }
.purchase-line .el-input-number { width: 100%; }
.purchase-detail { min-height: 70px; }
.purchase-detail h3 { margin: 18px 0 4px; font-size: 15px; }
.purchase-detail small { display: block; }
.purchase-actions { display: flex; flex-wrap: wrap; gap: 10px; justify-content: flex-end; margin-top: 18px; }
.purchase-actions .el-button { margin-left: 0; }
@media (max-width: 650px) {
  .purchase-fields, .purchase-line { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
