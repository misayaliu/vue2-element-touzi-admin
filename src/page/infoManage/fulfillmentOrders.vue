<template>
  <main class="order-operations workspace-wrap">
    <header class="page-title">
      <h1>{{ shipped ? '已发货订单' : '待处理订单' }}</h1>
      <div class="page-actions"><el-button size="small" icon="el-icon-refresh" :loading="loading" @click="load">刷新列表</el-button>
        <el-button size="small" icon="el-icon-download" @click="openOzonSync">同步 Ozon</el-button>
        <el-button size="small" type="primary" icon="el-icon-truck" @click="$refs.ozonCarriages.open()">Ozon 交运</el-button></div>
    </header>
    <section class="controls">
      <div v-if="!shipped" class="view-bar">
        <div class="order-views" role="group" aria-label="按履约进度筛选">
          <button v-for="view in pendingViews" :key="view.value" type="button" class="order-view" :aria-pressed="String(tab === view.value)"
            @click="changeView(view.value)">
            <span>{{ view.label }}</span><strong>{{ view.count }}</strong>
          </button>
        </div>
        <button type="button" class="queue-button" :aria-pressed="String(noticeQueue)" @click="toggleNoticeQueue">
          <i class="el-icon-box" aria-hidden="true"></i><span>待收货 / 配货</span>
        </button>
      </div>
      <el-form id="fulfillment-filters" label-position="top" class="filters" size="small" @submit.native.prevent="applyFilters">
        <div class="filter-main">
        <el-form-item label="平台"><el-select v-model="filters.platform" clearable placeholder="全部平台">
          <el-option v-for="platform in platforms" :key="platform.value" :label="platform.label" :value="platform.value" />
        </el-select></el-form-item>
        <el-form-item label="平台订单状态" for="fulfillment-platform-status">
          <el-select id="fulfillment-platform-status" v-model="filters.status" clearable filterable placeholder="全部平台状态">
            <el-option v-for="code in platformStatuses" :key="code" :value="code" :label="statusLabel(code)" />
          </el-select>
        </el-form-item>
        <el-form-item label="订单号"><el-input v-model.trim="filters.orderIds" placeholder="多个订单号用逗号分隔" clearable /></el-form-item>
        <el-form-item label="商品"><el-input v-model.trim="filters.sku" placeholder="SKU 或商品名称" clearable /></el-form-item>
        <el-form-item label="运单号"><el-input v-model.trim="filters.trackingNumber" placeholder="平台、仓库或国内快递单号" maxlength="120" clearable /></el-form-item>
        <div class="filter-buttons">
          <el-button native-type="submit" type="primary" icon="el-icon-search">搜索</el-button>
          <button type="button" class="advanced-toggle" :aria-expanded="String(filtersExpanded)" aria-controls="advanced-order-filters"
            @click="filtersExpanded = !filtersExpanded">
            <i class="el-icon-operation" aria-hidden="true"></i><span>高级筛选</span>
            <span v-if="advancedCount" class="filter-count">{{ advancedCount }}</span>
            <i :class="filtersExpanded ? 'el-icon-arrow-up' : 'el-icon-arrow-down'" aria-hidden="true"></i>
          </button>
          <el-button v-if="hasOrderFilters" type="text" @click="reset">重置</el-button>
        </div>
        </div>
        <div id="advanced-order-filters" v-show="filtersExpanded" v-workspace-enter="filtersExpanded" class="filter-detail">
        <el-form-item label="站点"><el-input v-model.trim="filters.region" placeholder="如 TH、MY" maxlength="12" clearable /></el-form-item>
        <el-form-item label="店铺"><el-input v-model.trim="filters.shopId" placeholder="店铺 ID" clearable /></el-form-item>
        <el-form-item label="备注"><el-input v-model.trim="filters.noteKeyword" placeholder="买家、卖家或内部备注" maxlength="100" clearable /></el-form-item>
        <el-form-item label="仓配预报"><el-select v-model="filters.warehouseNotice" clearable placeholder="全部预报状态">
          <el-option label="未预报" value="PENDING" /><el-option label="等待收货或配货" value="REPORTED" /><el-option label="已收货或配货" value="RECEIVED" />
        </el-select></el-form-item>
        <el-form-item label="预报仓库"><el-input v-model.trim="filters.noticeWarehouse" placeholder="输入仓库名称" maxlength="120" clearable /></el-form-item>
        <el-form-item v-if="!shipped" label="发货截止"><el-select v-model="filters.deadline" clearable placeholder="不限">
          <el-option label="已超时" value="OVERDUE" /><el-option label="24 小时内" value="24" /><el-option label="48 小时内" value="48" />
          <el-option label="平台未提供截止时间" value="UNKNOWN" />
        </el-select></el-form-item>
        <el-form-item label="下单时间" class="date-filter"><el-date-picker v-model="dates" type="datetimerange" start-placeholder="开始时间" end-placeholder="结束时间" /></el-form-item>
        </div>
      </el-form>
    </section>
    <section class="list-toolbar" aria-label="订单批量操作">
      <div class="selection-tools">
        <el-checkbox :value="allSelected" :indeterminate="selected.length > 0 && !allSelected"
          :disabled="!orders.length" @change="selectAll">全选本页</el-checkbox>
        <span class="selection-count" role="status">{{ selectionStatus }}</span>
      </div>
      <div class="bulk-actions">
        <el-button size="small" type="primary" plain icon="el-icon-tickets" :disabled="!actionable.length" @click="$refs.labels.open(actionable)">批量面单</el-button>
        <el-button v-if="shopeeLabelSelection.length > 1" size="small" type="primary"
          @click="$refs.labels.open(shopeeLabelSelection, { start: true })">申请 Shopee 面单（{{ shopeeLabelSelection.length }}）</el-button>
        <el-button v-if="!shipped" size="small" icon="el-icon-s-management" @click="$refs.noticeBatch.open(actionable)">批量预报</el-button>
        <el-button size="small" icon="el-icon-printer" :disabled="!selected.length" @click="printPicking">打印拣货单</el-button>
        <el-button size="small" icon="el-icon-edit-outline" :disabled="!actionable.length" @click="$refs.notes.open(actionable)">批量备注</el-button>
        <el-button v-if="!shipped" size="small" :disabled="!actionable.length" @click="openBatch">逐单处理</el-button>
        <el-button size="small" icon="el-icon-download" :disabled="!orders.length" @click="exportOrders">导出</el-button>
      </div>
        <el-select v-model="filters.sort" size="small" class="sort" aria-label="订单排序" @change="search">
          <el-option :label="shipped ? '最新发货在前' : '最新下单在前'" value="RECENT" />
          <el-option label="按发货截止排序" value="DEADLINE" />
        </el-select>
    </section>
    <el-alert v-if="listError" :title="listError" type="warning" :closable="false" show-icon class="list-error">
      <el-button type="text" size="small" @click="load({ keepSelection: true })">重试</el-button>
    </el-alert>
    <section v-loading="loading" class="orders" :aria-busy="String(loading)">
      <article v-for="order in orders" :key="rowKey(order)" class="order-card" :class="{ 'is-selected': selected.includes(rowKey(order)) }">
        <header class="order-head">
          <el-checkbox :value="selected.includes(rowKey(order))" :aria-label="`选择订单 ${order.orderId}`" @change="checked => select(order, checked)" />
          <div class="order-id">
            <strong>{{ order.orderId }}</strong>
            <span class="order-shop"><span class="platform-mark" :data-platform="order.platform">{{ platformLabel(order.platform) }}</span><span>店铺 {{ order.shopId || '—' }}<template v-if="order.region"> · {{ order.region }}</template></span></span>
          </div>
          <div class="order-state">
            <span class="status-pill" :class="{ 'is-dispatched': order.fulfillmentStage === 'DISPATCHED' }">{{ fulfillmentLabel(order.fulfillmentStage) }}</span>
          </div>
          <div class="amount" v-if="order.amount != null">{{ order.amount }} <span>{{ order.currency }}</span></div>
        </header>
        <div class="order-body">
          <div class="products">
            <div v-for="(item, index) in order.items" :key="index" class="product">
              <el-image v-if="item.image" :src="item.image" class="image" fit="cover" lazy />
              <span v-else class="image product-placeholder" aria-hidden="true"><i class="el-icon-box"></i></span>
              <div class="product-name">
                <a v-if="productLink(order, item)" class="order-link product-link" :href="productLink(order, item)"
                  target="_blank" rel="noopener noreferrer">
                  <strong>{{ item.name || item.sku || '查看商品' }}</strong> <i class="el-icon-top-right" aria-hidden="true" />
                  <small v-if="item.variation || item.sku">{{ [item.variation, item.sku].filter(Boolean).join(' · ') }}</small>
                </a>
                <button v-else type="button" class="order-link product-link" @click="productDetail = item">
                  <strong>{{ item.name || item.sku || '查看商品' }}</strong>
                  <small v-if="item.variation || item.sku">{{ [item.variation, item.sku].filter(Boolean).join(' · ') }}</small>
                </button>
                <small v-if="platformWarehouse(order, item)" class="platform-stock-site"><i class="el-icon-office-building" aria-hidden="true" />
                  平台库存仓 · {{ platformWarehouse(order, item) }}
                </small>
                <button v-if="canUseInventory && canOpen(order)" type="button" class="stock-match-link"
                  :class="{ 'stock-match-ok': stockMatch(order, item) && stockMatchLabel(order, item) !== '待核对' }"
                  @click="openWarehouse(order, 'inventory', item.lineId)">{{ stockMatchLabel(order, item) }}</button>
              </div>
              <b class="quantity">× {{ item.quantity }}</b>
            </div>
            <p v-if="!order.items.length" class="muted">暂无商品明细</p>
            <p v-if="!order.items.length && platformWarehouse(order)" class="muted">平台库存仓 · {{ platformWarehouse(order) }}</p>
          </div>
          <div class="logistics">
            <h2><i class="el-icon-truck" aria-hidden="true"></i>
              <button v-if="order.platform === 'shopee'" type="button" class="order-link"
                @click="openPlatformTracking(order)">{{ order.carrier || '查询平台物流' }}</button>
              <template v-else>{{ order.carrier || '配送信息' }}</template>
            </h2>
            <div v-if="order.packages.some(packet => packet.trackingNumber)" class="tracking-links platform-waybills">
              <button v-for="packet in order.packages.filter(packet => packet.trackingNumber)" :key="packet.packageId"
                type="button" class="order-link" :aria-label="`查看平台运单 ${packet.trackingNumber}`"
                @click="order.platform === 'shopee' ? openPlatformTracking(order, packet) : openOrder(order)">{{ packet.trackingNumber }}</button>
            </div>
            <dl>
              <div><dt>下单</dt><dd>{{ formatDate(order.createdAt) }}</dd></div>
              <div><dt>付款</dt><dd>{{ formatDate(order.paidAt) }}</dd></div>
              <div><dt>平台状态</dt><dd>{{ statusLabel(order.status) }}</dd></div>
              <div v-if="!shipped"><dt>截止</dt><dd :class="deadlineTone(order.deadline)">{{ formatDate(order.deadline) }}</dd></div>
              <div v-if="order.warehouseDispatchedAt"><dt>出库</dt><dd>{{ order.warehouse }} · {{ formatDate(order.warehouseDispatchedAt) }}</dd></div>
            </dl>
          </div>
          <div class="packages">
            <h2><i class="el-icon-box" aria-hidden="true"></i>快递与包裹</h2>
            <div v-if="canOpen(order)" class="package-actions">
              <el-button size="mini" plain type="primary" icon="el-icon-truck" @click="openWarehouse(order, 'tracking')">
                {{ (order.warehouseTracking || []).length ? '管理运单' : '登记快递' }}
              </el-button>
              <el-button v-if="canUseInventory" size="mini" plain icon="el-icon-files" @click="openWarehouse(order, 'inventory')">
                {{ order.warehouseDispatchedAt ? '出库记录' : '库存' }}
              </el-button>
            </div>
            <div class="packet">
              <small :class="{ 'notice-complete': order.warehouseNotice && order.warehouseNotice.receivedAt }">{{ noticeStatus(order) }}</small>
              <template v-if="order.warehouseNotice">
                <span>{{ order.warehouseNotice.warehouse }}</span>
                <div v-if="order.warehouseNotice.source === 'PARCEL'" class="tracking-links">
                  <button v-for="number in noticeTrackingNumbers(order.warehouseNotice)" :key="number" type="button" class="tracking-link"
                    :aria-label="`查询预报快递 ${number} 的物流轨迹`" @click="$refs.tracking.openOrder(order, number, '', 'NOTICE')">{{ number }}</button>
                </div>
                <span v-else>{{ order.warehouseNotice.sourceNumber }}</span>
              </template>
            </div>
            <div v-for="waybill in order.warehouseTracking || []" :key="waybill.trackingNumber" class="packet warehouse-packet">
              <small>仓库 · {{ waybill.carrier }}</small>
              <div class="tracking-links"><button type="button" class="tracking-link" :aria-label="`查询仓库快递 ${waybill.trackingNumber} 的物流轨迹`"
                @click="$refs.tracking.openOrder(order, waybill.trackingNumber, waybill.carrier)">{{ waybill.trackingNumber }}</button></div>
            </div>
            <p v-if="!(order.warehouseTracking || []).length" class="muted">暂无已登记运单</p>
            <div v-if="canUseInventory && canOpen(order) && stockWarehouse(order)" class="packet">
              <small>库存 · {{ stockWarehouse(order) }}</small>
              <span v-if="!order.warehouseDispatchedAt && matchedStockQuantity(order)">{{ matchedStockQuantity(order) }} 件使用本仓库存</span>
              <button type="button" class="order-link" @click="openWarehouse(order, 'inventory')">{{ order.warehouseDispatchedAt ? '查看出库明细' : '查看库存匹配明细' }}</button>
            </div>
          </div>
        </div>
        <div v-if="order.buyerRemark || order.note || (order.internalNotes && order.internalNotes.length)" class="order-notes">
          <div v-if="order.buyerRemark" class="buyer-remark">
            <span><strong>买家备注</strong> {{ order.buyerRemark }}</span>
            <el-button v-if="!translations[remarkKey(order)]" type="text" size="mini" :loading="translating[remarkKey(order)]"
              @click="translateRemark(order)">翻译中文</el-button>
            <div v-if="translations[remarkKey(order)]" class="buyer-translation" aria-live="polite">
              <strong>中文译文</strong> {{ translations[remarkKey(order)] }}
            </div>
          </div>
          <span v-if="order.note"><strong>卖家备注</strong> {{ order.note }}</span>
          <span v-if="order.internalNotes && order.internalNotes.length"><strong>内部备注</strong> {{ order.internalNotes[0].text }}</span>
        </div>
        <footer v-if="canOpen(order)" class="order-footer">
          <button type="button" class="text-action" @click="$refs.notes.open([order])"><i class="el-icon-edit-outline" aria-hidden="true" /> {{ order.internalNotes && order.internalNotes.length ? '查看或追加备注' : '追加内部备注' }}</button>
          <div class="card-actions">
            <span v-if="order.assignedWarehouse" class="assigned-warehouse">合作仓 · {{ order.assignedWarehouse }}</span>
            <el-button v-else-if="!shipped && canAssignWarehouse && canAssignOrder(order)" size="mini" type="text" @click="openAssignment(order)">分配合作仓</el-button>
            <el-button v-if="!shipped && canAssignWarehouse && order.defaultWarehouseAssigned && order.workStage === 'TO_PICK'" size="mini" type="text" @click="openAssignment(order)">改派合作仓</el-button>
            <el-button v-if="!shipped || order.warehouseNotice" size="mini" type="text" icon="el-icon-box" @click="openNotice(order)">{{ shipped || order.warehouseNotice ? '查看预报' : '填写预报' }}</el-button>
            <el-button size="mini" type="text" icon="el-icon-link" @click="openOrder(order)">平台包裹</el-button>
            <el-button size="mini" icon="el-icon-tickets" @click="openLabel(order)">{{ labelAction(order) }}</el-button>
          </div>
        </footer>
      </article>
      <el-empty v-if="!orders.length && !loading && !listError" description="没有符合筛选条件的订单" />
    </section>
    <div class="order-pagination">
      <label>每页 <el-input-number v-model="pageSizeDraft" :min="1" :max="50" :precision="0" :controls="false"
        size="mini" aria-label="每页订单条数（1 至 50）" :disabled="pageSizeLoading" @change="setPageSize" /> 条</label>
      <el-pagination :current-page="page" :page-size="pageSize" :total="total" layout="total, prev, pager, next"
        @current-change="changePage" />
    </div>
    <marketplace-fulfillment ref="packages" embedded @closed="advanceBatch" />
    <shopee-fulfillment-dialog ref="shopee" @closed="advanceBatch" @label-started="order => $refs.labels.open([order], { follow: true })"
      @tracking="openPlatformTracking" />
    <ozon-fulfillment-dialog ref="ozon" @closed="advanceBatch" />
    <ozon-carriage-dialog ref="ozonCarriages" />
    <fulfillment-labels-dialog ref="labels" @order="openOrder" @ready="onLabelsReady" />
    <order-notes-dialog ref="notes" @updated="load" />
    <warehouse-notice-batch-dialog ref="noticeBatch" @updated="load" />
    <warehouse-tracking-dialog ref="tracking" />
    <el-dialog title="订单商品" :visible="!!productDetail" width="min(480px, 94vw)" @close="productDetail = null">
      <div v-if="productDetail" class="product-detail">
        <el-image v-if="productDetail.image" :src="productDetail.image" fit="contain" />
        <strong>{{ productDetail.name || '未命名商品' }}</strong>
        <span v-if="productDetail.sku">SKU {{ productDetail.sku }}</span>
        <span v-if="productDetail.variation">{{ productDetail.variation }}</span>
        <span>订单数量 {{ productDetail.quantity }}</span>
      </div>
    </el-dialog>
    <el-dialog title="国内仓配预报" :visible.sync="noticeVisible" width="min(640px, 96vw)" :close-on-click-modal="false">
      <template v-if="noticeVisible && noticeOrder">
        <div class="notice-reference"><strong>{{ noticeOrder.orderId }}</strong><span>{{ platformLabel(noticeOrder.platform) }} · 店铺 {{ noticeOrder.shopId }}</span></div>
        <warehouse-order-notice :key="rowKey(noticeOrder)" :order="noticeOrder" standalone :read-only="shipped" @updated="load" />
      </template>
    </el-dialog>
    <order-warehouse-dialog ref="warehouse" :can-use-inventory="canUseInventory" @updated="load" />
    <el-dialog title="分配合作仓" :visible.sync="assignment.visible" width="min(440px, 96vw)"
      :close-on-click-modal="false" :close-on-press-escape="!assignment.saving" :show-close="!assignment.saving">
      <el-form v-if="assignment.visible" label-position="top" @submit.native.prevent="saveAssignment">
        <p v-if="assignment.order">订单 {{ assignment.order.orderId }}</p>
        <el-form-item label="合作仓" required>
          <warehouse-directory-select v-model="assignment.warehouse" assignment-options auto-select :disabled="assignment.saving" label="合作仓" placeholder="选择已生效的合作仓" />
        </el-form-item>
        <el-button native-type="submit" type="primary" :disabled="!assignment.warehouse || assignment.saving" :loading="assignment.saving">确认分配</el-button>
      </el-form>
    </el-dialog>
    <el-dialog title="同步 Ozon 订单" :visible.sync="ozonSync.visible" width="490px"
      :close-on-click-modal="!ozonSync.running" :close-on-press-escape="!ozonSync.running" :show-close="!ozonSync.running">
      <el-form label-position="top" v-loading="ozonSync.loading">
        <el-form-item label="店铺">
          <el-select v-model="ozonSync.shopId" :disabled="ozonSync.running" @change="resetOzonSync" placeholder="选择已授权店铺">
            <el-option v-for="shop in ozonSync.shops" :key="shop.clientId" :label="shop.name" :value="shop.clientId" />
          </el-select>
        </el-form-item>
        <router-link v-if="!ozonSync.shops.length && !ozonSync.loading && $store.getters.hasFeature('SYSTEM')"
          :to="{ name:'shopAuthorization', query:{ platform:'ozon' } }">前往 Ozon 店铺授权</router-link>
        <el-form-item label="同步范围">
          <el-input-number v-model="ozonSync.days" :min="1" :max="90" :disabled="ozonSync.running" @change="resetOzonSync" /> 天
        </el-form-item>
        <p v-if="ozonSync.count !== null">已同步 {{ ozonSync.count }} 条货件<span v-if="ozonSync.cursor">，还有更多订单</span></p>
      </el-form>
      <div slot="footer">
        <el-button @click="ozonSync.visible = false" :disabled="ozonSync.running">关闭</el-button>
        <el-button type="primary" :loading="ozonSync.running" :disabled="ozonSync.loading || !ozonSync.shopId || !ozonSync.days"
          @click="runOzonSync">{{ ozonSync.cursor ? '继续同步' : '开始同步' }}</el-button>
      </div>
    </el-dialog>
  </main>
