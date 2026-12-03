<template>
  <div class="market-sales-page">
    <div class="page-heading">
      <div>
        <h2>市场销量</h2>
        <p>按市场和月份查看新能源车型销量；统计口径、来源与可信度始终随数据保留。</p>
      </div>
      <div class="heading-actions"><el-button icon="el-icon-time" @click="showSyncInfo">本机每日更新</el-button><el-button type="primary" icon="el-icon-plus" @click="openDialog()">新增销量</el-button></div>
    </div>

    <el-alert title="页面优先看同市场、同月份、同口径内的份额；部分榜单显示的是“收录范围内份额”。不同口径不会混在一起。" type="warning" :closable="false" show-icon />

    <div class="filter-bar">
      <el-input v-model.trim="filters.keyword" clearable placeholder="搜索品牌、海外车型或中国车型" prefix-icon="el-icon-search" @keyup.enter.native="search" @clear="search" />
      <el-select v-model="filters.marketCode" filterable placeholder="市场" @change="marketFilterChanged">
        <el-option v-for="item in markets" :key="item.code" :label="`${item.code} · ${item.name}`" :value="item.code"><span class="option-flag fi" :class="countryFlagClass(item.code)" /><span>{{ item.code }} · {{ item.name }}</span></el-option>
      </el-select>
      <el-date-picker v-model="monthRange" type="monthrange" value-format="yyyy-MM" range-separator="至" start-placeholder="开始月份" end-placeholder="结束月份" @change="search" />
      <el-select v-model="filters.powertrain" clearable placeholder="动力类型" @change="search"><el-option v-for="item in powertrains" :key="item.value" :label="item.label" :value="item.value" /></el-select>
      <el-select v-model="filters.metricType" placeholder="销量口径" @change="search"><el-option v-for="item in metrics" :key="item.value" :label="item.label" :value="item.value" /></el-select>
      <el-button icon="el-icon-refresh" @click="loadAll">刷新</el-button>
    </div>

    <div class="summary-grid" v-loading="summaryLoading">
      <div class="summary-card"><span>{{ summary.latestMonth || '最新月份' }}销量</span><strong>{{ number(summary.latestVolume) }}</strong><small>辆 · {{ metricText(filters.metricType) }}</small></div>
      <div class="summary-card"><span>环比</span><strong :class="momClass">{{ percent(summary.monthOnMonth) }}</strong><small>与筛选范围内上一个月份相比</small></div>
      <div class="summary-card"><span>品牌</span><strong>{{ number(summary.brandCount) }}</strong><small>个品牌</small></div>
      <div class="summary-card"><span>车型</span><strong>{{ number(summary.modelCount) }}</strong><small>个海外车型</small></div>
    </div>

    <div class="chart-grid">
      <section class="panel"><div class="panel-title"><strong>月度趋势</strong><span>{{ metricText(filters.metricType) }}</span></div><div ref="trendChart" class="chart" /><div v-if="!summary.trend || !summary.trend.length" class="chart-empty">暂无趋势数据</div></section>
      <section class="panel"><div class="panel-title"><strong>车型销量排行</strong><span>当前筛选范围</span></div><div ref="rankingChart" class="chart" /><div v-if="!summary.ranking || !summary.ranking.length" class="chart-empty">暂无排行数据</div></section>
    </div>

    <section class="table-panel">
      <el-table v-loading="loading" :data="records" border stripe empty-text="暂无销量数据">
        <el-table-column label="市场" width="105"><template slot-scope="scope"><span class="country-tag" :class="countryClass(scope.row.marketCode)">{{ scope.row.marketCode }} <span class="flag-icon fi" :class="countryFlagClass(scope.row.marketCode)" /></span></template></el-table-column>
        <el-table-column prop="periodMonth" label="月份" width="100" sortable />
        <el-table-column label="海外车型" min-width="210"><template slot-scope="scope"><strong>{{ scope.row.brand }} {{ scope.row.overseasModel }}</strong><small>{{ powertrainText(scope.row.powertrain) }}</small></template></el-table-column>
        <el-table-column label="中国对应车型" min-width="180"><template slot-scope="scope"><strong>{{ [scope.row.chinaBrand, scope.row.chinaModel].filter(Boolean).join(' ') || '未关联' }}</strong><small v-if="!scope.row.vehicleVersionId" class="warning-text">需人工确认</small></template></el-table-column>
        <el-table-column label="份额" width="110" align="right" sortable><template slot-scope="scope"><strong class="share-number">{{ percent(scope.row.marketShare, false) }}</strong><small>{{ coverageShort(scope.row.coverageScope) }}</small></template></el-table-column>
        <el-table-column label="销量" width="110" align="right" sortable><template slot-scope="scope"><strong class="sales-number">{{ number(scope.row.salesVolume) }}</strong></template></el-table-column>
        <el-table-column label="口径" width="100"><template slot-scope="scope"><el-tag size="mini" type="info">{{ metricText(scope.row.metricType) }}</el-tag></template></el-table-column>
        <el-table-column label="来源 / 覆盖范围" min-width="210"><template slot-scope="scope"><a v-if="scope.row.sourceUrl" :href="scope.row.sourceUrl" target="_blank" rel="noopener noreferrer">{{ scope.row.sourceName }}</a><span v-else>{{ scope.row.sourceName }}</span><small><el-tag size="mini" :type="confidenceType(scope.row.confidenceLevel)">{{ confidenceText(scope.row.confidenceLevel) }}</el-tag><el-tag size="mini" type="info" class="scope-tag">{{ coverageText(scope.row.coverageScope) }}</el-tag></small></template></el-table-column>
        <el-table-column prop="notes" label="备注" min-width="170" show-overflow-tooltip />
        <el-table-column label="操作" width="105" fixed="right"><template slot-scope="scope"><el-button type="text" size="small" @click="openDialog(scope.row)">编辑</el-button><el-button v-if="scope.row.enabled" type="text" size="small" class="danger" @click="disableRow(scope.row)">停用</el-button></template></el-table-column>
      </el-table>
      <el-pagination class="pagination" background layout="total, sizes, prev, pager, next" :current-page="pagination.pageNum" :page-size="pagination.pageSize" :page-sizes="[20, 50, 100]" :total="pagination.total" @current-change="changePage" @size-change="changePageSize" />
    </section>

    <el-dialog :title="form.id ? '编辑销量记录' : '新增销量记录'" :visible.sync="dialogVisible" width="760px" :close-on-click-modal="false">
      <el-form ref="form" :model="form" :rules="rules" label-width="105px">
        <div class="form-grid">
          <el-form-item label="市场" prop="marketCode"><el-select v-model="form.marketCode" filterable class="full" @change="marketChanged"><el-option v-for="item in markets" :key="item.code" :label="`${item.code} · ${item.name}`" :value="item.code"><span class="option-flag fi" :class="countryFlagClass(item.code)" /><span>{{ item.code }} · {{ item.name }}</span></el-option></el-select></el-form-item>
          <el-form-item label="月份" prop="periodMonth"><el-date-picker v-model="form.periodMonth" type="month" value-format="yyyy-MM" class="full" /></el-form-item>
          <el-form-item label="品牌" prop="brand"><el-input v-model.trim="form.brand" placeholder="例如 BYD" /></el-form-item>
          <el-form-item label="海外车型" prop="overseasModel"><el-input v-model.trim="form.overseasModel" placeholder="例如 ATTO 3" /></el-form-item>
          <el-form-item label="动力类型" prop="powertrain"><el-select v-model="form.powertrain" class="full"><el-option v-for="item in powertrains" :key="item.value" :label="item.label" :value="item.value" /></el-select></el-form-item>
          <el-form-item label="销量" prop="salesVolume"><el-input-number v-model="form.salesVolume" :min="0" :precision="0" :controls="false" class="full" /></el-form-item>
          <el-form-item label="销量口径" prop="metricType"><el-select v-model="form.metricType" class="full"><el-option v-for="item in metrics" :key="item.value" :label="item.label" :value="item.value" /></el-select></el-form-item>
          <el-form-item label="可信度" prop="confidenceLevel"><el-select v-model="form.confidenceLevel" class="full"><el-option label="高（官方/监管）" value="HIGH" /><el-option label="中（行业/经销商）" value="MEDIUM" /><el-option label="低（估算/二手资料）" value="LOW" /></el-select></el-form-item>
          <el-form-item label="覆盖范围" prop="coverageScope"><el-select v-model="form.coverageScope" class="full"><el-option label="完整市场" value="COMPLETE_MARKET" /><el-option label="单一品牌内部" value="BRAND_ONLY" /><el-option label="部分榜单/已收录" value="PARTIAL_RANKING" /></el-select></el-form-item>
        </div>
        <el-form-item label="中国车型"><el-select v-model="form.vehicleVersionId" clearable filterable class="full" placeholder="可选；从车辆版本管理关联" @change="mappingChanged"><el-option v-for="item in vehicleOptions" :key="item.id" :label="vehicleLabel(item)" :value="item.id" /></el-select><div class="form-help">只显示当前市场已启用的车型对应关系；保存后会记录中国车型快照。</div></el-form-item>
        <div class="form-grid">
          <el-form-item label="来源名称" prop="sourceName"><el-input v-model.trim="form.sourceName" placeholder="例如 JPJ / DLT / CPCA" /></el-form-item>
          <el-form-item label="来源链接"><el-input v-model.trim="form.sourceUrl" placeholder="原始数据或报告链接" /></el-form-item>
        </div>
        <el-form-item label="备注"><el-input v-model="form.notes" type="textarea" :rows="3" maxlength="1000" show-word-limit placeholder="记录统计范围、估算方法或特殊说明" /></el-form-item>
        <el-form-item label="状态"><el-switch v-model="form.enabled" :active-value="1" :inactive-value="0" active-text="启用" inactive-text="停用" /></el-form-item>
      </el-form>
      <div slot="footer"><el-button @click="dialogVisible = false">取消</el-button><el-button type="primary" :loading="saving" @click="save">保存</el-button></div>
    </el-dialog>
  </div>
