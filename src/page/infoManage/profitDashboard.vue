<template>
  <div class="profit-page" v-loading="loading">
    <div class="page-header">
      <div>
        <h1>利润分析</h1>
        <p>{{ calculationNote }}</p>
      </div>
      <el-tag type="info" effect="plain">{{ filters.platform === 'TIKTOK' ? 'TikTok 官方结算优先' : '平台结算口径' }}</el-tag>
    </div>

    <section class="filter-panel">
      <el-form :inline="true" size="small" label-position="top">
        <el-form-item label="平台">
          <el-select v-model="filters.platform" @change="search">
            <el-option label="Shopee" value="SHOPEE" />
            <el-option label="TikTok Shop" value="TIKTOK" />
          </el-select>
        </el-form-item>
        <el-form-item label="统计时间">
          <el-date-picker
            v-model="filters.dateRange"
            type="datetimerange"
            range-separator="至"
            start-placeholder="开始时间"
            end-placeholder="结束时间"
            :clearable="false"
            :picker-options="pickerOptions"
            value-format="yyyy-MM-dd HH:mm:ss"
          />
        </el-form-item>
        <el-form-item label="店铺">
          <el-select v-model="filters.shopId" clearable filterable placeholder="全部店铺">
            <el-option
              v-for="shop in availableShopList"
              :key="shop.shopId"
              :label="shop.shopName"
              :value="String(shop.shopId)"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="币种">
          <el-select v-model="filters.currency" clearable placeholder="全部币种">
            <el-option v-for="item in currencyOptions" :key="item" :label="item" :value="item" />
          </el-select>
        </el-form-item>
        <el-form-item label="仓库">
          <el-select v-model="filters.warehouseType" clearable placeholder="全部仓库">
            <el-option label="国内仓" value="DOMESTIC" />
            <el-option label="海外仓" value="OVERSEAS" />
            <el-option label="混合仓" value="MIXED" />
            <el-option label="未识别" value="UNKNOWN" />
          </el-select>
        </el-form-item>
        <el-form-item label="订单号">
          <el-input v-model.trim="filters.orderSn" clearable placeholder="精确查询订单号" @keyup.enter.native="search" />
        </el-form-item>
        <el-form-item label="SKU">
          <el-input v-model.trim="filters.skus" clearable placeholder="输入部分 SKU" @keyup.enter.native="search" />
        </el-form-item>
        <el-form-item class="filter-actions">
          <el-button type="primary" icon="el-icon-search" @click="search">查询</el-button>
          <el-button icon="el-icon-refresh" @click="resetFilters">重置</el-button>
          <el-button
            v-if="filters.platform === 'TIKTOK' && $store.getters.hasPermission('FINANCE_SYNC')"
            type="success"
            icon="el-icon-download"
            :loading="financeSyncing"
            @click="syncTiktokFinance"
          >同步 TikTok 财务数据</el-button>
        </el-form-item>
      </el-form>
      <p v-if="financeSyncMessage" class="finance-sync-message">{{ financeSyncMessage }}</p>
    </section>

    <div class="metric-grid">
      <article class="metric-card metric-card--income">
        <span>{{ incomeLabel }}</span>
        <strong>¥ {{ money(overview.totalSettlementAmount) }}</strong>
        <small>{{ integer(overview.totalOrderCount) }} 单{{ filters.platform === 'TIKTOK' ? '已付款' : '已结算' }}</small>
      </article>
      <article class="metric-card metric-card--cost">
        <span>成本</span>
        <strong>¥ {{ money(overview.totalCostAmount) }}</strong>
        <small>商品成本与现有附加成本</small>
      </article>
      <article class="metric-card" :class="profitClass(overview.totalProfit)">
        <span>利润</span>
        <strong>¥ {{ signedMoney(overview.totalProfit) }}</strong>
        <small>收入减成本</small>
      </article>
      <article class="metric-card metric-card--rate">
        <span>投入回报率</span>
        <strong>{{ percent(overview.profitRate) }}</strong>
        <small>利润 / 成本</small>
      </article>
      <article class="metric-card metric-card--average">
        <span>平均单利</span>
        <strong>¥ {{ signedMoney(overview.averageOrderProfit) }}</strong>
        <small>每个结算订单平均利润</small>
      </article>
      <article class="metric-card metric-card--loss">
        <span>亏损订单</span>
        <strong>{{ integer(overview.lossOrderCount) }}</strong>
        <small>占比 {{ lossRate }}</small>
      </article>
      <article v-if="filters.platform === 'TIKTOK'" class="metric-card metric-card--refund">
        <span>退款金额</span>
        <strong>¥ {{ money(overview.totalRefundAmount) }}</strong>
        <small>官方 SKU 退款汇总，仅已出账订单</small>
      </article>
      <article v-if="filters.platform === 'TIKTOK'" class="metric-card metric-card--cost">
        <span>平台费税</span>
        <strong>¥ {{ money(overview.totalFeeAndTaxAmount) }}</strong>
        <small>按绝对值汇总已出账订单</small>
      </article>
      <article v-if="filters.platform === 'TIKTOK'" class="metric-card metric-card--cost">
        <span>平台运费</span>
        <strong>¥ {{ money(overview.totalShippingCostAmount) }}</strong>
        <small>按绝对值汇总已出账订单</small>
      </article>
      <article v-if="filters.platform === 'TIKTOK'" class="metric-card metric-card--rate">
        <span>结算调整</span>
        <strong>¥ {{ signedMoney(overview.totalAdjustmentAmount) }}</strong>
        <small>关联到订单的正负调整</small>
      </article>
    </div>

    <section class="panel warehouse-panel">
      <div class="panel-title">
        <div><h2>仓库利润对比</h2><p>按订单商品保存的仓库标记统计；此处保留全部仓库类别，便于横向比较</p></div>
      </div>
      <el-table :data="warehouseSummaries" size="small" empty-text="暂无仓库分类数据">
        <el-table-column prop="warehouseLabel" label="仓库类型" width="130">
          <template slot-scope="scope"><el-tag :type="warehouseTagType(scope.row.warehouseType)" effect="plain">{{ scope.row.warehouseLabel }}</el-tag></template>
        </el-table-column>
        <el-table-column label="订单" width="100" align="right"><template slot-scope="scope">{{ integer(scope.row.orderCount) }}</template></el-table-column>
        <el-table-column label="收入" min-width="130" align="right"><template slot-scope="scope">¥ {{ money(scope.row.settlementAmount) }}</template></el-table-column>
        <el-table-column label="成本" min-width="130" align="right"><template slot-scope="scope">¥ {{ money(scope.row.costAmount) }}</template></el-table-column>
        <el-table-column label="利润" min-width="130" align="right"><template slot-scope="scope"><span :class="amountClass(scope.row.profit)">¥ {{ signedMoney(scope.row.profit) }}</span></template></el-table-column>
        <el-table-column label="回报率" width="110" align="right"><template slot-scope="scope">{{ percent(scope.row.profitRate) }}</template></el-table-column>
        <el-table-column label="亏损单" width="100" align="right"><template slot-scope="scope">{{ integer(scope.row.lossOrderCount) }}</template></el-table-column>
      </el-table>
    </section>

    <div class="chart-grid">
      <section class="panel chart-panel chart-panel--wide">
        <div class="panel-title">
          <div><h2>利润趋势</h2><p>按{{ filters.platform === 'TIKTOK' ? '付款' : '结算' }}日期统计收入、成本和利润</p></div>
        </div>
        <div ref="trendChart" class="chart" />
      </section>
      <section class="panel chart-panel">
        <div class="panel-title">
          <div><h2>店铺利润排行</h2><p>按利润从高到低</p></div>
        </div>
        <div ref="shopChart" class="chart" />
      </section>
      <section class="panel chart-panel">
        <div class="panel-title">
          <div><h2>盈利订单结构</h2><p>盈利与亏损订单数量</p></div>
        </div>
        <div ref="structureChart" class="chart" />
      </section>
    </div>

    <div class="table-grid">
      <section class="panel">
        <div class="panel-title">
          <div><h2>店铺汇总</h2><p>{{ shopSummaries.length }} 个店铺</p></div>
        </div>
        <el-table :data="shopSummaries" size="small" height="360" empty-text="暂无店铺数据">
          <el-table-column prop="shopName" label="店铺" min-width="160" show-overflow-tooltip>
            <template slot-scope="scope">{{ scope.row.shopName || getShopName(scope.row.shopId) }}</template>
          </el-table-column>
          <el-table-column label="订单" width="78" align="right"><template slot-scope="scope">{{ integer(scope.row.orderCount) }}</template></el-table-column>
          <el-table-column label="收入" min-width="110" align="right"><template slot-scope="scope">¥ {{ money(scope.row.settlementAmount) }}</template></el-table-column>
          <el-table-column label="成本" min-width="110" align="right"><template slot-scope="scope">¥ {{ money(scope.row.costAmount) }}</template></el-table-column>
          <el-table-column label="利润" min-width="110" align="right"><template slot-scope="scope"><span :class="amountClass(scope.row.profit)">{{ signedMoney(scope.row.profit) }}</span></template></el-table-column>
          <el-table-column label="回报率" width="90" align="right"><template slot-scope="scope">{{ percent(scope.row.profitRate) }}</template></el-table-column>
          <el-table-column label="亏损单" width="80" align="right"><template slot-scope="scope">{{ integer(scope.row.lossOrderCount) }}</template></el-table-column>
        </el-table>
      </section>

      <section class="panel">
        <div class="panel-title">
          <div><h2>币种汇总</h2><p>原币{{ filters.platform === 'TIKTOK' ? '订单金额' : '结算金额' }}与人民币利润</p></div>
        </div>
        <el-table :data="currencySummaries" size="small" height="360" empty-text="暂无币种数据">
          <el-table-column prop="currency" label="币种" width="75" />
          <el-table-column label="订单" width="75" align="right"><template slot-scope="scope">{{ integer(scope.row.orderCount) }}</template></el-table-column>
          <el-table-column :label="filters.platform === 'TIKTOK' ? '原币订单金额' : '原币结算'" min-width="120" align="right"><template slot-scope="scope">{{ money(scope.row.originalAmount) }}</template></el-table-column>
          <el-table-column label="人民币收入" min-width="125" align="right"><template slot-scope="scope">¥ {{ money(scope.row.settlementAmount) }}</template></el-table-column>
          <el-table-column label="利润" min-width="110" align="right"><template slot-scope="scope"><span :class="amountClass(scope.row.profit)">{{ signedMoney(scope.row.profit) }}</span></template></el-table-column>
        </el-table>
      </section>
    </div>

    <section class="panel sku-panel">
      <div class="panel-title">
        <div><h2>高利润 SKU 组合</h2><p>按结算记录中的 SKU 文本汇总前 10 名</p></div>
      </div>
      <el-table :data="topSkus" size="small" max-height="360" empty-text="暂无 SKU 数据">
        <el-table-column type="index" label="#" width="52" />
        <el-table-column prop="skus" label="SKU" min-width="300" show-overflow-tooltip />
        <el-table-column label="订单" width="90" align="right"><template slot-scope="scope">{{ integer(scope.row.orderCount) }}</template></el-table-column>
        <el-table-column :label="incomeLabel" width="145" align="right"><template slot-scope="scope">¥ {{ money(scope.row.settlementAmount) }}</template></el-table-column>
        <el-table-column label="利润" width="145" align="right"><template slot-scope="scope"><span :class="amountClass(scope.row.profit)">¥ {{ signedMoney(scope.row.profit) }}</span></template></el-table-column>
      </el-table>
    </section>

    <section class="panel detail-panel">
      <div class="panel-title detail-title">
        <div><h2>利润明细</h2><p>共 {{ integer(page.total) }} 条结算记录</p></div>
        <span class="formula">{{ filters.platform === 'TIKTOK' ? '利润 = 人民币官方净结算额 + 关联调整 − 成本' : '利润 = 人民币结算收入 − 成本' }}</span>
      </div>
      <el-table :data="page.records" size="small" stripe v-loading="detailLoading" empty-text="暂无利润明细">
        <el-table-column v-if="filters.platform === 'TIKTOK'" type="expand" width="42">
          <template slot-scope="scope">
            <div class="finance-detail">
              <div class="finance-detail__summary">
                <span>财务状态：{{ financeStatusLabel(scope.row.financeStatus) }}</span>
                <span v-if="scope.row.financeError">错误：{{ scope.row.financeError }}</span>
              </div>
              <pre v-if="scope.row.tiktokFinanceDetail">{{ formatFinanceDetail(scope.row.tiktokFinanceDetail) }}</pre>
              <span v-else class="muted">该订单暂未返回官方结算明细。</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column :label="filters.platform === 'TIKTOK' ? '付款时间' : '结算时间'" width="155"><template slot-scope="scope">{{ formatTime(scope.row.releaseTime) }}</template></el-table-column>
        <el-table-column prop="orderSn" label="订单号" width="175" show-overflow-tooltip />
      <el-table-column prop="shopName" label="店铺" min-width="145" show-overflow-tooltip />
        <el-table-column label="仓库" width="100"><template slot-scope="scope"><el-tag size="mini" :type="warehouseTagType(scope.row.warehouseType)" effect="plain">{{ warehouseLabel(scope.row.warehouseType) }}</el-tag></template></el-table-column>
        <el-table-column prop="skus" label="SKU" min-width="220" show-overflow-tooltip />
        <el-table-column v-if="filters.platform === 'TIKTOK'" label="财务数据" width="115" align="center">
          <template slot-scope="scope"><el-tag size="mini" :type="financeStatusType(scope.row.financeStatus)">{{ financeStatusLabel(scope.row.financeStatus) }}</el-tag></template>
        </el-table-column>
        <el-table-column :label="filters.platform === 'TIKTOK' ? '原币结算/订单金额' : '原币结算'" width="145" align="right"><template slot-scope="scope">{{ money(scope.row.amount) }} {{ scope.row.currency }}</template></el-table-column>
        <el-table-column :label="filters.platform === 'TIKTOK' ? '人民币结算/估算' : '人民币收入'" width="145" align="right"><template slot-scope="scope">¥ {{ money(scope.row.curAmount) }}</template></el-table-column>
        <el-table-column v-if="filters.platform === 'TIKTOK'" label="退款金额" width="115" align="right"><template slot-scope="scope">{{ money(scope.row.financeRefundAmount) }} {{ scope.row.currency }}</template></el-table-column>
        <el-table-column v-if="filters.platform === 'TIKTOK'" label="平台费税" width="120" align="right"><template slot-scope="scope">{{ money(abs(scope.row.financeFeeAndTaxAmount)) }} {{ scope.row.currency }}</template></el-table-column>
        <el-table-column v-if="filters.platform === 'TIKTOK'" label="平台运费" width="120" align="right"><template slot-scope="scope">{{ money(abs(scope.row.financeShippingCostAmount)) }} {{ scope.row.currency }}</template></el-table-column>
        <el-table-column v-if="filters.platform === 'TIKTOK'" label="关联结算调整" width="130" align="right"><template slot-scope="scope">{{ money(scope.row.financeAdjustmentAmount) }} {{ scope.row.currency }}</template></el-table-column>
        <el-table-column label="成本" width="105" align="right"><template slot-scope="scope">¥ {{ money(scope.row.costAmount) }}</template></el-table-column>
        <el-table-column label="利润" width="110" align="right"><template slot-scope="scope"><span :class="amountClass(scope.row.profit)">{{ signedMoney(scope.row.profit) }}</span></template></el-table-column>
        <el-table-column label="回报率" width="90" align="right"><template slot-scope="scope">{{ percent(scope.row.profitRate) }}</template></el-table-column>
      </el-table>
      <el-pagination
        class="pagination"
        background
        layout="total, sizes, prev, pager, next, jumper"
        :current-page="page.current"
        :page-size="page.size"
        :page-sizes="[20, 50, 100]"
        :total="page.total"
        @current-change="changePage"
        @size-change="changePageSize"
      />
    </section>
  </div>
