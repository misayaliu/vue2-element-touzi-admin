<template>
  <div class="attribution-page">
    <div class="page-heading">
      <div><h2>商品归因分析</h2><p>发现曾经热卖后下滑、普通商品突然增长，并区分流量变化与转化变化。</p></div>
      <el-button icon="el-icon-data-analysis" @click="openMetricDialog()">补录浏览量</el-button>
    </div>

    <el-alert title="销量来自系统订单；只有存在同期浏览量时才给出流量/转化归因。缺少流量数据时只报告销量事实，不自动猜测原因。" type="info" :closable="false" show-icon />

    <div class="filter-bar">
      <el-select v-model="filters.days" @change="loadData"><el-option label="近7天 对比 前7天" :value="7" /><el-option label="近14天 对比 前14天" :value="14" /><el-option label="近30天 对比 前30天" :value="30" /></el-select>
      <el-select v-model="filters.shopId" clearable filterable placeholder="全部店铺" @change="loadData"><el-option v-for="shop in shopList" :key="shop.shopId" :label="shop.shopName" :value="shop.shopId" /></el-select>
      <el-select v-model="filters.platform" clearable placeholder="全部平台" @change="loadData"><el-option label="Shopee" value="SHOPEE" /><el-option label="TikTok" value="TIKTOK" /></el-select>
      <el-input v-model.trim="filters.keyword" clearable prefix-icon="el-icon-search" placeholder="商品、SKU 或 Item ID" @keyup.enter.native="loadData" @clear="loadData" />
      <el-button type="primary" icon="el-icon-search" :loading="loading" @click="loadData">分析</el-button>
      <el-button icon="el-icon-refresh" @click="resetFilters">重置</el-button>
    </div>

    <div class="summary-grid">
      <div class="summary-card decline"><span>明显下滑</span><strong>{{ summary.declineCount || 0 }}</strong><small>曾经表现较好，近期下降</small></div>
      <div class="summary-card surge"><span>突然增长</span><strong>{{ summary.surgeCount || 0 }}</strong><small>此前普通，近期明显上升</small></div>
      <div class="summary-card"><span>异动商品</span><strong>{{ summary.anomalyCount || 0 }}</strong><small>{{ periodText }}</small></div>
      <div class="summary-card"><span>可做流量归因</span><strong>{{ summary.trafficCoveredCount || 0 }}</strong><small>已有同期浏览量的异动商品</small></div>
    </div>

    <div class="content-grid">
      <section class="panel table-panel">
        <div class="panel-heading"><div><h3>需要关注的商品</h3><p>点击商品查看每日趋势</p></div><el-radio-group v-model="changeFilter" size="mini"><el-radio-button label="ALL">全部</el-radio-button><el-radio-button label="DECLINE">下滑</el-radio-button><el-radio-button label="SURGE">增长</el-radio-button></el-radio-group></div>
        <el-table v-loading="loading" :data="filteredItems" height="520" highlight-current-row empty-text="当前条件下没有明显异动" @row-click="selectItem">
          <el-table-column label="商品" min-width="245"><template slot-scope="scope"><div class="product-cell"><el-image :src="scope.row.imageUrl" class="product-image" fit="cover"><div slot="error" class="image-fallback"><i class="el-icon-picture-outline" /></div></el-image><div><strong>{{ scope.row.productName || `Item ${scope.row.itemId}` }}</strong><small>{{ scope.row.platform }} · {{ shopName(scope.row.accountKey) }} · {{ scope.row.itemId }}</small></div></div></template></el-table-column>
          <el-table-column label="变化" width="94"><template slot-scope="scope"><el-tag size="mini" :type="scope.row.changeType === 'DECLINE' ? 'danger' : 'success'">{{ scope.row.changeType === 'DECLINE' ? '明显下滑' : '突然增长' }}</el-tag></template></el-table-column>
          <el-table-column label="销量" width="130" align="right"><template slot-scope="scope"><strong>{{ scope.row.previousSales }} → {{ scope.row.currentSales }}</strong><small :class="changeClass(scope.row.salesChangePercent)">{{ changeText(scope.row.salesChangePercent, scope.row.previousSales, scope.row.currentSales) }}</small></template></el-table-column>
          <el-table-column label="浏览量" width="130" align="right"><template slot-scope="scope"><template v-if="scope.row.hasTrafficData"><strong>{{ valueText(scope.row.previousViews) }} → {{ valueText(scope.row.currentViews) }}</strong><small :class="changeClass(scope.row.viewsChangePercent)">{{ percentText(scope.row.viewsChangePercent) }}</small></template><span v-else class="muted">未接入</span></template></el-table-column>
          <el-table-column label="归因判断" min-width="270"><template slot-scope="scope"><div>{{ scope.row.attribution }}</div><el-tag size="mini" class="confidence" :type="confidenceType(scope.row.confidence)">{{ confidenceText(scope.row.confidence) }}</el-tag></template></el-table-column>
        </el-table>
      </section>

      <section class="panel trend-panel">
        <div class="panel-heading"><div><h3>{{ selectedItem ? (selectedItem.productName || selectedItem.itemId) : '每日趋势' }}</h3><p>{{ selectedItem ? selectedItem.attribution : '从左侧选择一个商品' }}</p></div><a v-if="selectedItem && selectedItem.itemUrl" :href="selectedItem.itemUrl" target="_blank" rel="noopener noreferrer">打开商品</a></div>
        <div ref="trendChart" class="trend-chart" />
        <div v-if="!selectedItem" class="empty-chart"><i class="el-icon-data-line" /><span>选择异动商品后查看销量与浏览量走势</span></div>
        <div v-if="selectedItem" class="diagnosis-grid">
          <div><span>上期转化</span><strong>{{ conversionText(selectedItem.previousConversion) }}</strong></div>
          <div><span>本期转化</span><strong>{{ conversionText(selectedItem.currentConversion) }}</strong></div>
          <div><span>归因置信度</span><strong>{{ confidenceText(selectedItem.confidence) }}</strong></div>
        </div>
      </section>
    </div>

    <el-dialog title="补录商品每日流量" :visible.sync="metricDialogVisible" width="560px" :close-on-click-modal="false">
      <el-alert title="用于导入 Seller Center 或其他数据源的每日浏览量；同一商品同一天再次保存会覆盖原值。" type="warning" :closable="false" show-icon />
      <el-form ref="metricForm" :model="metricForm" :rules="metricRules" label-width="95px">
        <div class="form-grid"><el-form-item label="平台" prop="platform"><el-select v-model="metricForm.platform" class="full"><el-option label="Shopee" value="SHOPEE" /><el-option label="TikTok" value="TIKTOK" /></el-select></el-form-item><el-form-item label="日期" prop="metricDate"><el-date-picker v-model="metricForm.metricDate" type="date" value-format="yyyy-MM-dd" class="full" /></el-form-item></div>
        <el-form-item label="店铺" prop="accountKey"><el-select v-model="metricForm.accountKey" filterable allow-create default-first-option class="full" placeholder="选择店铺或输入店铺ID"><el-option v-for="shop in shopList" :key="shop.shopId" :label="`${shop.shopName} · ${shop.shopId}`" :value="String(shop.shopId)" /></el-select></el-form-item>
        <el-form-item label="Item ID" prop="itemId"><el-input v-model.trim="metricForm.itemId" placeholder="平台商品 SPU / Item ID" /></el-form-item>
        <div class="form-grid"><el-form-item label="浏览量"><el-input-number v-model="metricForm.views" :min="0" :controls="false" class="full" /></el-form-item><el-form-item label="访客数"><el-input-number v-model="metricForm.visitors" :min="0" :controls="false" class="full" /></el-form-item></div>
      </el-form>
      <div slot="footer"><el-button @click="metricDialogVisible=false">取消</el-button><el-button type="primary" :loading="metricSaving" @click="saveMetric">保存并重新分析</el-button></div>
    </el-dialog>
  </div>