</template>

<script>
import echarts from 'echarts'
import { createVehicleMarketSales, disableVehicleMarketSales, getVehicleMarketSales, getVehicleMarketSalesSummary, updateVehicleMarketSales } from '@/api/vehicleMarketSales'
import { getVehicleVersions } from '@/api/vehicleVersion'

const markets = [
  { code: 'CN', name: '中国' }, { code: 'MY', name: '马来西亚' },
  { code: 'TH', name: '泰国' }, { code: 'SG', name: '新加坡' },
  { code: 'VN', name: '越南' }, { code: 'PH', name: '菲律宾' },
  { code: 'ID', name: '印度尼西亚' }, { code: 'BR', name: '巴西' },
  { code: 'MX', name: '墨西哥' }
]
const powertrains = [{ value: 'BEV', label: '纯电 BEV' }, { value: 'PHEV', label: '插混 PHEV' }, { value: 'REEV', label: '增程 REEV' }, { value: 'HEV', label: '油混 HEV' }, { value: 'FCEV', label: '氢能 FCEV' }, { value: 'OTHER', label: '其他' }]
const metrics = [{ value: 'REGISTRATION', label: '上牌量' }, { value: 'RETAIL', label: '零售量' }, { value: 'WHOLESALE', label: '批发量' }, { value: 'DELIVERY', label: '交付量' }, { value: 'ESTIMATE', label: '估算量' }]
const blankForm = () => ({ id: null, marketCode: '', periodMonth: '', brand: '', overseasModel: '', vehicleVersionId: null, chinaBrand: '', chinaModel: '', powertrain: 'BEV', salesVolume: 0, metricType: 'REGISTRATION', sourceName: '', sourceUrl: '', confidenceLevel: 'MEDIUM', coverageScope: 'PARTIAL_RANKING', notes: '', enabled: 1 })

