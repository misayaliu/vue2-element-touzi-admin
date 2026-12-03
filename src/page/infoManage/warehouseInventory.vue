<template>
  <main class="warehouse-page">
    <header class="warehouse-header">
      <h1>仓库库存</h1>
      <div class="header-actions"><el-button v-if="canWrite" icon="el-icon-files" @click="$refs.locations.open(warehouses, filters.warehouse)">货架与库位</el-button>
        <el-button v-if="canWrite" icon="el-icon-upload2" @click="$refs.stockImport.open()">批量导入</el-button>
        <el-button @click="scope ? $emit('inbound') : $router.push({ name:'warehouseInbound' })">入库申请</el-button>
        <el-button v-if="canWrite" type="primary" icon="el-icon-plus" @click="openCreate()">新建库存商品</el-button></div>
    </header>
    <section class="warehouse-panel" v-loading="loading">
      <el-form class="warehouse-filters" inline @submit.native.prevent="search">
        <el-form-item v-if="!scope" label="仓库"><el-select v-model="filters.warehouse" clearable placeholder="全部仓库" @change="changeWarehouse">
          <el-option v-for="name in warehouses" :key="name" :value="name" />
        </el-select></el-form-item>
        <el-form-item label="库位"><el-select v-model="filters.location" :disabled="!filters.warehouse" filterable clearable placeholder="全部库位" @change="search">
          <el-option v-for="item in locations" :key="item.code" :value="item.code" :label="`${item.shelf} / ${item.code}`" />
        </el-select></el-form-item>
        <el-form-item label="商品 / 扫码"><el-input v-model.trim="filters.search" clearable maxlength="360" placeholder="SKU、名称或扫码" @input="exactSku = ''" @clear="search" /></el-form-item>
        <el-form-item><el-checkbox v-model="filters.outOfStock" @change="search">仅看缺货</el-checkbox></el-form-item>
        <el-form-item><el-button type="primary" native-type="submit" icon="el-icon-search">搜索</el-button></el-form-item>
      </el-form>
      <el-button v-if="canWrite && selectedLabels.length" size="small" icon="el-icon-printer" class="batch-labels" @click="printSelectedLabels">批量打印二维码（{{ selectedLabels.length }}）</el-button>
      <el-table :data="rows" empty-text="暂无库存商品" @selection-change="selectedLabels = $event">
        <el-table-column type="selection" width="44" />
        <el-table-column label="库存商品" min-width="200">
          <template slot-scope="{ row }">
            <div class="stock-product">
              <warehouse-sku-photo :sku="row.sku" :name="row.name" :available="row.photoAvailable" :scope="scope" preview />
              <div><strong>{{ row.name }}</strong><small class="sku">{{ row.sku }}</small></div>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="warehouse" label="仓库" min-width="120" />
        <el-table-column label="货架 / 库位" min-width="155">
          <template slot-scope="{ row }">
            <div v-for="item in visibleLocations(row)" :key="item.code" class="stock-location">
              <span>{{ item.shelf }} / {{ item.code }}</span><b>{{ item.quantity }} 件</b>
            </div>
            <small v-if="!filters.location && (unassigned(row) || !locationRows(row).length)" class="sku">未分配 · {{ unassigned(row) }} 件</small>
          </template>
        </el-table-column>
        <el-table-column :label="filters.location ? '库位库存' : '实物库存'" width="98" align="right">
          <template slot-scope="{ row }">{{ filters.location ? quantityAt(row, filters.location) : row.quantity }} 件</template>
        </el-table-column>
        <el-table-column :label="filters.location ? '仓库占用' : '已占用'" width="92" align="right">
          <template slot-scope="{ row }"><el-button v-if="row.reserved" type="text" @click="openReservations(row)">{{ row.reserved }} 件</el-button><span v-else>0 件</span></template>
        </el-table-column>
        <el-table-column :label="filters.location ? '仓库可用' : '可用库存'" width="98" align="right">
          <template slot-scope="{ row }"><strong :class="{ empty: row.available === 0 }">{{ row.available == null ? row.quantity : row.available }} 件</strong></template>
        </el-table-column>
        <el-table-column label="操作" min-width="267">
          <template slot-scope="{ row }">
            <el-button v-if="canWrite" type="text" @click="openMove(row, 'RECEIVE')">入库</el-button>
            <el-button v-if="canWrite" type="text" @click="openMove(row, 'ISSUE')">出库</el-button>
            <el-button v-if="canWrite" type="text" @click="openMove(row, 'COUNT')">盘点</el-button>
            <el-button v-if="canWrite" type="text" @click="openMove(row, 'MOVE_BIN')">移位</el-button>
            <el-button type="text" @click="openHistory(row)">流水</el-button>
            <el-button v-if="canWrite" type="text" @click="$refs.label.open({ kind: 'SKU', warehouse: row.warehouse, reference: row.sku, name: row.name })">二维码</el-button>
          </template>
        </el-table-column>
      </el-table>
      <el-pagination :current-page="page" :page-size="20" :total="total" layout="total, prev, pager, next" @current-change="changePage" />
    </section>
    <warehouse-locations-dialog ref="locations" :scope="scope" @changed="refreshLocations" @view="viewLocation" @label="printLocation" />
    <warehouse-label-dialog ref="label" :scope="scope" />
    <warehouse-stock-import-dialog ref="stockImport" :scope="scope" @updated="changePage(1)" />

    <el-dialog title="新建库存商品" :visible.sync="creating" width="min(480px, 94vw)" :close-on-click-modal="false" :show-close="!saving">
      <el-form label-position="top" @submit.native.prevent="create">
        <el-form-item label="仓库" required><el-select v-model.trim="product.warehouse" filterable allow-create default-first-option placeholder="选择或输入仓库名称">
          <el-option v-for="name in warehouses" :key="name" :value="name" />
        </el-select></el-form-item>
        <el-form-item label="SKU" required><el-input v-model.trim="product.sku" maxlength="150" placeholder="与订单中的 SKU 一致" /></el-form-item>
        <el-form-item label="商品名称" required><el-input v-model.trim="product.name" maxlength="200" /></el-form-item>
        <el-button native-type="submit" type="primary" :disabled="!product.warehouse || !product.sku || !product.name" :loading="saving">保存商品</el-button>
      </el-form>
    </el-dialog>
    <el-dialog title="库存占用" :visible.sync="reservationVisible" width="min(780px, 95vw)" :show-close="!releasing" :close-on-click-modal="false">
      <p v-if="reservedStock" class="context">{{ reservedStock.warehouse }} · {{ reservedStock.sku }}</p>
      <el-table :data="reservations" v-loading="reservationsLoading" empty-text="没有活跃的订单占用">
        <el-table-column prop="platform" label="平台" width="105" />
        <el-table-column prop="orderId" label="订单号" min-width="146" />
        <el-table-column prop="quantity" label="占用" width="72" />
        <el-table-column prop="createdAt" label="占用时间" min-width="155" />
        <el-table-column v-if="canWrite && $store.getters.hasFeature('PACKING') && !$store.getters.roles.includes('warehouse-staff')" label="操作" width="86">
          <template slot-scope="{ row }"><el-button type="text" :disabled="releasing" @click="release(row)">释放</el-button></template>
        </el-table-column>
      </el-table>
    </el-dialog>

    <el-dialog :title="movementLabels[movement.type]" :visible.sync="moving" width="min(480px, 94vw)" :close-on-click-modal="false" :show-close="!saving">
      <p class="context" v-if="selected">{{ selected.warehouse }} · {{ selected.sku }} · 当前 {{ selected.quantity }} 件</p>
      <el-form v-loading="locationsLoading" label-position="top" @submit.native.prevent="move">
        <el-form-item :label="movement.type === 'MOVE_BIN' ? '来源库位' : '库位'">
          <el-select v-model="movement.location" filterable placeholder="选择库位" @change="changeMovementLocation">
            <el-option label="未分配库位" :value="unassignedValue" />
            <el-option v-for="item in moveLocations" :key="item.code" :value="item.code" :label="`${item.shelf} / ${item.code}`" />
          </el-select>
          <small v-if="selected" class="sku">当前位置 {{ quantityAt(selected, movement.location) }} 件</small>
        </el-form-item>
        <el-form-item v-if="movement.type === 'MOVE_BIN'" label="目标仓库">
          <el-select v-model="movement.destinationWarehouse" filterable placeholder="选择目标仓库" @change="loadDestinationLocations">
            <el-option v-for="name in warehouses" :key="name" :value="name" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="movement.type === 'MOVE_BIN'" label="目标库位" required>
          <el-select v-model="movement.destination" filterable placeholder="选择目标库位" :loading="destinationLoading">
            <el-option label="未分配库位" :value="unassignedValue" :disabled="sameWarehouse && movement.location === unassignedValue" />
            <el-option v-for="item in targetLocations" :key="item.code" :value="item.code" :disabled="sameWarehouse && item.code === movement.location" :label="`${item.shelf} / ${item.code}`" />
          </el-select>
        </el-form-item>
        <el-form-item :label="movement.type === 'COUNT' ? '实际盘点库存' : '变动件数'" required>
          <el-input-number v-model="movement.quantity" :min="movement.type === 'COUNT' ? 0 : 1" :max="2147483647" :precision="0" />
        </el-form-item>
        <el-form-item label="原因" required><el-input v-model.trim="movement.reason" :maxlength="movement.type === 'MOVE_BIN' && !sameWarehouse ? 120 : 300" show-word-limit type="textarea" :rows="2" /></el-form-item>
        <el-button native-type="submit" type="primary" :disabled="!canMove || locationsLoading || destinationLoading" :loading="saving">确认{{ movement.type === 'MOVE_BIN' && !sameWarehouse ? '调拨' : movementLabels[movement.type] }}</el-button>
      </el-form>
    </el-dialog>

    <el-dialog title="库存流水" :visible.sync="historyVisible" width="min(920px, 96vw)">
      <p v-if="selected" class="context">{{ selected.warehouse }} · {{ selected.name }} · {{ selected.sku }}</p>
      <el-table v-loading="historyLoading" :data="history" empty-text="暂无库存变动">
        <el-table-column prop="createdAt" label="时间" min-width="158" />
        <el-table-column label="类型" min-width="92"><template slot-scope="{ row }">{{ movementLabels[row.type] || row.type }}</template></el-table-column>
        <el-table-column label="变动" width="74" align="right"><template slot-scope="{ row }">{{ row.delta > 0 ? '+' : '' }}{{ row.delta }}</template></el-table-column>
        <el-table-column prop="balance" label="结余" width="74" align="right" />
        <el-table-column prop="locationDetail" label="库位" min-width="124" />
        <el-table-column label="原因或订单" min-width="160"><template slot-scope="{ row }">{{ row.reason }}<small v-if="row.orderId" class="sku">{{ row.platform }} · {{ row.orderId }}</small></template></el-table-column>
        <el-table-column prop="operator" label="操作人" min-width="90" />
      </el-table>
      <el-pagination :current-page="historyPage" :page-size="20" :total="historyTotal" layout="total, prev, pager, next" @current-change="loadHistory" />
    </el-dialog>
  </main>