</template>

<script>
import echarts from 'echarts'
import dayjs from 'dayjs'
import { getProductAttribution, saveProductPerformanceMetric } from '@/api/productAttribution'
import { syncShopList } from '@/api/order'

export default {
  name: 'ProductAttribution',
  data() {
    return {
      loading: false, metricSaving: false, metricDialogVisible: false, shopList: [], items: [], summary: {}, selectedItem: null, chart: null, changeFilter: 'ALL',
      filters: { days: 7, shopId: '', platform: '', keyword: '' },
      metricForm: { platform: 'SHOPEE', accountKey: '', itemId: '', metricDate: dayjs().format('YYYY-MM-DD'), views: null, visitors: null, clicks: null, source: 'MANUAL' },
      metricRules: { platform: [{ required: true, message: '请选择平台', trigger: 'change' }], accountKey: [{ required: true, message: '请选择店铺', trigger: 'change' }], itemId: [{ required: true, message: '请输入 Item ID', trigger: 'blur' }], metricDate: [{ required: true, message: '请选择日期', trigger: 'change' }] }
    }
  },
  computed: {
    filteredItems() { return this.changeFilter === 'ALL' ? this.items : this.items.filter(item => item.changeType === this.changeFilter) },
    periodText() { return this.summary.currentStart ? `${this.summary.currentStart} 至 ${this.summary.currentEnd}` : `近${this.filters.days}天` }
  },
  created() { this.loadShops(); this.loadData() },
  mounted() { window.addEventListener('resize', this.resizeChart) },
  beforeDestroy() { window.removeEventListener('resize', this.resizeChart); if (this.chart) this.chart.dispose() },
  methods: {
    async loadShops() { try { const res = await syncShopList(); this.shopList = (res && res.data) || [] } catch (error) { this.shopList = [] } },
    async loadData() {
      this.loading = true
      try {
        const payload = { days: this.filters.days }
        if (this.filters.shopId) payload.shopId = this.filters.shopId
        if (this.filters.platform) payload.platform = this.filters.platform
        if (this.filters.keyword) payload.keyword = this.filters.keyword
        const res = await getProductAttribution(payload); const data = (res && res.data) || {}
        this.summary = data.summary || {}; this.items = data.items || []
        const selectedKey = this.selectedItem && `${this.selectedItem.platform}|${this.selectedItem.accountKey}|${this.selectedItem.itemId}`
        this.selectedItem = this.items.find(item => `${item.platform}|${item.accountKey}|${item.itemId}` === selectedKey) || this.items[0] || null
        this.$nextTick(this.renderChart)
      } finally { this.loading = false }
    },
    resetFilters() { this.filters = { days: 7, shopId: '', platform: '', keyword: '' }; this.changeFilter = 'ALL'; this.loadData() },
    selectItem(row) { this.selectedItem = row; this.$nextTick(this.renderChart) },
    renderChart() {
      if (!this.$refs.trendChart) return
      this.chart = echarts.getInstanceByDom(this.$refs.trendChart) || echarts.init(this.$refs.trendChart)
      if (!this.selectedItem) { this.chart.clear(); return }
      const points = this.selectedItem.trend || []; const hasViews = points.some(item => item.views !== null && item.views !== undefined)
      this.chart.setOption({ color: ['#ff7043', '#3b82f6'], tooltip: { trigger: 'axis' }, legend: { data: hasViews ? ['销量', '浏览量'] : ['销量'], bottom: 0 }, grid: { left: 48, right: hasViews ? 54 : 20, top: 30, bottom: 48 }, xAxis: { type: 'category', data: points.map(item => item.date.slice(5)), axisLabel: { color: '#8793a1' } }, yAxis: [{ type: 'value', name: '销量', minInterval: 1, splitLine: { lineStyle: { color: '#edf0f4' } } }, { type: 'value', name: '浏览量', show: hasViews, splitLine: { show: false } }], series: [{ name: '销量', type: 'bar', barMaxWidth: 18, data: points.map(item => item.sales || 0), itemStyle: { borderRadius: [3, 3, 0, 0] } }].concat(hasViews ? [{ name: '浏览量', type: 'line', yAxisIndex: 1, smooth: true, connectNulls: false, data: points.map(item => item.views), symbolSize: 6 }] : []) }, true)
    },
    resizeChart() { if (this.chart) this.chart.resize() },
    openMetricDialog(row) { const item = row || this.selectedItem; this.metricForm = { platform: item ? item.platform : 'SHOPEE', accountKey: item ? String(item.accountKey) : '', itemId: item ? String(item.itemId) : '', metricDate: dayjs().format('YYYY-MM-DD'), views: null, visitors: null, clicks: null, source: 'MANUAL' }; this.metricDialogVisible = true; this.$nextTick(() => this.$refs.metricForm && this.$refs.metricForm.clearValidate()) },
    saveMetric() { this.$refs.metricForm.validate(async valid => { if (!valid) return; if (this.metricForm.views === null && this.metricForm.visitors === null) { this.$message.warning('浏览量或访客数至少填写一项'); return } this.metricSaving = true; try { await saveProductPerformanceMetric(this.metricForm); this.$message.success('流量数据已保存'); this.metricDialogVisible = false; await this.loadData() } finally { this.metricSaving = false } }) },
    shopName(id) { const shop = this.shopList.find(item => String(item.shopId) === String(id)); return shop ? shop.shopName : id },
    valueText(value) { return value === null || value === undefined ? '-' : Number(value).toLocaleString('zh-CN') },
    percentText(value) { return value === null || value === undefined ? '新增' : `${Number(value) >= 0 ? '+' : ''}${Number(value).toFixed(1)}%` },
    changeText(value, previous, current) { return Number(previous) === 0 && Number(current) > 0 ? '新增销量' : this.percentText(value) },
    changeClass(value) { return Number(value) < 0 ? 'negative' : 'positive' },
    conversionText(value) { return value === null || value === undefined ? '-' : `${Number(value).toFixed(2)}%` },
    confidenceText(value) { return value === 'HIGH' ? '高可信' : value === 'MEDIUM' ? '中可信' : '待补数据' },
    confidenceType(value) { return value === 'HIGH' ? 'success' : value === 'MEDIUM' ? 'warning' : 'info' }
  }
}
</script>

