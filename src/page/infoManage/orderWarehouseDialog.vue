<template>
  <el-dialog :title="mode === 'tracking' ? '快递运单' : '订单库存与出库'" :visible.sync="visible" width="min(800px, 96vw)"
    :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving">
    <div v-if="order" class="order-reference"><strong>{{ order.orderId }}</strong><span>店铺 {{ order.shopId }}</span></div>
    <el-tabs v-model="mode" v-loading="loading" @tab-click="load">
      <el-tab-pane name="tracking" label="快递运单">
        <p class="help">登记采购或仓库快递。电商平台运单可在「平台包裹」查看。</p>
        <el-table v-if="platformTracking.length" :data="platformTracking" size="mini">
          <el-table-column prop="trackingNumber" label="平台运单" min-width="145" />
        </el-table>
        <el-table :data="tracking" size="mini" empty-text="暂无仓库运单">
          <el-table-column prop="carrier" label="快递公司" min-width="100" />
          <el-table-column label="仓库运单号" min-width="155"><template slot-scope="{ row }">
            <el-button type="text" :aria-label="`查询快递 ${row.trackingNumber} 的物流轨迹`"
              @click="$refs.tracking.openOrder(order, row.trackingNumber, row.carrier)">{{ row.trackingNumber }}</el-button>
          </template></el-table-column>
          <el-table-column label="操作" width="66"><template slot-scope="{ row }"><el-button type="text" size="mini" :disabled="saving" @click="edit(row)">更正</el-button></template></el-table-column>
        </el-table>
        <el-form class="tracking-form" label-position="top" @submit.native.prevent="save">
          <el-form-item label="快递公司" required>
            <warehouse-carrier-select :key="carrierFormKey" v-model="form.carrier" :disabled="saving || loading" />
          </el-form-item>
          <el-form-item label="运单号" required><el-input v-model.trim="form.trackingNumber" maxlength="100" placeholder="输入或扫描运单号" /></el-form-item>
          <div class="tracking-actions">
            <el-button type="primary" native-type="submit" :loading="saving" :disabled="loading || !form.carrier || !form.trackingNumber">{{ form.id ? '保存更正' : '登记运单' }}</el-button>
            <el-button v-if="form.id" :disabled="saving" @click="edit()">取消更正</el-button>
          </div>
        </el-form>
      </el-tab-pane>
      <el-tab-pane v-if="canUseInventory" name="inventory" label="库存与出库">
        <template v-if="inventory">
          <el-alert v-if="inventory.dispatch" type="success" :closable="false" show-icon
            :title="`已从 ${inventory.dispatch.warehouse} 出库 · ${formatDate(inventory.dispatch.dispatchedAt)}`" />
          <template v-else>
            <div class="warehouse-picker"><span>仓库</span><el-select v-model="inventory.warehouse" :disabled="loading || saving || !inventory.warehouses.length || !!inventory.reservedWarehouse || !!inventory.workWarehouse" placeholder="选择仓库" @change="load">
              <el-option v-for="name in inventory.warehouses" :key="name" :value="name" />
            </el-select><router-link v-if="canManageStock" :to="{ name: 'warehouseInventory' }" @click.native="visible = false">查看仓库库存</router-link></div>
            <p v-if="inventory.workWarehouse" class="help">
              已分配给 {{ inventory.workWarehouse }}。
            </p>
            <p v-else-if="!inventory.warehouses.length" class="help">请先到仓库库存新建商品并登记入库。</p>
            <p v-else-if="!inventory.canDispatch" class="help">该订单当前只可查看库存。</p>
          </template>
          <el-alert v-if="inventory.reservedWarehouse" title="已为本单占用库存。确认出库后会扣减实物库存并释放占用。" type="success" :closable="false" show-icon />
          <section v-if="(inventory.sourceMatches || []).length" class="match-panel" aria-label="订单商品库存匹配">
            <h3>库存匹配</h3>
            <div v-for="row in inventory.sourceMatches" :key="row.sourceLine" class="source-match">
              <div><strong>{{ row.sourceName || row.sourceSku || '平台未提供 SKU' }}</strong>
                <small v-if="row.sourceName && row.sourceSku">{{ row.sourceSku }}</small><small>订单 {{ row.orderedUnits }} 件</small></div>
              <div class="match-parts">
                <template v-if="row.stale"><span class="shortage">订单数量已变化，请重新核对</span></template>
                <template v-else-if="row.matched">
                  <span v-if="row.expressUnits">{{ row.expressUnits }} 件走采购快递</span>
                  <span v-for="part in row.components" :key="part.sku">
                    {{ part.sku }} × {{ (row.orderedUnits - row.expressUnits) * part.quantity }}
                  </span>
                </template>
                <span v-else class="shortage">未匹配</span>
              </div>
              <el-button v-if="canWrite && inventory.canEditMatches" type="text" size="mini" :disabled="saving"
                @click="editMatch(row)">{{ row.matched ? '修改匹配' : '匹配库存' }}</el-button>
            </div>
            <el-form v-if="matchForm" ref="matchEditor" class="match-editor" label-position="top" size="small" @submit.native.prevent="saveMatch">
              <strong>{{ matchForm.sourceName || matchForm.sourceSku || '平台未提供 SKU' }}</strong>
              <el-form-item v-if="matchForm.orderedUnits > 0" label="其中走采购快递的订单件数">
                <el-input-number v-model="matchForm.expressUnits" :min="0" :max="matchForm.orderedUnits" :precision="0" />
              </el-form-item>
              <template v-if="matchForm.expressUnits < matchForm.orderedUnits">
                <p class="help">为每件使用库存的订单商品选择库存 SKU，并填写每件所需数量。</p>
                <div v-for="(item, index) in matchForm.components" :key="index" class="component-row">
                  <el-select v-model="item.sku" filterable remote reserve-keyword :remote-method="searchStock" :loading="searchingStock"
                    :aria-label="`库存商品 ${index + 1}`" placeholder="搜索库存 SKU 或商品名称">
                    <el-option v-for="option in stockOptions(item.sku)" :key="option.sku" :value="option.sku"
                      :label="option.name ? option.sku + ' · ' + option.name : option.sku" />
                  </el-select>
                  <el-input-number v-model="item.quantity" :min="1" :max="10000" :precision="0" :aria-label="`每件所需数量 ${index + 1}`" />
                  <el-button type="text" @click="matchForm.components.splice(index, 1)">移除</el-button>
                </div>
                <el-button type="text" icon="el-icon-plus" :disabled="matchForm.components.length >= 30"
                  @click="matchForm.components.push({ sku: '', quantity: 1 })">添加库存商品</el-button>
              </template>
              <div class="tracking-actions">
                <el-button type="primary" native-type="submit" :disabled="!validMatch || saving" :loading="saving">保存匹配</el-button>
                <el-button :disabled="saving" @click="matchForm = null">取消</el-button>
                <el-button v-if="matchForm.matched" type="text" :disabled="saving" @click="saveMatch(true)">{{ matchForm.orderedUnits ? '恢复按原 SKU 匹配' : '清除失效匹配' }}</el-button>
              </div>
            </el-form>
          </section>
          <el-table :data="inventory.items" size="mini" :empty-text="inventory.expressOnly ? '该订单全部走采购快递' : '暂无库存需求明细'">
            <el-table-column prop="sku" label="SKU" min-width="145">
              <template slot-scope="{ row }">{{ row.sku || '订单缺少 SKU' }}</template>
            </el-table-column>
            <el-table-column prop="required" :label="inventory.dispatch ? '出库件数' : '订单需求'" width="90" align="right" />
            <el-table-column v-if="hasPickLocations" :label="inventory.dispatch ? '出库库位' : '拣货库位'" min-width="115">
              <template slot-scope="{ row }">{{ row.locationDetail || (row.picks || []).map(pick => `${pick.code || '未分配'} × ${pick.quantity}`).join(' · ') || '—' }}</template>
            </el-table-column>
            <el-table-column :label="inventory.dispatch ? '出库后库存' : '本单可用库存'" width="116" align="right">
              <template slot-scope="{ row }"><span :class="{ shortage: !inventory.dispatch && (row.available == null || row.available < row.required) }">{{ row.available == null ? '—' : row.available }}</span></template>
            </el-table-column>
            <el-table-column v-if="!inventory.dispatch" label="库存状态" min-width="105">
              <template slot-scope="{ row }">
                <router-link v-if="canManageStock && row.sku && row.available == null" :to="stockLink(row)" @click.native="visible = false">去建档</router-link>
                <span v-else-if="row.sku && row.available == null" class="shortage">仓库待建档</span>
                <span v-else-if="row.sku && row.available < row.required" class="shortage">库存不足</span>
                <span v-else-if="row.sku">库存充足</span><span v-else class="shortage">无法匹配</span>
              </template>
            </el-table-column>
            <el-table-column v-if="inventory.dispatch" label="退货回库" min-width="112" v-slot="{ row }">
              <small>{{ row.returned || 0 }} / {{ row.required }} 件</small>
              <el-button v-if="canManageStock && canWrite && (row.returned || 0) < row.required" type="text" size="mini" :disabled="saving" @click="openReturn(row)">验收回库</el-button>
            </el-table-column>
          </el-table>
          <el-form v-if="returnForm" class="return-stock" label-position="top" size="small" @submit.native.prevent="saveReturn">
            <el-form-item label="实际回库数量"><el-input-number v-model="returnForm.quantity" :min="1" :max="returnForm.max" :precision="0" /></el-form-item>
            <el-form-item label="回库库位"><el-select v-model="returnForm.location" clearable filterable placeholder="未分配库位">
              <el-option v-for="item in returnLocations" :key="item.code" :label="`${item.shelf} / ${item.code}`" :value="item.code" />
            </el-select></el-form-item>
            <el-form-item label="验收说明"><el-input v-model.trim="returnForm.note" maxlength="300" /></el-form-item>
            <div><el-button size="small" @click="returnForm = null">取消</el-button><el-button native-type="submit" type="primary" size="small" :disabled="!returnForm.note || saving">确认回库</el-button></div>
          </el-form>
          <div v-if="canManageStock && canWrite && !inventory.workWarehouse && (inventory.reservedWarehouse || (inventory.canDispatch && hasEnoughStock))" class="reservation-actions">
            <el-button v-if="inventory.reservedWarehouse" size="small" :disabled="loading || saving" @click="changeReservation(false)">释放本单占用</el-button>
            <el-button v-else size="small" :disabled="loading || saving" @click="changeReservation(true)">为本单占用库存</el-button>
          </div>
        </template>
      </el-tab-pane>
    </el-tabs>
    <warehouse-tracking-dialog ref="tracking" />
  </el-dialog>