</template>

<script>
import { createWarehouseStock, getStockReservations, getWarehouseLabel, getWarehouseLocations, getWarehouseMovements, getWarehouseStock,
  moveWarehouseStock, releaseOrderStock, transferWarehouseStock, warehouseOperationId } from '@/api/warehouse'
import { scannedWarehouseLabel, warehouseLabelId } from '@/utils/warehouseLabel'
import WarehouseLabelDialog from './warehouseLabelDialog.vue'
import WarehouseLocationsDialog from './warehouseLocationsDialog.vue'
import WarehouseStockImportDialog from './warehouseStockImportDialog.vue'
import WarehouseSkuPhoto from '@/components/warehouseSkuPhoto.vue'

const movementLabels = { RECEIVE: '入库', ISSUE: '手工出库', COUNT: '盘点', ORDER_OUT: '订单出库', MOVE_BIN: '移位', TRANSFER_IN: '调拨入库', TRANSFER_OUT: '调拨出库', RETURN_IN: '退货回库' }
const unassignedValue = '__unassigned__'

export default {
  name: 'WarehouseInventory',
  props: { scope: Object },
  components: { WarehouseLabelDialog, WarehouseLocationsDialog, WarehouseStockImportDialog, WarehouseSkuPhoto },
  data() {
    return { filters: { warehouse: '', search: '', location: '', outOfStock: false }, warehouses: [], rows: [], page: 1, total: 0,
      locations: [], moveLocations: [], locationsLoading: false, locationSequence: 0, movementSequence: 0, routeSequence: 0,
      unassignedValue, exactSku: '', destinationLocations: [], destinationLoading: false, destinationSequence: 0, selectedLabels: [],
      loading: false, sequence: 0, creating: false, moving: false, saving: false, product: {}, selected: null,
      movement: { type: '' }, movementLabels, historyVisible: false, historyLoading: false, historySequence: 0,
      history: [], historyPage: 1, historyTotal: 0, reservationVisible: false, reservations: [], reservedStock: null,
      reservationsLoading: false, releasing: false }
  },
  computed: {
    canWrite() { return !!this.scope || this.$store.getters.hasPermission('WAREHOUSE_WRITE') },
    sameWarehouse() { return !this.selected || this.movement.destinationWarehouse === this.selected.warehouse },
    targetLocations() { return this.sameWarehouse ? this.moveLocations : this.destinationLocations },
    canMove() {
      if (!this.selected || !this.movement.reason || !Number.isInteger(this.movement.quantity)) return false
      if (this.movement.type === 'COUNT') return this.movement.quantity >= 0
      if (this.movement.quantity <= 0) return false
      if (this.movement.type === 'RECEIVE') return true
      const enough = this.movement.quantity <= this.quantityAt(this.selected, this.movement.location)
      return enough && (this.movement.type !== 'MOVE_BIN' ||
        (this.movement.destination != null && (!this.sameWarehouse || this.movement.destination !== this.movement.location)))
    }
  },
  watch: { '$route.query': { immediate: true, handler(query) { this.applyRoute(query) } } },
  methods: {
    stockRoute(query) {
      return this.$router.replace(this.scope ? { name: 'warehouseStockroom',
        query: { ...query, client: String(this.scope.linkId), site: String(this.scope.siteId) } } : { name: 'warehouseInventory', query })
    },
    printSelectedLabels() {
      return this.$refs.label.openBatch(this.selectedLabels.map(row => ({ kind: 'SKU', warehouse: row.warehouse, reference: row.sku, name: row.name })))
    },
    async applyRoute(query) {
      const sequence = ++this.routeSequence
      this.exactSku = ''
      this.filters.search = typeof query.sku === 'string' ? query.sku : ''
      this.filters.warehouse = this.scope ? this.scope.warehouse : typeof query.warehouse === 'string' ? query.warehouse : ''
      this.filters.location = typeof query.location === 'string' ? query.location : ''
      const label = warehouseLabelId(query.label)
      if (label) {
        this.sequence++
        this.rows = []; this.total = 0; this.loading = true
        try {
          const { data } = await getWarehouseLabel(label, this.scope)
          if (sequence !== this.routeSequence) return
          this.filters.warehouse = data.warehouse
          this.filters.outOfStock = false
          if (data.kind === 'SKU') { this.exactSku = data.reference; this.filters.search = data.reference }
          else this.filters.location = data.reference
        } catch (_) {
          if (sequence === this.routeSequence) this.loading = false
          return
        }
      }
      if (query.create === '1' && this.filters.search) this.openCreate(this.filters.search)
      return this.refreshLocations()
    },
    changeWarehouse() { this.filters.location = ''; this.exactSku = ''; return this.refreshLocations() },
    async loadLocations() {
      const sequence = ++this.locationSequence
      this.locations = []
      if (!this.filters.warehouse) return
      try {
        const { data } = await getWarehouseLocations(this.filters.warehouse, this.scope)
        if (sequence === this.locationSequence) this.locations = data
      } catch (_) { /* The request interceptor displays the error. */ }
    },
    refreshLocations() { return Promise.all([this.loadLocations(), this.changePage(1)]) },
    viewLocation(row) {
      if (this.$route.query.warehouse === row.warehouse && this.$route.query.location === row.code) return this.refreshLocations()
      return this.stockRoute({ warehouse: row.warehouse, location: row.code })
    },
    printLocation(row) {
      return this.$refs.label.open({ kind: 'LOCATION', warehouse: row.warehouse, reference: row.code, name: row.name, shelf: row.shelf })
    },
    search() {
      const label = scannedWarehouseLabel(this.filters.search)
      if (label) return this.$route.query.label === label ? this.applyRoute({ label }) :
        this.stockRoute({ label })
      return this.changePage(1)
    },
    async changePage(page) {
      this.page = page
      const current = ++this.sequence
      this.loading = true
      try {
        const { data } = await getWarehouseStock({ ...this.filters, search: this.exactSku ? '' : this.filters.search, sku: this.exactSku, page }, this.scope)
        if (this.sequence === current) ({ warehouses: this.warehouses, rows: this.rows, total: this.total } = data)
      } catch (_) {
        if (this.sequence === current) { this.rows = []; this.total = 0 }
      } finally { if (this.sequence === current) this.loading = false }
    },
    openCreate(sku = '') {
      this.product = { sku, warehouse: this.filters.warehouse || (this.warehouses.length === 1 ? this.warehouses[0] : ''), name: '' }
      this.creating = true
    },
    async create() {
      if (this.saving || !this.product.warehouse || !this.product.sku || !this.product.name) return
      this.saving = true
      try {
        await createWarehouseStock(this.product, this.scope)
        this.creating = false
        this.filters.warehouse = this.product.warehouse
        this.filters.search = this.product.sku
        this.filters.location = ''
        this.exactSku = this.product.sku
        this.filters.outOfStock = false
        this.$message.success('库存商品已保存，可登记入库')
        await this.refreshLocations()
      } catch (_) { /* The request interceptor displays the error. */ } finally { this.saving = false }
    },
    locationRows(row) { return row.locations || [] },
    unassigned(row) { return row.unassigned == null ? row.quantity : row.unassigned },
    visibleLocations(row) { return this.locationRows(row).filter(item => !this.filters.location || this.filters.location === item.code) },
    quantityAt(row, code) {
      if (code === unassignedValue) return this.unassigned(row)
      const location = this.locationRows(row).find(item => item.code === code)
      return location ? location.quantity : 0
    },
    async openMove(row, type) {
      const sequence = ++this.movementSequence
      this.selected = row
      const bins = this.locationRows(row)
      const suggested = !this.unassigned(row) && bins.length === 1 ? bins[0].code : unassignedValue
      const location = this.filters.location || (type === 'RECEIVE' ? unassignedValue : suggested)
      this.movement = { type, operationId: warehouseOperationId(), location, destination: null, destinationWarehouse: row.warehouse,
        quantity: type === 'COUNT' ? this.quantityAt(row, location) : 1, reason: '' }
      this.moving = true
      this.moveLocations = []
      this.destinationSequence++
      this.destinationLoading = false
      this.destinationLocations = []
      this.locationsLoading = true
      try {
        const { data } = await getWarehouseLocations(row.warehouse, this.scope)
        if (sequence === this.movementSequence) this.moveLocations = data
      } catch (_) { /* The request interceptor displays the error. */ }
      finally { if (sequence === this.movementSequence) this.locationsLoading = false }
    },
    changeMovementLocation() {
      if (this.movement.type === 'COUNT') this.movement.quantity = this.quantityAt(this.selected, this.movement.location)
      if (this.sameWarehouse && this.movement.location === this.movement.destination) this.movement.destination = null
    },
    async loadDestinationLocations() {
      const sequence = ++this.destinationSequence
      this.movement.destination = null
      this.destinationLocations = []
      this.destinationLoading = !this.sameWarehouse
      if (!this.destinationLoading) return
      try {
        const { data } = await getWarehouseLocations(this.movement.destinationWarehouse, this.scope)
        if (sequence === this.destinationSequence) this.destinationLocations = data
      } catch (_) { /* The request interceptor displays errors. */ }
      finally { if (sequence === this.destinationSequence) this.destinationLoading = false }
    },
    async move() {
      if (this.saving || !this.canMove || this.locationsLoading || this.destinationLoading) return
      this.saving = true
      try {
        const { warehouse, sku } = this.selected
        const { type, quantity, reason, operationId, location, destination } = this.movement
        const source = location === unassignedValue ? '' : location
        const data = { warehouse, sku, quantity, reason, operationId }
        if (type === 'MOVE_BIN') await transferWarehouseStock({ ...data, destinationWarehouse: this.movement.destinationWarehouse,
          from: source, to: destination === unassignedValue ? '' : destination }, this.scope)
        else await moveWarehouseStock({ ...data, type, location: source }, this.scope)
        this.moving = false
        this.$message.success(type === 'MOVE_BIN' ? '库位已更新' : '库存已更新')
        await this.changePage(this.page)
      } catch (_) { /* The request interceptor displays the error. */ } finally { this.saving = false }
    },
    async openReservations(row) {
      this.reservedStock = row
      this.reservations = []
      this.reservationVisible = true
      this.reservationsLoading = true
      try { this.reservations = (await getStockReservations({ warehouse: row.warehouse, sku: row.sku }, this.scope)).data || [] }
      catch (_) { /* The request interceptor reports errors. */ }
      finally { this.reservationsLoading = false }
    },
    async release(order) {
      if (this.releasing) return
      try { await this.$confirm(`释放订单 ${order.orderId} 在仓库中的全部占用？`, '释放订单库存', { type:'warning' }) } catch (_) { return }
      if (this.releasing) return
      this.releasing = true
      try {
        await releaseOrderStock(order, this.scope)
        await this.openReservations(this.reservedStock)
        await this.changePage(this.page)
      } catch (_) { /* The request interceptor reports errors. */ }
      finally { this.releasing = false }
    },
    openHistory(row) {
      this.selected = row
      this.history = []
      this.historyTotal = 0
      this.historyVisible = true
      this.loadHistory(1)
    },
    async loadHistory(page) {
      const current = ++this.historySequence
      this.historyPage = page
      this.historyLoading = true
      const { warehouse, sku } = this.selected
      try {
        const { data } = await getWarehouseMovements({ warehouse, sku, page }, this.scope)
        if (current === this.historySequence) { this.history = data.rows; this.historyTotal = data.total }
      } catch (_) { /* The request interceptor displays the error. */ }
      finally { if (current === this.historySequence) this.historyLoading = false }
    }
  }
}
</script>