</template>

<script>
import axios from 'axios'
import request from '@/utils/axios'
import WarehouseDirectorySelect from '@/components/warehouseDirectorySelect.vue'
import { assignFulfillmentWarehouse } from '@/api/warehouse'
import { getOrderPageSize, saveOrderPageSize, shopeeOrderTracking, translateBuyerRemark } from '@/api/fulfillment'
import { shopeeProductLink } from '@/utils/shopeeProduct'
import MarketplaceFulfillment from './marketplaceFulfillment.vue'
import ShopeeFulfillmentDialog from './shopeeFulfillmentDialog.vue'
import OzonFulfillmentDialog from './ozonFulfillmentDialog.vue'
import OzonCarriageDialog from './ozonCarriageDialog.vue'
import FulfillmentLabelsDialog from './fulfillmentLabelsDialog.vue'
import OrderNotesDialog from './orderNotesDialog.vue'
import WarehouseNoticeBatchDialog from './warehouseNoticeBatchDialog.vue'
import WarehouseOrderNotice from './warehouseOrderNotice.vue'
import WarehouseTrackingDialog from './warehouseTrackingDialog.vue'
import OrderWarehouseDialog from './orderWarehouseDialog.vue'
import { getOzonStores, syncOzonOrders } from '@/api/ozon'
import workspaceEnter from '@/utils/workspaceEnter'