</template>

<script>
import { getOrderInventory, getOrderTracking, getWarehouseLocations, getOrderStockOptions, releaseOrderStock,
  reserveOrderStock, returnOrderStock, saveOrderStockMatch, saveOrderTracking, warehouseOperationId } from '@/api/warehouse'
import WarehouseTrackingDialog from './warehouseTrackingDialog.vue'
import WarehouseCarrierSelect from '@/components/warehouseCarrierSelect.vue'

export default {
  name: 'OrderWarehouseDialog',
  components: { WarehouseCarrierSelect, WarehouseTrackingDialog },
  props: { canUseInventory: Boolean },
  data() {
    return { visible: false, order: null, mode: 'tracking', loading: false, saving: false, sequence: 0, carrierFormKey: 0,
      tracking: [], inventory: null, form: {}, returnForm: null, returnLocations: [], focusLine: null, matchForm: null,
      matchingStock: [], searchingStock: false, stockSearchSeq: 0 }
  },
  computed: {
    canWrite() { return this.$store.getters.hasPermission('WAREHOUSE_WRITE') },
    canManageStock() { return this.$store.getters.roles.includes('warehouse-staff') && !this.$store.getters.roles.includes('warehouse-worker') },
    platformTracking() { return (this.order ? this.order.packages || [] : []).filter(row => row.trackingNumber && row.state === 'SUBMITTED').concat(
      this.order && this.order.platform === 'ozon' ? (this.order.packages || []).filter(row => row.trackingNumber && row.state !== 'SUBMITTED') : []) },
    hasPickLocations() { return this.inventory && this.inventory.items.some(row => row.locationDetail || (row.picks || []).some(pick => pick.code)) },
    validMatch() {
      const form = this.matchForm
      return form && form.orderedUnits > 0 && Number.isInteger(form.expressUnits) && (form.expressUnits === form.orderedUnits ||
        (form.components.length > 0 && form.components.every(row => row.sku && Number.isInteger(row.quantity)) &&
        new Set(form.components.map(row => row.sku)).size === form.components.length))
    },
    hasEnoughStock() {
      return this.inventory && !!this.inventory.warehouse && this.inventory.items.length > 0 &&
        this.inventory.items.every(row => row.sku && row.available != null && row.available >= row.required)
    }
  },
  methods: {
    open(order, mode, line = null) {
      this.order = order
      this.mode = mode
      this.inventory = null
      this.returnForm = null
      this.matchForm = null
      this.focusLine = line
      this.tracking = []
      this.edit()
      this.visible = true
      this.load()
    },
    edit(row = {}) {
      this.carrierFormKey++
      this.form = { id: row.id, carrier: row.carrier || '', trackingNumber: row.trackingNumber || '' }
    },
    async load() {
      const sequence = ++this.sequence
      this.loading = true
      this.matchForm = null
      const mode = this.mode
      const order = this.order
      try {
        const { data } = mode === 'inventory'
          ? await getOrderInventory(order, this.inventory && this.inventory.warehouse)
          : await getOrderTracking(order)
        if (sequence === this.sequence) {
          if (mode === 'tracking') this.tracking = data
          else {
            this.inventory = data
            if (this.focusLine !== null && this.canWrite && this.inventory.canEditMatches) {
              const row = (this.inventory.sourceMatches || []).find(item => item.sourceLine === this.focusLine)
              if (row) this.editMatch(row)
            }
            this.focusLine = null
          }
        }
      } catch (_) {
        if (sequence === this.sequence && mode === 'inventory') this.inventory = null
      } finally { if (sequence === this.sequence) this.loading = false }
    },
    editMatch(row) {
      this.matchForm = { ...row, expressUnits: Math.min(row.expressUnits, row.orderedUnits),
        components: row.matched ? row.components.map(part => ({ ...part })) : [{ sku: '', quantity: 1 }] }
      this.matchingStock = []
      this.searchStock('')
      this.$nextTick(() => {
        const editor = this.$refs.matchEditor
        if (editor) editor.$el.scrollIntoView({ block: 'nearest' })
      })
    },
    async searchStock(search) {
      const seq = ++this.stockSearchSeq
      const form = this.matchForm
      this.searchingStock = true
      try {
        const { data } = await getOrderStockOptions(this.order, this.inventory.warehouse, search)
        if (seq === this.stockSearchSeq && form === this.matchForm) this.matchingStock = data
      } catch (_) { /* Request errors are shown by the interceptor. */ }
      finally { if (seq === this.stockSearchSeq) this.searchingStock = false }
    },
    stockOptions(selected) {
      return selected && !this.matchingStock.some(row => row.sku === selected)
        ? [{ sku: selected }].concat(this.matchingStock) : this.matchingStock
    },
    async saveMatch(reset) {
      if (this.saving || !this.matchForm || (reset !== true && !this.validMatch)) return
      const { sourceLine, components, expressUnits, orderedUnits } = this.matchForm
      this.saving = true
      try {
        await saveOrderStockMatch(this.order, { warehouse: this.inventory.warehouse, sourceLine,
          expressUnits: reset === true ? 0 : expressUnits, components: reset === true || expressUnits === orderedUnits ? [] : components })
        this.$message.success('库存匹配已保存')
        this.$emit('updated')
        await this.load()
      } catch (_) { /* Request errors are shown by the interceptor. */ }
      finally { this.saving = false }
    },
    async openReturn(row) {
      const form = { receiptId: warehouseOperationId(), sku: row.sku, quantity: 1, max: row.required - (row.returned || 0), location: '', note: '' }
      this.returnForm = form
      this.returnLocations = []
      try {
        const { data } = await getWarehouseLocations(this.inventory.warehouse)
        if (this.returnForm === form) this.returnLocations = data
      } catch (_) { /* Request errors are shown by the interceptor. */ }
    },
    async saveReturn() {
      if (this.saving || !this.returnForm || !this.returnForm.note) return
      const { receiptId, sku, quantity, location, note } = this.returnForm
      this.saving = true
      try {
        await returnOrderStock(this.order, { receiptId, sku, quantity, location, note })
        this.returnForm = null
        this.$message.success('退货验收已回库')
        await this.load()
        this.$emit('updated')
      } catch (_) { /* Request errors are shown by the interceptor. */ }
      finally { this.saving = false }
    },
    async save() {
      if (this.saving || this.loading || !this.form.carrier || !this.form.trackingNumber) return
      this.saving = true
      try {
        this.tracking = (await saveOrderTracking(this.order, this.form)).data
        this.edit()
        this.$message.success('运单已保存')
        this.$emit('updated')
      } catch (_) { /* The request interceptor displays the error. */ } finally { this.saving = false }
    },
    stockLink(row) {
      return { name: 'warehouseInventory', query: { warehouse: this.inventory.warehouse, sku: row.sku, create: row.available == null ? '1' : undefined } }
    },
    async changeReservation(reserve) {
      if (this.saving || this.loading) return
      this.saving = true
      try {
        if (reserve) await reserveOrderStock(this.order, this.inventory.warehouse)
        else await releaseOrderStock(this.order)
        this.$message.success(reserve ? '已为此订单占用库存' : '订单占用已释放')
        this.$emit('updated')
        await this.load()
      } catch (_) { await this.load() }
      finally { this.saving = false }
    },
    formatDate(seconds) { return new Date(seconds * 1000).toLocaleString('zh-CN') }
  }
}
</script>