<style scoped>
.warehouse-page { padding: 16px clamp(14px, 2vw, 28px) 28px; }
.stock-product { display: flex; align-items: center; gap: 9px; }
.stock-product > div:last-child { min-width: 0; overflow-wrap: anywhere; }
.warehouse-header { display: flex; align-items: flex-end; flex-wrap: wrap; justify-content: space-between; gap: 12px; margin-bottom: 20px; }
.header-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.header-actions .el-button { margin: 0; }
.warehouse-header h1 { margin: 0 0 6px; font-size: clamp(24px, 2.2vw, 33px); }
.warehouse-header p,.context,.sku { color: var(--erp-muted); }
.warehouse-panel { background: var(--erp-surface); border: 1px solid var(--erp-line); border-radius: var(--erp-radius); padding: 16px; }
.warehouse-filters { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 14px; padding-bottom: 12px; }
.warehouse-filters ::v-deep .el-form-item { margin: 0; }
.warehouse-filters .el-select { max-width: 180px; }
.el-pagination { margin-top: 12px; text-align: right; white-space: normal; }
.el-dialog .el-select { width: 100%; }
.context { margin: 0 0 14px; }
.sku { display: block; overflow-wrap: anywhere; }
.batch-labels { margin: 0 0 8px; }
.stock-location { display: flex; justify-content: space-between; gap: 7px; line-height: 1.6; }
.stock-location b { font-weight: 600; white-space: nowrap; }
.empty { color: #a03631; }
</style>