<style scoped>
.attribution-page{padding:22px;background:#f4f6f9;min-height:calc(100vh - 120px);color:#2a3948}.page-heading{display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:14px}.page-heading h2{margin:0 0 7px;font-size:22px}.page-heading p,.panel-heading p{margin:0;color:#8492a6;font-size:13px}.el-alert{margin-bottom:14px}.filter-bar{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px}.filter-bar>.el-select{width:190px}.filter-bar>.el-input{width:260px}.summary-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:13px;margin-bottom:14px}.summary-card,.panel{background:#fff;border:1px solid #e5e9ef;border-radius:8px;box-shadow:0 2px 8px rgba(35,53,72,.04)}.summary-card{padding:16px 18px}.summary-card span,.summary-card small{display:block;color:#8492a6}.summary-card strong{display:block;margin:6px 0 3px;font-size:27px}.summary-card.decline strong{color:#e45656}.summary-card.surge strong{color:#23a273}.content-grid{display:grid;grid-template-columns:minmax(680px,1.55fr) minmax(380px,1fr);gap:14px}.panel{padding:14px;min-width:0}.panel-heading{display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:10px}.panel-heading h3{margin:0 0 5px;font-size:16px}.product-cell{display:flex;align-items:center;gap:10px}.product-image{width:44px;height:44px;flex:none;border-radius:5px;background:#f2f4f7}.image-fallback{display:flex;align-items:center;justify-content:center;width:44px;height:44px;color:#a8b0ba}.product-cell strong,.product-cell small{display:block}.product-cell strong{max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.product-cell small{margin-top:5px;color:#9099a5}.el-table small{display:block;margin-top:4px}.negative{color:#e45656}.positive{color:#21a179}.muted{color:#a1a9b3}.confidence{margin-top:7px}.trend-panel{position:relative}.trend-chart{height:390px}.empty-chart{position:absolute;left:0;right:0;top:180px;display:flex;flex-direction:column;align-items:center;color:#a4adb8}.empty-chart i{font-size:42px;margin-bottom:10px}.diagnosis-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.diagnosis-grid div{padding:11px;background:#f7f9fb;border-radius:6px}.diagnosis-grid span,.diagnosis-grid strong{display:block}.diagnosis-grid span{color:#8a95a3;font-size:12px}.diagnosis-grid strong{margin-top:5px}.form-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.full{width:100%}@media(max-width:1250px){.content-grid{grid-template-columns:1fr}.summary-grid{grid-template-columns:repeat(2,1fr)}}@media(max-width:720px){.attribution-page{padding:14px}.summary-grid{grid-template-columns:1fr}.filter-bar>*{width:100%!important}.form-grid{grid-template-columns:1fr}}
</style>