const platformOptions = [{ value: 'shopee', label: 'Shopee' }, { value: 'tiktok', label: 'TikTok Shop' }, { value: 'ozon', label: 'Ozon' }]
const statuses = {
  READY_TO_SHIP: '待出货', RETRY_SHIP: '重新投递', AWAITING_SHIPMENT: '待发货', PROCESSED: '已安排物流',
  AWAITING_COLLECTION: '待揽收', PARTIALLY_SHIPPING: '部分发货', SHIPPED: '已发货',
  TO_CONFIRM_RECEIVE: '待收货', IN_TRANSIT: '运输中', DELIVERED: '已送达', COMPLETED: '已完成',
  AWAITING_PACKAGING: '待组包', AWAITING_DELIVER: '待交运', ACCEPTANCE_IN_PROGRESS: '平台验收中',
  DELIVERING: '配送中', DRIVER_PICKUP: '承运商取货中',
  UNPAID: '待付款', ON_HOLD: '暂挂', IN_CANCEL: '取消中', CANCELLED: '已取消',
  INVOICE_PENDING: '待开票', AWAITING_APPROVE: '待审核', AWAITING_REGISTRATION: '待登记'
}
const fulfillmentStages = {
  UNASSIGNED: '待分仓', TO_PICK: '待拣货', PICKING: '拣货中', PACKING: '打包中',
  READY: '待发货', LABEL_READY: '已出面单', DISPATCHED: '已出库'
}
const defaultFilters = () => ({ platform: '', status: '', region: '', shopId: '', sku: '', orderIds: '', trackingNumber: '',
  noteKeyword: '', warehouseNotice: '', noticeWarehouse: '', deadline: '', sort: 'RECENT' })