<style scoped>
.order-reference,.warehouse-picker,.reservation-actions,.tracking-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.order-reference span,.help { color: var(--erp-muted); }
.help { font-size: 12px; margin: 7px 0; }
.warehouse-picker { margin-bottom: 8px; }
.reservation-actions,.tracking-actions { margin-top: 12px; }
.tracking-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 12px; margin-top: 12px; }
.tracking-actions { grid-column: 1 / -1; margin-top: 0; }
.shortage { color: #a03631; }
.match-panel { margin: 14px 0 18px; border: 1px solid var(--erp-line); border-radius: 10px; padding: 12px; }
.match-panel h3 { margin: 0 0 8px; font-size: 14px; }
.source-match { display: grid; grid-template-columns: minmax(125px, 1fr) minmax(140px, 1.2fr) auto; gap: 10px; align-items: center; padding: 8px 0; border-top: 1px solid var(--erp-line); }
.source-match strong,.source-match small,.match-parts span { display: block; overflow-wrap: anywhere; }
.source-match small { color: var(--erp-muted); }
.match-editor { background: var(--erp-bg); border: 1px solid var(--erp-line); border-radius: 8px; padding: 12px; }
.match-editor ::v-deep .el-form-item { margin: 8px 0; }
.component-row { display: grid; grid-template-columns: minmax(120px, 1fr) auto auto; gap: 8px; align-items: center; margin-bottom: 6px; }
@media (max-width: 550px) { .source-match,.component-row { grid-template-columns: 1fr; } .source-match ::v-deep .el-button,.component-row ::v-deep .el-button { justify-self: start; } }
.return-stock { display: grid; grid-template-columns: repeat(auto-fit,minmax(138px,1fr)); align-items: end; gap: 8px; margin-top: 12px; }
.return-stock ::v-deep .el-form-item { margin-bottom: 0; }
@media (max-width: 500px) { .tracking-form { grid-template-columns: 1fr; } }
</style>