</template>

<script>
import dayjs from 'dayjs'
import echarts from 'echarts'
import { getProfitDashboard, getProfitPage, syncTiktokProfitFinance } from '@/api/profit'
import { syncShopList } from '@/api/order'

function emptyOverview() {
  return {
    totalOrderCount: 0,
    totalSettlementAmount: 0,
    totalCostAmount: 0,
    totalProfit: 0,
    profitRate: 0,
    averageOrderProfit: 0,
    profitableOrderCount: 0,
    lossOrderCount: 0,
    totalRefundAmount: 0,
    totalFeeAndTaxAmount: 0,
    totalShippingCostAmount: 0,
    totalAdjustmentAmount: 0
  }
}

export default {
  name: 'ProfitDashboard',
  data() {
    return {
      loading: false,
      detailLoading: false,
      financeSyncing: false,
      financeSyncMessage: '',
      filters: this.defaultFilters(),
      shopList: [],
      tiktokCalculationNote: '已同步订单采用 TikTok 官方结算金额；尚未出账或未同步订单暂按付款金额估算。',
      currencyOptions: ['SGD', 'MYR', 'THB', 'PHP', 'IDR', 'VND', 'USD', 'BRL', 'MXN', 'CNY'],
      overview: emptyOverview(),
      dailyTrend: [],
      shopSummaries: [],
      currencySummaries: [],
      topSkus: [],
      warehouseSummaries: [],
      page: { records: [], total: 0, current: 1, size: 20 },
      charts: [],
      pickerOptions: { disabledDate: time => time.getTime() > Date.now() }
    }
  },
  computed: {
    availableShopList() {
      if (this.filters.platform !== 'TIKTOK') return this.shopList
      return this.shopSummaries.map(item => ({ shopId: item.shopId, shopName: item.shopName || item.shopId }))
    },
    incomeLabel() {
      return this.filters.platform === 'TIKTOK' ? 'TikTok 结算收入（含未出账估算）' : '结算收入'
    },
    calculationNote() {
      return this.filters.platform === 'TIKTOK'
        ? (this.tiktokCalculationNote || 'TikTok 订单金额估算口径')
        : '基于 Shopee 已结算订单计算，金额统一折算为人民币。'
    },
    lossRate() {
      const total = Number(this.overview.totalOrderCount || 0)
      return total ? `${((Number(this.overview.lossOrderCount || 0) / total) * 100).toFixed(1)}%` : '0.0%'
    }
  },
  created() {
    this.loadShops()
    this.loadAll()
  },
  mounted() {
    window.addEventListener('resize', this.resizeCharts)
  },
  beforeDestroy() {
    window.removeEventListener('resize', this.resizeCharts)
    this.charts.forEach(chart => chart.dispose())
  },
  methods: {
    defaultFilters() {
      return {
        dateRange: [
          dayjs().subtract(29, 'day').startOf('day').format('YYYY-MM-DD HH:mm:ss'),
          dayjs().endOf('day').format('YYYY-MM-DD HH:mm:ss')
        ],
        shopId: '',
        currency: '',
        orderSn: '',
        skus: '',
        warehouseType: '',
        platform: 'SHOPEE'
      }
    },
    async loadShops() {
      try {
        const response = await syncShopList()
        this.shopList = response && response.data ? response.data : []
      } catch (error) {
        this.shopList = []
      }
    },
    payload() {
      const result = {
        releaseTimeFrom: this.filters.dateRange[0],
        releaseTimeTo: this.filters.dateRange[1]
      }
      ;['platform', 'shopId', 'currency', 'orderSn', 'skus', 'warehouseType'].forEach(key => {
        if (this.filters[key]) result[key] = this.filters[key]
      })
      return result
    },
    async loadAll() {
      if (!this.filters.dateRange || this.filters.dateRange.length !== 2) {
        this.$message.warning('请选择结算时间')
        return
      }
      this.loading = true
      this.financeSyncMessage = ''
      this.page.current = 1
      try {
        await Promise.all([this.loadDashboard(), this.loadDetails()])
      } finally {
        this.loading = false
      }
    },
    async loadDashboard() {
      try {
        const response = await getProfitDashboard(this.payload())
        const data = response && response.data ? response.data : {}
        this.overview = data.overview || emptyOverview()
        this.dailyTrend = data.dailyTrend || []
        this.shopSummaries = data.shopSummaries || []
        this.currencySummaries = data.currencySummaries || []
        this.topSkus = data.topSkus || []
        this.warehouseSummaries = data.warehouseSummaries || []
        if (data.calculationNote) this.tiktokCalculationNote = data.calculationNote
      } catch (error) {
        this.overview = emptyOverview()
        this.dailyTrend = []
        this.shopSummaries = []
        this.currencySummaries = []
        this.topSkus = []
        this.warehouseSummaries = []
      } finally {
        this.$nextTick(this.renderCharts)
      }
    },
    async loadDetails() {
      this.detailLoading = true
      try {
        const response = await getProfitPage({
          ...this.payload(),
          currentPage: this.page.current,
          pageSize: this.page.size
        })
        this.page = response && response.data
          ? { ...this.page, ...response.data }
          : { records: [], total: 0, current: 1, size: this.page.size }
      } catch (error) {
        this.page.records = []
        this.page.total = 0
      } finally {
        this.detailLoading = false
      }
    },
    async syncTiktokFinance() {
      if (!this.filters.dateRange || this.filters.dateRange.length !== 2) {
        this.$message.warning('请选择统计时间范围')
        return
      }
      this.financeSyncing = true
      this.financeSyncMessage = '正在请求 TikTok 官方结算接口，每批最多同步 10 单…'
      try {
        const response = await syncTiktokProfitFinance(this.payload())
        const result = response && response.data ? response.data : {}
        this.financeSyncMessage = `${result.message || '同步完成'}（本批已请求 ${result.attempted || 0} 单，已出账 ${result.available || 0} 单，未出账 ${result.noSettlement || 0} 单，失败 ${result.failed || 0} 单，待处理 ${result.remaining || 0} 单）`
        if (Number(result.failed || 0) > 0) this.$message.warning(this.financeSyncMessage)
        else this.$message.success(this.financeSyncMessage)
        await Promise.all([this.loadDashboard(), this.loadDetails()])
      } catch (error) {
        this.financeSyncMessage = ''
        this.$message.error((error && error.message) || 'TikTok 财务同步失败')
      } finally {
        this.financeSyncing = false
      }
    },
    financeStatusLabel(status) {
      const labels = { AVAILABLE: '官方结算', PENDING: '等待出账', ERROR: '接口失败', NOT_SYNCED: '待同步' }
      return labels[status] || '待同步'
    },
    financeStatusType(status) {
      return status === 'AVAILABLE' ? 'success' : status === 'ERROR' ? 'danger' : 'info'
    },
    formatFinanceDetail(detail) {
      return JSON.stringify(detail, null, 2)
    },
    search() {
      this.loadAll()
    },
    resetFilters() {
      this.filters = this.defaultFilters()
      this.loadAll()
    },
    changePage(value) {
      this.page.current = value
      this.loadDetails()
    },
    changePageSize(value) {
      this.page.size = value
      this.page.current = 1
      this.loadDetails()
    },
    getShopName(shopId) {
      const shop = this.shopList.find(item => String(item.shopId) === String(shopId))
      return shop ? shop.shopName : (shopId || '未知店铺')
    },
    warehouseLabel(type) {
      return ({ DOMESTIC: '国内仓', OVERSEAS: '海外仓', MIXED: '混合仓', UNKNOWN: '未识别' })[type] || '未识别'
    },
    warehouseTagType(type) {
      return ({ DOMESTIC: 'success', OVERSEAS: 'warning', MIXED: 'danger', UNKNOWN: 'info' })[type] || 'info'
    },
    integer(value) {
      return Number(value || 0).toLocaleString('zh-CN')
    },
    money(value) {
      return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    },
    abs(value) {
      return Math.abs(Number(value || 0))
    },
    signedMoney(value) {
      return this.money(value)
    },
    formatTime(value) {
      return value ? dayjs(value).format('YYYY-MM-DD HH:mm:ss') : '--'
    },
    percent(value) {
      return `${(Number(value || 0) * 100).toFixed(1)}%`
    },
    amountClass(value) {
      return Number(value || 0) < 0 ? 'amount-negative' : 'amount-positive'
    },
    profitClass(value) {
      return Number(value || 0) < 0 ? 'metric-card--negative' : 'metric-card--profit'
    },
    initChart(refName) {
      const element = this.$refs[refName]
      if (!element) return null
      const existing = echarts.getInstanceByDom(element)
      const chart = existing || echarts.init(element)
      if (!existing) this.charts.push(chart)
      chart.clear()
      return chart
    },
    renderCharts() {
      this.renderTrendChart()
      this.renderShopChart()
      this.renderStructureChart()
    },
    renderTrendChart() {
      const chart = this.initChart('trendChart')
      if (!chart) return
      const dates = this.dailyTrend.map(row => row.settleDate)
      chart.setOption({
        color: ['#2563eb', '#f59e0b', '#16a34a'],
        title: dates.length ? undefined : this.emptyChartTitle(),
        tooltip: { trigger: 'axis', formatter: params => `${params[0].axisValue}<br/>${params.map(item => `${item.marker}${item.seriesName}：¥ ${this.money(item.value)}`).join('<br/>')}` },
        legend: { top: 4, right: 12 },
        grid: { left: 20, right: 25, top: 46, bottom: 12, containLabel: true },
        xAxis: { type: 'category', boundaryGap: false, data: dates, axisLabel: { hideOverlap: true } },
        yAxis: { type: 'value', splitLine: { lineStyle: { color: '#edf0f5' } } },
        series: [
          { name: this.incomeLabel, type: 'line', smooth: true, symbolSize: 5, data: this.dailyTrend.map(row => Number(row.settlementAmount || 0)), areaStyle: { opacity: 0.06 } },
          { name: '成本', type: 'line', smooth: true, symbolSize: 5, data: this.dailyTrend.map(row => Number(row.costAmount || 0)) },
          { name: '利润', type: 'line', smooth: true, symbolSize: 6, data: this.dailyTrend.map(row => Number(row.profit || 0)), areaStyle: { opacity: 0.1 } }
        ]
      })
    },
    renderShopChart() {
      const chart = this.initChart('shopChart')
      if (!chart) return
      const rows = this.shopSummaries.slice(0, 10).reverse()
      chart.setOption({
        color: ['#0f766e'],
        title: rows.length ? undefined : this.emptyChartTitle(),
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: params => `${params[0].name}<br/>利润：¥ ${this.signedMoney(params[0].value)}` },
        grid: { left: 15, right: 25, top: 12, bottom: 12, containLabel: true },
        xAxis: { type: 'value', splitLine: { lineStyle: { color: '#edf0f5' } } },
        yAxis: { type: 'category', data: rows.map(row => row.shopName || this.getShopName(row.shopId)), axisLabel: { width: 115, overflow: 'truncate' } },
        series: [{ type: 'bar', barMaxWidth: 22, data: rows.map(row => ({ value: Number(row.profit || 0), itemStyle: { color: Number(row.profit || 0) < 0 ? '#dc2626' : '#0f766e' } })) }]
      })
    },
    renderStructureChart() {
      const chart = this.initChart('structureChart')
      if (!chart) return
      const profitable = Number(this.overview.profitableOrderCount || 0)
      const loss = Number(this.overview.lossOrderCount || 0)
      chart.setOption({
        color: ['#16a34a', '#dc2626'],
        title: profitable + loss ? { text: this.integer(profitable + loss), subtext: '结算订单', left: 'center', top: '37%', textStyle: { fontSize: 25, color: '#172033' }, subtextStyle: { color: '#8a94a6' } } : this.emptyChartTitle(),
        tooltip: { trigger: 'item', formatter: '{b}：{c} 单（{d}%）' },
        legend: { bottom: 8 },
        series: [{ type: 'pie', radius: ['52%', '72%'], center: ['50%', '48%'], label: { show: false }, data: [{ name: '盈利及持平', value: profitable }, { name: '亏损', value: loss }] }]
      })
    },
    emptyChartTitle() {
      return { text: '暂无数据', left: 'center', top: '44%', textStyle: { color: '#9aa3b2', fontSize: 14, fontWeight: 'normal' } }
    },
    resizeCharts() {
      this.charts.forEach(chart => chart.resize())
    }
  }
}
</script>