const advancedFields = ['region', 'shopId', 'noteKeyword', 'warehouseNotice', 'noticeWarehouse', 'deadline']

function retryableListError(error) {
  const requestError = error.originalError
  return [500, 502, 503, 504].includes(error.status) ||
    (requestError && !requestError.response && (requestError.code === 'ECONNABORTED' || requestError.request))
}

export default {
  name: 'FulfillmentOrders',
  directives: { workspaceEnter },
  components: { MarketplaceFulfillment, ShopeeFulfillmentDialog, OzonFulfillmentDialog, OzonCarriageDialog, FulfillmentLabelsDialog,
    OrderWarehouseDialog, OrderNotesDialog, WarehouseOrderNotice, WarehouseNoticeBatchDialog, WarehouseTrackingDialog, WarehouseDirectorySelect },
  props: { shipped: Boolean },
  data() { return { platforms: platformOptions, platformStatuses: Object.keys(statuses), filters: defaultFilters(), dates: null, tab: 'PROCESSING', page: 1, total: 0,
    counts: { processing: 0, dispatch: 0 }, orders: [], loading: false, listError: '', loadedListKey: '',
    pageSize: 20, pageSizeDraft: 20, pageSizeLoading: true, translations: {}, translating: {},
    selected: [], batch: [], sequence: 0, filtersExpanded: false,
    noticeVisible: false, noticeOrder: null, productDetail: null, assignment: { visible: false, order: null, warehouse: '', saving: false },
    ozonSync: { visible: false, running: false, loading: false, shops: [], shopId: '', days: 14, cursor: null, end: null, count: null } } },
  computed: {
    canUseInventory() { return this.$store.getters.hasFeature('INVENTORY') },
    canAssignWarehouse() { return this.$store.getters.hasPermission('WAREHOUSE_ASSIGN') },
    pendingViews() {
      return [
        { value: 'PROCESSING', label: '待处理', count: this.counts.processing },
        { value: 'DISPATCH', label: '待发货', count: this.counts.dispatch },
        { value: 'ALL_PENDING', label: '全部待履约', count: this.counts.processing + this.counts.dispatch }
      ]
    },
    allSelected() { return this.orders.length > 0 && this.orders.length === this.selected.length },
    selectionStatus() {
      if (this.selected.length) return `已选 ${this.selected.length} 单`
      if (!this.orders.length && this.loading) return '正在查询订单'
      if (!this.orders.length && this.listError) return '订单加载失败'
      return `共 ${this.total} 单`
    },
    selectedRows() { return this.orders.filter(order => this.selected.includes(this.rowKey(order))) },
    actionable() { return this.selectedRows.filter(this.canOpen) },
    shopeeLabelSelection() { return this.actionable.filter(order => order.platform === 'shopee' && this.labelAction(order) === '申请面单') },
    noticeQueue() { return this.tab === 'ALL_PENDING' && this.filters.warehouseNotice === 'REPORTED' },
    advancedCount() { return advancedFields.filter(field => this.filters[field]).length + (this.dates ? 1 : 0) },
    hasOrderFilters() { return this.advancedCount > 0 || ['platform', 'status', 'orderIds', 'sku', 'trackingNumber'].some(field => this.filters[field]) }
  },
  watch: { shipped() { this.tab = 'PROCESSING'; this.filtersExpanded = false; this.reset() } },
  async created() {
    try { this.pageSize = this.pageSizeDraft = (await getOrderPageSize()).data }
    catch (_) { /* The list is available if the preference cannot be loaded. */ }
    finally { this.pageSizeLoading = false }
    if (!this._isDestroyed) this.load()
  },
  beforeDestroy() {
    this.sequence++
    if (this.cancelList) this.cancelList()
  },
  methods: {
    async load(options = {}) {
      const current = ++this.sequence
      if (this.cancelList) this.cancelList()
      const cancellation = axios.CancelToken.source()
      this.cancelList = cancellation.cancel
      this.loading = true
      this.listError = ''
      const keepSelection = options && options.keepSelection
      if (!keepSelection) this.selected = []
      const dates = this.dates || []
      const params = {
        ...this.filters, view: this.shipped ? 'SHIPPED' : this.tab, page: this.page, size: this.pageSize, region: this.filters.region.toUpperCase(),
        createdFrom: dates[0] ? Math.floor(dates[0].getTime() / 1000) : undefined,
        createdTo: dates[1] ? Math.floor(dates[1].getTime() / 1000) : undefined
      }
      const listKey = JSON.stringify(params)
      if (listKey !== this.loadedListKey) {
        this.loadedListKey = ''
        this.orders = []
        this.total = 0
      }
      const fetchPage = () => request({ url: '/api/fulfillment/orders', method: 'get', params,
        silentError: true, timeout: 12000, cancelToken: cancellation.token })
      try {
        let result
        try {
          result = await fetchPage()
        } catch (error) {
          if (current !== this.sequence || !retryableListError(error)) throw error
          await new Promise(resolve => setTimeout(resolve, 400))
          if (current !== this.sequence) return
          result = await fetchPage()
        }
        if (current !== this.sequence) return
        this.loadedListKey = listKey
        this.orders = result.data.orders
        this.counts = result.data.counts
        this.total = result.data.total
        if (keepSelection) {
          const keys = new Set(this.orders.map(this.rowKey))
          this.selected = this.selected.filter(key => keys.has(key))
        }
      } catch (error) {
        if (current === this.sequence && !axios.isCancel(error)) this.listError = error.message || '订单列表暂时无法加载'
      } finally {
        if (current === this.sequence) {
          this.loading = false
          this.cancelList = null
        }
      }
    },
    applyFilters() { this.filtersExpanded = false; this.search() },
    reset() { this.filters = defaultFilters(); this.dates = null; this.search() },
    changeView(value) { if (this.tab !== value) { this.tab = value; this.search() } },
    toggleNoticeQueue() {
      this.filters.warehouseNotice = this.noticeQueue ? '' : 'REPORTED'
      this.tab = 'ALL_PENDING'
      this.search()
    },
    search() { this.page = 1; this.load() },
    changePage(page) { this.page = page; this.load() },
    rowKey(order) { return [order.platform, order.shopId, order.orderId].join(':') },
    remarkKey(order) { return JSON.stringify([this.rowKey(order), order.buyerRemark]) },
    async translateRemark(order) {
      const key = this.remarkKey(order)
      if (this.translating[key]) return
      this.$set(this.translating, key, true)
      try { this.$set(this.translations, key, (await translateBuyerRemark(order)).data) }
      catch (_) { /* Request errors are shown by the interceptor. */ }
      finally { this.$delete(this.translating, key) }
    },
    async setPageSize(size) {
      if (!Number.isInteger(size)) { this.pageSizeDraft = this.pageSize; return }
      if (this.pageSizeLoading || size === this.pageSize) return
      this.pageSizeLoading = true
      try {
        this.pageSize = (await saveOrderPageSize(size)).data
        this.search()
      } catch (_) { this.pageSizeDraft = this.pageSize }
      finally { this.pageSizeLoading = false }
    },
    select(order, value) {
      const key = this.rowKey(order)
      this.selected = value ? [...new Set([...this.selected, key])] : this.selected.filter(item => item !== key)
    },
    selectAll(value) { this.selected = value ? this.orders.map(this.rowKey) : [] },
    canOpen(order) { return ['tiktok', 'shopee', 'ozon'].includes(String(order.platform).toLowerCase()) },
    canAssignOrder(order) {
      const fulfillment = String(order.fulfillment || '').toUpperCase()
      if (order.platform === 'shopee') return fulfillment !== 'FULFILLED_BY_SHOPEE'
      return order.platform !== 'tiktok' || !fulfillment || fulfillment === 'FULFILLMENT_BY_SELLER'
    },
    openAssignment(order) { this.assignment = { visible: true, order, warehouse: '', saving: false } },
    async saveAssignment() {
      const state = this.assignment
      if (state.saving || !state.warehouse) return
      state.saving = true
      try {
        const { data: warehouse } = await assignFulfillmentWarehouse(state.order, state.warehouse)
        state.order.assignedWarehouse = warehouse
        state.visible = false
        this.$message.success('已分配到' + warehouse)
        this.load()
      } catch (_) { /* The request interceptor reports failures. */ }
      finally { state.saving = false }
    },
    openOrder(order, options) { this.batch = []; this.openDialog(order, options) },
    labelAction(order) {
      if (this.shipped || order.fulfillmentStage === 'LABEL_READY') return '查看面单'
      return '申请面单'
    },
    openLabel(order) {
      const action = this.labelAction(order)
      this.$refs.labels.open([order], { start: action === '申请面单' && order.platform === 'shopee' })
    },
    async onLabelsReady({ orders, focus, requested }) {
      if (!this.shipped && focus) {
        const order = orders[0]
        this.tab = 'PROCESSING'
        this.page = 1
        this.dates = null
        this.filters = { ...defaultFilters(), platform: order.platform, orderIds: order.orderId }
        await this.load()
        if (this.orders.some(item => this.rowKey(item) === this.rowKey(order) && item.fulfillmentStage === 'LABEL_READY')) {
          this.$message.success('面单已生成，订单已移入待处理')
        }
        return
      }
      await this.load({ keepSelection: true })
      if (!this.shipped && requested) this.$message.success(`${orders.length} 单面单已就绪，可在待处理中查看`)
    },
    productLink(order, item) {
      return order.platform === 'shopee' ? shopeeProductLink(order.region, order.shopId, item.marketplaceItemId) : ''
    },
    platformWarehouse(order, item) {
      const itemWarehouse = item && item.platformWarehouse
      const orderWarehouse = order.platformWarehouse
      const shown = itemWarehouse && (itemWarehouse.name || itemWarehouse.id) ? itemWarehouse : orderWarehouse || itemWarehouse
      if (!shown) return ''
      return shown.name || (shown.id ? `仓库 ID ${shown.id}` : shown.overseas ? '海外仓' : '')
    },
    openPlatformTracking(order, packet) {
      if (!packet && order.packages.length > 1) {
        this.openOrder(order)
        return
      }
      const selected = packet || order.packages[0]
      this.$refs.tracking.open(selected && selected.trackingNumber, order.carrier, async () => {
        const result = await shopeeOrderTracking(order, selected && selected.packageId)
        const number = result.data && result.data.trackingNumber
        if (number && selected) selected.trackingNumber = number
        if (number && !selected && !order.packages.length) order.packages.push({ packageId: 'order', trackingNumber: number, state: '' })
        return result
      })
    },
    openWarehouse(order, mode, line) { this.$refs.warehouse.open(order, mode, line) },
    stockMatch(order, item) {
      const matches = order.stockMatches || {}
      return Object.prototype.hasOwnProperty.call(matches, item.lineId) ? matches[item.lineId] : null
    },
    stockMatchLabel(order, item) {
      const match = this.stockMatch(order, item)
      if (!match) return '未匹配'
      if (match.orderedUnits && (match.orderedUnits !== item.quantity || match.sourceSku !== (item.sku || '').trim())) return '待核对'
      if (!match.expressUnits) return '已匹配'
      return match.components.length ? '库存 + 采购' : '采购快递'
    },
    stockWarehouse(order) {
      const match = Object.values(order.stockMatches || {}).find(row => row.components.length)
      return order.warehouse || (match && match.warehouse)
    },
    matchedStockQuantity(order) {
      return order.items.reduce((total, item) => {
        const match = this.stockMatch(order, item)
        if (!match || this.stockMatchLabel(order, item) === '待核对') return total
        const perUnit = match.components.reduce((sum, part) => sum + part.quantity, 0)
        return total + perUnit * (item.quantity - match.expressUnits)
      }, 0)
    },
    openNotice(order) { this.noticeOrder = order; this.noticeVisible = true },
    openDialog(order, options) {
      const dialog = { shopee: 'shopee', tiktok: 'packages', ozon: 'ozon' }[String(order.platform).toLowerCase()]
      this.$refs[dialog].open(order, options)
    },
    async openOzonSync() {
      const state = this.ozonSync
      state.visible = true
      state.loading = true
      try {
        state.shops = (await getOzonStores()).data || []
        if (!state.shopId && state.shops.length === 1) state.shopId = state.shops[0].clientId
      } catch (_) { /* Request errors are displayed by the interceptor. */ } finally { state.loading = false }
    },
    resetOzonSync() { Object.assign(this.ozonSync, { cursor: null, end: null, count: null }) },
    async runOzonSync() {
      const state = this.ozonSync
      if (state.running) return
      state.running = true
      try {
        const previousCount = state.cursor ? state.count : 0
        const result = (await syncOzonOrders(state.shopId, { days: state.days,
          end: state.cursor ? state.end : null, cursor: state.cursor })).data
        Object.assign(state, { cursor: result.cursor, end: result.end, count: previousCount + result.count })
        this.search()
      } catch (_) { /* Request errors are displayed by the interceptor. */ } finally { state.running = false }
    },
    openBatch() { this.batch = [...this.actionable]; this.advanceBatch() },
    advanceBatch() {
      const next = this.batch.shift()
      if (next) return this.$nextTick(() => this.openDialog(next))
      this.load()
    },
    exportOrders() {
      const rows = this.selectedRows.length ? this.selectedRows : this.orders
      const csv = [['平台', '订单号', '店铺 ID', '站点', '履约状态', '平台订单状态', '物流', '平台运单号', '仓库运单号', '出库仓库', '预报状态', '预报仓库', '预报来源编号'], ...rows.map(order => [
        this.platformLabel(order.platform), order.orderId, order.shopId, order.region, this.fulfillmentLabel(order.fulfillmentStage), this.statusLabel(order.status),
        order.carrier, order.packages.map(packet => packet.trackingNumber).filter(Boolean).join(' / '),
        (order.warehouseTracking || []).map(entry => entry.trackingNumber).join(' / '), order.warehouse,
        this.noticeStatus(order), order.warehouseNotice && order.warehouseNotice.warehouse, order.warehouseNotice && order.warehouseNotice.sourceNumber
      ])].map(row => row.map(this.csvField).join(',')).join('\r\n')
      this.download(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }), this.shipped ? '已发货订单.csv' : '待处理订单.csv')
    },
    csvField(value) {
      const text = String(value == null ? '' : value)
      return '"' + (/^[=+\-@\t\r]/.test(text) || /^\d{12,}$/.test(text) ? "'" : '') + text.replace(/"/g, '""') + '"'
    },
    noticeStatus(order) {
      const notice = order.warehouseNotice
      if (!notice) return '未预报'
      if (notice.source === 'STOCK') return notice.receivedAt ? '仓库已配货' : '已预报 · 待配货'
      return notice.receivedAt ? '仓库已收货' : '已预报 · 待收货'
    },
    noticeTrackingNumbers(notice) { return [...new Set(String(notice.sourceNumber || '').split('/').map(number => number.trim()).filter(Boolean))] },
    deadlineTone(seconds) {
      if (!seconds) return ''
      const remaining = seconds - Date.now() / 1000
      return remaining < 0 ? 'overdue' : remaining <= 86400 ? 'due-soon' : ''
    },
    download(blob, name) {
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url; link.download = name; link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    },
    printPicking() {
      const popup = window.open('', '_blank')
      if (!popup) return this.$message.warning('请允许打开打印窗口')
      const doc = popup.document
      doc.title = '订单拣货单'
      const title = doc.createElement('h1')
      title.textContent = '订单拣货单'; doc.body.appendChild(title)
      this.selectedRows.forEach(order => {
        const heading = doc.createElement('h2')
        heading.textContent = `${this.platformLabel(order.platform)} · ${order.orderId}`; doc.body.appendChild(heading)
        const items = doc.createElement('ul')
        order.items.forEach(item => {
          const row = doc.createElement('li')
          row.textContent = `${item.sku || ''} ${item.name || ''} ${item.variation || ''} × ${item.quantity}`
          items.appendChild(row)
        })
        doc.body.appendChild(items)
      })
      popup.print()
    },
    formatDate(seconds) { return seconds > 0 ? new Date(seconds * 1000).toLocaleString('zh-CN') : '—' },
    platformLabel(value) { const platform = platformOptions.find(item => item.value === String(value).toLowerCase()); return platform ? platform.label : value },
    statusLabel(code) { return statuses[code] || code || '—' },
    fulfillmentLabel(code) { return fulfillmentStages[code] || '—' }
  }
}
</script>