export default {
  name: 'VehicleMarketSales',
  data() {
    return {
      markets, powertrains, metrics, loading: false, summaryLoading: false, saving: false, dialogVisible: false,
      records: [], summary: { trend: [], ranking: [] }, monthRange: [], vehicleOptions: [], form: blankForm(), trendChart: null, rankingChart: null,
      filters: { keyword: '', marketCode: 'MY', powertrain: '', metricType: 'REGISTRATION', enabled: 1 },
      pagination: { pageNum: 1, pageSize: 20, total: 0 },
      rules: {
        marketCode: [{ required: true, message: '请选择市场', trigger: 'change' }], periodMonth: [{ required: true, message: '请选择月份', trigger: 'change' }],
        brand: [{ required: true, message: '请输入品牌', trigger: 'blur' }], overseasModel: [{ required: true, message: '请输入海外车型', trigger: 'blur' }],
        powertrain: [{ required: true, message: '请选择动力类型', trigger: 'change' }], metricType: [{ required: true, message: '请选择销量口径', trigger: 'change' }],
        sourceName: [{ required: true, message: '请输入来源名称', trigger: 'blur' }], salesVolume: [{ required: true, message: '请输入销量', trigger: 'blur' }],
        coverageScope: [{ required: true, message: '请选择覆盖范围', trigger: 'change' }]
      }
    }
  },
  computed: { momClass() { return Number(this.summary.monthOnMonth) >= 0 ? 'up' : 'down' } },
  created() { this.loadAll() },
  mounted() { window.addEventListener('resize', this.resizeCharts) },
  beforeDestroy() { window.removeEventListener('resize', this.resizeCharts); if (this.trendChart) this.trendChart.dispose(); if (this.rankingChart) this.rankingChart.dispose() },
  methods: {
    queryParams() { return Object.assign({}, this.filters, { monthStart: this.monthRange && this.monthRange[0], monthEnd: this.monthRange && this.monthRange[1] }) },
    async loadAll() { await Promise.all([this.loadRecords(), this.loadSummary()]) },
    async loadRecords() { this.loading = true; try { const res = await getVehicleMarketSales(Object.assign(this.queryParams(), this.pagination)); const page = res.data || {}; this.records = page.records || []; this.pagination.total = Number(page.total || 0) } finally { this.loading = false } },
    async loadSummary() { this.summaryLoading = true; try { const res = await getVehicleMarketSalesSummary(this.queryParams()); this.summary = Object.assign({ trend: [], ranking: [] }, res.data || {}); await this.$nextTick(); this.renderCharts() } finally { this.summaryLoading = false } },
    search() { this.pagination.pageNum = 1; this.loadAll() },
    marketFilterChanged(value) { this.filters.metricType = value === 'VN' ? 'DELIVERY' : value === 'PH' ? 'RETAIL' : 'REGISTRATION'; this.search() },
    changePage(page) { this.pagination.pageNum = page; this.loadRecords() },
    changePageSize(size) { this.pagination.pageSize = size; this.pagination.pageNum = 1; this.loadRecords() },
    showSyncInfo() { this.$alert('境外数据由这台电脑的 Windows 计划任务“EVHome 市场销量每日更新”抓取。每天 08:30 开始，失败后每小时重试；本地后端需要处于运行状态。', '本机更新计划', { confirmButtonText: '知道了' }) },
    async openDialog(row) { this.form = Object.assign(blankForm(), row || {}); await this.loadVehicleOptions(); this.dialogVisible = true; this.$nextTick(() => this.$refs.form && this.$refs.form.clearValidate()) },
    async loadVehicleOptions() { if (!this.form.marketCode) { this.vehicleOptions = []; return } const res = await getVehicleVersions({ country: this.form.marketCode, enabled: 1, pageNum: 1, pageSize: 100 }); this.vehicleOptions = (res.data && res.data.records) || [] },
    marketChanged() { this.form.vehicleVersionId = null; this.form.chinaBrand = ''; this.form.chinaModel = ''; this.loadVehicleOptions() },
    mappingChanged(id) { const item = this.vehicleOptions.find(option => option.id === id); if (item) { this.form.chinaBrand = item.chinaBrand; this.form.chinaModel = item.chinaModel } },
    save() { this.$refs.form.validate(async valid => { if (!valid) return; this.saving = true; try { this.form.id ? await updateVehicleMarketSales(this.form.id, this.form) : await createVehicleMarketSales(this.form); this.$message.success('销量记录已保存'); this.dialogVisible = false; this.loadAll() } finally { this.saving = false } }) },
    disableRow(row) { this.$confirm(`停用 ${row.periodMonth} ${row.brand} ${row.overseasModel} 的销量记录？`, '确认停用', { type: 'warning' }).then(async () => { await disableVehicleMarketSales(row.id); this.$message.success('已停用'); this.loadAll() }).catch(() => {}) },
    renderCharts() {
      const trend = this.summary.trend || []; const ranking = this.summary.ranking || []
      if (this.$refs.trendChart) { this.trendChart = echarts.getInstanceByDom(this.$refs.trendChart) || echarts.init(this.$refs.trendChart); this.trendChart.setOption({ grid: { left: 58, right: 20, top: 30, bottom: 38 }, tooltip: { trigger: 'axis' }, xAxis: { type: 'category', data: trend.map(item => item.month), axisLabel: { color: '#7f8b99' } }, yAxis: { type: 'value', splitLine: { lineStyle: { color: '#edf1f5' } } }, series: [{ type: 'line', smooth: true, symbolSize: 7, areaStyle: { color: 'rgba(64,158,255,.12)' }, lineStyle: { color: '#409eff', width: 3 }, itemStyle: { color: '#409eff' }, data: trend.map(item => item.value) }] }, true) }
      if (this.$refs.rankingChart) { this.rankingChart = echarts.getInstanceByDom(this.$refs.rankingChart) || echarts.init(this.$refs.rankingChart); const reversed = ranking.slice().reverse(); this.rankingChart.setOption({ grid: { left: 125, right: 45, top: 20, bottom: 30 }, tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: params => params && params[0] ? `${params[0].name}<br/>份额 ${Number(params[0].value || 0).toFixed(1)}%` : '' }, xAxis: { type: 'value', axisLabel: { formatter: '{value}%' }, splitLine: { lineStyle: { color: '#edf1f5' } } }, yAxis: { type: 'category', data: reversed.map(item => item.model), axisLabel: { width: 110, overflow: 'truncate', color: '#566474' } }, series: [{ type: 'bar', barMaxWidth: 18, label: { show: true, position: 'right', formatter: '{c}%' }, itemStyle: { color: '#30b08f', borderRadius: [0, 4, 4, 0] }, data: reversed.map(item => Number(item.share || 0).toFixed(1)) }] }, true) }
    },
    resizeCharts() { if (this.trendChart) this.trendChart.resize(); if (this.rankingChart) this.rankingChart.resize() },
    countryFlagClass(code) { return `fi-${String(code || '').toLowerCase()}` },
    countryClass(code) { return `country-${String(code || '').toLowerCase()}` },
    vehicleLabel(item) { return `${item.country} · ${item.overseasBrand || ''} ${item.overseasModel} ${item.overseasYear} → ${item.chinaBrand || ''} ${item.chinaModel || ''} ${item.chinaYear || ''}` },
    metricText(value) { const item = metrics.find(option => option.value === value); return item ? item.label : value || '-' },
    powertrainText(value) { const item = powertrains.find(option => option.value === value); return item ? item.label : value || '-' },
    confidenceText(value) { return value === 'HIGH' ? '高可信' : value === 'LOW' ? '低可信' : '中可信' },
    confidenceType(value) { return value === 'HIGH' ? 'success' : value === 'LOW' ? 'danger' : 'warning' },
    coverageText(value) { return value === 'COMPLETE_MARKET' ? '完整市场' : value === 'BRAND_ONLY' ? '品牌内部' : '部分榜单' },
    coverageShort(value) { return value === 'COMPLETE_MARKET' ? '市场份额' : value === 'BRAND_ONLY' ? '品牌内份额' : '收录内份额' },
    number(value) { return Number(value || 0).toLocaleString('zh-CN') },
    percent(value, signed = true) { return value === null || value === undefined ? '--' : `${signed && Number(value) >= 0 ? '+' : ''}${Number(value).toFixed(1)}%` }
  }
}
</script>