<style lang="less" scoped>
.profit-page {
  min-height: 100%;
  padding: 22px;
  color: #172033;
  background: #f4f6f9;
  box-sizing: border-box;
}
.page-header, .panel-title, .detail-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.page-header { margin-bottom: 18px; }
.page-header h1 { margin: 0 0 5px; font-size: 25px; }
.page-header p, .panel-title p { margin: 0; color: #8a94a6; font-size: 13px; }
.filter-panel, .panel {
  background: #fff;
  border: 1px solid #e8ebf0;
  border-radius: 12px;
  box-shadow: 0 4px 16px rgba(25, 36, 54, 0.04);
}
.filter-panel { padding: 16px 18px 2px; margin-bottom: 16px; }
.filter-panel /deep/ .el-form-item { margin-right: 14px; }
.filter-panel /deep/ .el-form-item__label { padding: 0; line-height: 24px; color: #667085; }
.filter-actions { padding-top: 24px; }
.finance-sync-message { margin: -4px 0 12px; color: #52606d; font-size: 13px; }
.finance-detail { padding: 10px 18px; }
.finance-detail__summary { display: flex; flex-wrap: wrap; gap: 18px; margin-bottom: 8px; font-size: 13px; color: #52606d; }
.finance-detail pre { max-height: 360px; overflow: auto; padding: 12px; border-radius: 6px; background: #f6f8fa; color: #344054; white-space: pre-wrap; word-break: break-word; }
.muted { color: #98a2b3; }
.metric-grid { display: grid; grid-template-columns: repeat(6, minmax(150px, 1fr)); gap: 14px; margin-bottom: 16px; }
.metric-card { position: relative; overflow: hidden; min-height: 112px; padding: 18px; border-radius: 12px; color: #fff; background: linear-gradient(135deg, #475569, #334155); box-sizing: border-box; box-shadow: 0 7px 20px rgba(35, 47, 62, .12); }
.metric-card::after { content: ''; position: absolute; width: 85px; height: 85px; right: -26px; top: -27px; border-radius: 50%; background: rgba(255,255,255,.1); }
.metric-card span, .metric-card small { display: block; opacity: .82; }
.metric-card strong { display: block; margin: 9px 0 7px; font-size: 23px; white-space: nowrap; }
.metric-card--income { background: linear-gradient(135deg, #2563eb, #1d4ed8); }
.metric-card--cost { background: linear-gradient(135deg, #d97706, #b45309); }
.metric-card--profit { background: linear-gradient(135deg, #16a34a, #15803d); }
.metric-card--negative, .metric-card--loss { background: linear-gradient(135deg, #dc2626, #b91c1c); }
.metric-card--rate { background: linear-gradient(135deg, #7c3aed, #6d28d9); }
.metric-card--average { background: linear-gradient(135deg, #0891b2, #0e7490); }
.metric-card--refund { background: linear-gradient(135deg, #be123c, #9f1239); }
.chart-grid { display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 16px; margin-bottom: 16px; }
.panel { padding: 18px; box-sizing: border-box; }
.panel-title { margin-bottom: 12px; }
.panel-title h2 { margin: 0 0 4px; font-size: 17px; }
.chart { height: 310px; }
.table-grid { display: grid; grid-template-columns: 1.35fr 1fr; gap: 16px; margin-bottom: 16px; }
.warehouse-panel, .sku-panel, .detail-panel { margin-bottom: 16px; }
.formula { color: #8a94a6; font-size: 12px; }
.amount-positive { color: #15803d; font-weight: 600; }
.amount-negative { color: #dc2626; font-weight: 600; }
.pagination { margin-top: 18px; text-align: right; }
@media (max-width: 1450px) {
  .metric-grid { grid-template-columns: repeat(3, 1fr); }
  .chart-grid { grid-template-columns: 1fr 1fr; }
  .chart-panel--wide { grid-column: 1 / -1; }
}
@media (max-width: 900px) {
  .metric-grid, .chart-grid, .table-grid { grid-template-columns: 1fr; }
  .chart-panel--wide { grid-column: auto; }
}
</style>