<style scoped>
.order-operations { min-height: calc(100vh - 138px); padding-block: 27px 38px; color: var(--erp-ink); }
.list-error { margin-bottom: 12px; }
.page-title { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 20px; margin-bottom: 22px; }
.page-title h1 { font-size: clamp(27px, 2.7vw, 37px); font-weight: 620; letter-spacing: -.028em; line-height: 1.25; }
.page-actions,.filter-buttons,.selection-tools,.bulk-actions,.card-actions,.order-state { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; }
.page-actions .el-button,.filter-buttons .el-button,.bulk-actions .el-button,.card-actions .el-button { margin: 0; }
.controls,.order-card { border: 1px solid var(--erp-line); background: var(--erp-surface); border-radius: var(--erp-radius); }
.controls { margin-bottom: 19px; }
.view-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 16px; border-bottom: 1px solid var(--erp-line); }
.order-views { display: flex; align-items: stretch; gap: 22px; min-width: 0; }
.order-view,.queue-button,.advanced-toggle { display: inline-flex; align-items: center; justify-content: center; gap: 7px; background: transparent; color: var(--erp-muted); cursor: pointer; font-size: 13px; font-weight: 620; }
.order-view { position: relative; padding: 14px 1px 13px; white-space: nowrap; }
.order-view::after { position: absolute; right: 0; bottom: -1px; left: 0; height: 2px; border-radius: 2px; content: ''; }
.order-view[aria-pressed="true"],.order-view:hover { color: var(--erp-primary); }
.order-view[aria-pressed="true"]::after { background: var(--erp-primary); }
.order-view strong,.filter-count { min-width: 20px; padding: 2px 5px; border-radius: 6px; background: #f0f1f5; font-size: 11px; font-variant-numeric: tabular-nums; font-weight: 680; }
.order-view[aria-pressed="true"] strong,.filter-count { background: var(--erp-soft); color: var(--erp-primary); }
.queue-button,.advanced-toggle { min-height: 32px; padding: 0 9px; border-radius: 6px; color: var(--erp-ink); }
.queue-button:hover,.queue-button[aria-pressed="true"],.advanced-toggle:hover,.advanced-toggle[aria-expanded="true"] { background: var(--erp-soft); color: var(--erp-primary); }
.filters { padding: 15px 16px; }
.filter-main,.filter-detail { display: grid; column-gap: 12px; row-gap: 10px; align-items: end; }
.filter-main { grid-template-columns: minmax(100px,.7fr) minmax(122px,.9fr) repeat(3,minmax(110px,1fr)) auto; }
.filter-detail { grid-template-columns: repeat(4,minmax(0,1fr)); margin-top: 15px; padding-top: 12px; border-top: 1px solid var(--erp-line); }
.filter-detail .date-filter { grid-column: span 2; }
.filter-buttons { min-height: 32px; }
.filters ::v-deep .el-form-item { margin: 0; min-width: 0; }
.filters ::v-deep .el-form-item__label { padding-bottom: 5px; text-align: left; font-size: 12px; line-height: 1.3; font-weight: 620; color: var(--erp-muted); }
.filters .el-input,.filters .el-select,.filters .el-date-editor { width: 100%; max-width: 100%; }
.list-toolbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 9px 13px; margin-bottom: 11px; }
.selection-tools { gap: 11px; }
.selection-tools ::v-deep .el-checkbox { margin: 0; }
.selection-tools ::v-deep .el-checkbox__label,.selection-count { font-size: 12px; font-weight: 600; color: var(--erp-muted); }
.selection-count { padding-left: 11px; border-left: 1px solid var(--erp-line); font-variant-numeric: tabular-nums; }
.bulk-actions { gap: 5px; margin-left: auto; }
.bulk-actions .el-button { padding-right: 9px; padding-left: 9px; }
.sort { width: 144px; }
.orders { display: grid; gap: 12px; min-height: 120px; }
.orders ::v-deep .el-empty { border: 1px dashed var(--erp-line); border-radius: var(--erp-radius); background: var(--erp-surface); }
.order-card { min-width: 0; box-shadow: 0 1px 2px rgba(24,32,48,.035); }
.order-card.is-selected { border-color: var(--erp-accent-line); box-shadow: 0 0 0 1px var(--erp-soft); }
.order-head { display: grid; grid-template-columns: auto minmax(0,1fr) auto auto; align-items: center; gap: 13px; padding: 13px 16px; border-bottom: 1px solid var(--erp-line); }
.order-head ::v-deep .el-checkbox { margin: 0; }
.order-id > strong { display: block; color: var(--erp-ink); font-size: 15px; font-weight: 700; letter-spacing: -.014em; }
.order-shop { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; margin-top: 4px; color: var(--erp-muted); font-size: 12px; }
.platform-mark { display: inline-flex; align-items: center; gap: 5px; font-weight: 660; }
.platform-mark::before { display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: #737d90; content: ''; }
.platform-mark[data-platform="shopee"]::before { background: #ed633c; }
.platform-mark[data-platform="tiktok"]::before { background: #2f3548; }
.platform-mark[data-platform="ozon"]::before { background: #2765e8; }
.status-pill { display: inline-flex; align-items: center; gap: 5px; padding: 4px 8px; border-radius: 6px; background: #f5f0e1; color: #684d1d; font-size: 12px; font-weight: 620; white-space: nowrap; }
.status-pill::before { width: 5px; height: 5px; border-radius: 50%; background: currentColor; content: ''; }
.status-pill.is-dispatched { background: #e9f6ef; color: #226947; }
.amount { border-left: 1px solid var(--erp-line); padding-left: 13px; white-space: nowrap; font-variant-numeric: tabular-nums; font-size: 15px; font-weight: 700; }
.amount span { font-size: 11px; color: var(--erp-muted); font-weight: 600; }
.order-body { display: grid; grid-template-columns: minmax(230px,1.5fr) minmax(165px,1fr) minmax(160px,.93fr); padding: 14px 16px; font-size: 13px; }
.products,.logistics,.packages { min-width: 0; }
.products { padding-right: 15px; }
.logistics,.packages { padding-left: 15px; border-left: 1px solid var(--erp-line); }
.logistics { padding-right: 15px; }
.logistics h2,.packages h2 { display: flex; align-items: baseline; gap: 6px; font-size: 12px; font-weight: 660; }
.logistics h2 i,.packages h2 i { color: var(--erp-muted); }
.product { display: grid; grid-template-columns: 45px minmax(0,1fr) auto; align-items: center; gap: 10px; }
.product + .product { margin-top: 10px; padding-top: 10px; border-top: 1px solid #edf0f4; }
.product-name strong { font-size: 13px; line-height: 1.5; font-weight: 650; }
.product-name small,.packet small { display: block; margin-top: 3px; font-size: 12px; color: var(--erp-muted); }
.order-link { padding: 0; border: 0; background: transparent; color: var(--erp-primary); text-align: left; cursor: pointer; overflow-wrap: anywhere; font: inherit; }
.order-link:hover { text-decoration: underline; text-underline-offset: 2px; }
.order-link:focus-visible { outline: 2px solid var(--erp-primary); outline-offset: 3px; border-radius: 2px; }
.product-link { display: block; max-width: 100%; }
.product-link i { margin-inline-start: 3px; font-size: 11px; }
.product-name .platform-stock-site { color: var(--erp-ink); margin-top: 5px; }
.stock-match-link { border: 0; border-radius: 5px; padding: 2px 7px; margin-top: 5px; font: inherit; font-size: 11px; color: var(--erp-muted); background: var(--erp-bg); cursor: pointer; }
.stock-match-link:hover { text-decoration: underline; }
.stock-match-ok { color: #176448; background: #e9f5ee; }
.product-detail { display: grid; gap: 8px; overflow-wrap: anywhere; }
.product-detail .el-image { width: min(100%, 280px); height: 180px; margin: 0 auto 6px; }
.platform-waybills { margin-top: 4px; font-size: 12px; }
.order-id strong,.product-name,.packet span { overflow-wrap: anywhere; }
.quantity { padding: 3px 6px; border-radius: 5px; background: #f1f3f7; color: var(--erp-muted); white-space: nowrap; font-weight: 650; }
.image { width: 45px; height: 45px; border-radius: 7px; background: #f2f4f8; }
.product-placeholder { display: grid; place-items: center; color: #728099; font-size: 18px; }
.logistics dl { margin-top: 6px; }
.logistics dl div { display: grid; grid-template-columns: 29px minmax(0,1fr); gap: 9px; margin-top: 4px; }
.logistics dt,.muted { color: var(--erp-muted); font-size: 12px; }
.logistics dd { margin: 0; overflow-wrap: anywhere; font-size: 12px; font-variant-numeric: tabular-nums; }
.overdue { color: #a4373f; font-weight: 700; }
.due-soon { color: #855510; font-weight: 700; }
.packet,.muted { margin-top: 6px; }
.package-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 8px 0; }
.package-actions .el-button { margin: 0; }
.packet span { font-size: 12px; font-weight: 600; }
.tracking-links { display: flex; flex-wrap: wrap; gap: 2px 8px; }
.tracking-link { padding: 0; background: transparent; color: var(--erp-primary); cursor: pointer; overflow-wrap: anywhere; text-align: left; font-size: 12px; font-weight: 650; }
.tracking-link:hover { text-decoration: underline; }
.packet .notice-complete { color: #226947; }
.order-notes { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 0 16px 12px; padding: 8px 10px; border-radius: 6px; background: #f6f7fb; color: var(--erp-muted); font-size: 12px; }
.order-notes span { white-space: pre-wrap; overflow-wrap: anywhere; }
.order-notes strong { margin-right: 4px; color: var(--erp-ink); }
.order-footer { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 6px 12px; padding: 8px 16px; border-top: 1px solid var(--erp-line); }
.text-action { padding: 4px 0; background: transparent; color: var(--erp-muted); font-size: 12px; cursor: pointer; }
.text-action:hover { color: var(--erp-primary); }
.card-actions { gap: 10px; }
.assigned-warehouse { color: var(--erp-primary); font-size: 12px; font-weight: 650; }
.card-actions ::v-deep .el-button--text { color: var(--erp-muted); padding: 5px 1px; }
.card-actions ::v-deep .el-button--text:hover { color: var(--erp-primary); }
.notice-reference { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; }
.notice-reference span { color: var(--erp-muted); }
.order-pagination { display: flex; justify-content: flex-end; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.order-pagination label { font-size: 12px; color: var(--erp-muted); }
.order-pagination .el-input-number { width: 48px; margin-inline: 2px; }
.buyer-remark { flex: 1 0 100%; white-space: pre-wrap; overflow-wrap: anywhere; }
.buyer-remark .el-button { margin-inline-start: 7px; padding-block: 2px; }
.buyer-translation { margin-top: 4px; }
@media (max-width: 1260px) {
  .filter-main { grid-template-columns: repeat(5,minmax(0,1fr)); }
  .filter-buttons { grid-column: 1 / -1; }
}
@media (max-width: 1020px) {
  .order-operations { padding-block: 20px 28px; }
  .bulk-actions { order: 3; width: 100%; margin-left: 0; }
  .order-body { grid-template-columns: minmax(0,1fr) minmax(0,1fr); row-gap: 12px; }
  .products { grid-column: 1 / -1; padding: 0 0 11px; border-bottom: 1px solid var(--erp-line); }
  .logistics { padding-left: 0; border-left: 0; }
}
@media (max-width: 760px) {
  .order-operations { padding-block: 16px 24px; }
  .page-title { margin-bottom: 14px; }
  .page-actions { gap: 5px; }
  .page-actions .el-button { padding-right: 8px; padding-left: 8px; }
  .view-bar { align-items: flex-start; flex-direction: column; gap: 3px; padding: 0 10px 7px; }
  .order-views { gap: 10px; }
  .order-view { min-height: 44px; padding-top: 10px; font-size: 12px; }
  .queue-button { padding-left: 1px; min-height: 44px; font-size: 12px; }
  .filters { padding: 10px; }
  .filter-main,.filter-detail { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 8px; }
  .order-head,.order-body,.order-footer { padding: 10px; }
  .order-head { grid-template-columns: auto minmax(0,1fr) auto; gap: 7px; }
  .order-state { grid-row: 2; grid-column: 2 / -1; }
  .amount { padding-left: 6px; font-size: 13px; }
  .product { grid-template-columns: 34px minmax(0,1fr) auto; gap: 6px; }
  .image { width: 34px; height: 34px; }
  .logistics,.packages { padding-right: 0; }
  .packages { padding-left: 8px; }
  .order-footer { gap: 7px; }
  .card-actions { gap: 6px; }
}
@media (max-width: 360px) {
  .order-views { flex-wrap: wrap; }
  .order-body { grid-template-columns: minmax(0,1fr); }
  .packages { padding: 10px 0 0; border-left: 0; border-top: 1px solid var(--erp-line); }
}
</style>