<style scoped>
.market-sales-page{padding:22px;background:#f5f7fa;min-height:calc(100vh - 120px)}.page-heading{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px}.page-heading h2{margin:0 0 8px;color:#253445;font-size:22px}.page-heading p{margin:0;color:#8492a6;font-size:13px}.heading-actions{display:flex;gap:10px}.el-alert{margin-bottom:14px}.filter-bar{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:14px}.filter-bar>.el-input{width:280px}.filter-bar>.el-select{width:140px}.filter-bar>.el-date-editor{width:245px}.summary-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:14px}.summary-card,.panel,.table-panel{background:#fff;border:1px solid #e7ebf0;border-radius:8px;box-shadow:0 2px 8px rgba(32,54,78,.04)}.summary-card{padding:17px 19px}.summary-card span,.summary-card small{display:block;color:#8492a6}.summary-card strong{display:block;margin:8px 0 5px;color:#26384a;font-size:26px}.summary-card small{font-size:12px}.summary-card .up{color:#e95d63}.summary-card .down{color:#25a27b}.chart-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px}.panel{position:relative;padding:15px}.panel-title{display:flex;justify-content:space-between}.panel-title strong{color:#344456}.panel-title span{color:#909cab;font-size:12px}.chart{height:285px}.chart-empty{position:absolute;left:0;right:0;top:145px;text-align:center;color:#a0a9b4}.table-panel{padding:14px}.el-table strong,.el-table small{display:block}.el-table small{margin-top:5px;color:#8996a5}.sales-number{font-size:15px;color:#526477}.share-number{font-size:16px;color:#198a6d}.scope-tag{margin-left:4px}.warning-text{color:#e6a23c!important}.pagination{margin-top:16px;text-align:right}.danger{color:#e65b55}.form-grid{display:grid;grid-template-columns:1fr 1fr;column-gap:18px}.full{width:100%}.form-help{margin-top:5px;color:#909399;font-size:12px}.country-tag{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:12px;font-weight:700;font-size:12px;background:#eef2f7;color:#596779}.country-tag .flag{font-size:15px}.country-cn{background:#fff0f0;color:#c94444}.country-my{background:#fff4e6;color:#b66b10}.country-th{background:#f1edff;color:#6d52bc}.country-sg{background:#fff0f5;color:#bd456d}.country-vn{background:#fff6db;color:#987019}.country-ph{background:#edf5ff;color:#376fa9}.country-id{background:#fff1ee;color:#b85143}.country-br{background:#e9f8ef;color:#278058}.country-mx{background:#eaf8f5;color:#24786b}@media(max-width:1100px){.summary-grid{grid-template-columns:repeat(2,1fr)}.chart-grid{grid-template-columns:1fr}}@media(max-width:700px){.market-sales-page{padding:14px}.summary-grid{grid-template-columns:1fr}.form-grid{grid-template-columns:1fr}.filter-bar>*{width:100%!important}.heading-actions{flex-wrap:wrap}}
.option-flag{margin-right:7px;vertical-align:-1px}.flag-icon{width:18px;border-radius:2px;box-shadow:0 0 0 1px rgba(0,0,0,.12)}
</style>
