<template>
  <div class="wb-overview">
    <div class="wb-toolbar">
      <div><h2>作业概览</h2><p>每个成功出库的订单计入操作员工的打包量。</p></div>
      <div class="wb-controls">
        <el-select v-model="siteId" clearable filterable placeholder="全部实体仓库" size="small" aria-label="统计仓库" @change="load">
          <el-option v-for="site in reportSites" :key="site.id" :label="site.city && !site.name.includes(site.city) ? site.name + ' · ' + site.city : site.name" :value="site.id" />
        </el-select>
        <el-select v-model="linkId" clearable filterable placeholder="全部客户" size="small" aria-label="统计客户" @change="load">
          <el-option v-for="row in reportLinks" :key="row.id" :label="row.sellerName" :value="row.id" />
        </el-select>
        <el-date-picker v-model="end" type="date" value-format="yyyy-MM-dd" :picker-options="picker" placeholder="截至今天" size="small" aria-label="统计截止日期" @change="load" />
        <el-select v-model="days" size="small" aria-label="统计周期" @change="load">
          <el-option v-for="period in [7, 14, 30, 90]" :key="period" :label="'近 ' + period + ' 天'" :value="period" />
        </el-select>
      </div>
    </div>

    <div v-loading="loading" class="wb-data">
      <el-alert v-if="failed" type="error" title="作业统计加载失败" :closable="false"><el-button size="mini" @click="load">重试</el-button></el-alert>
      <template v-if="report">
        <div class="wb-metrics wb-metrics-four" aria-label="作业指标">
          <article class="wb-metric"><span>已打包订单</span><strong>{{ packed }}</strong><small>本期成功出库</small></article>
          <article class="wb-metric"><span>已取用面单</span><strong>{{ labels }}</strong><small>本期下载过面单的订单</small></article>
          <article class="wb-metric"><span>参与打包人数</span><strong>{{ staffCount }}</strong><small>本期有打包记录</small></article>
          <article class="wb-metric"><span>服务客户</span><strong>{{ customerCount }}</strong><small>本期有打包订单</small></article>
        </div>
        <div class="wb-overview-grid">
          <section class="wb-panel wb-chart-panel" aria-labelledby="wb-trend-title">
            <div class="wb-toolbar">
              <div><h3 id="wb-trend-title">面单与打包趋势</h3><p>{{ employee ? employee.name || employee.code : '全仓' }} · 按日统计</p></div>
              <el-select v-model="code" clearable filterable placeholder="全仓" size="small" aria-label="趋势员工">
                <el-option v-for="member in report.employees" :key="member.code" :label="(member.name || member.code) + ' · ' + member.code" :value="member.code" />
              </el-select>
            </div>
            <div ref="chart" class="wb-chart" aria-hidden="true" />
            <details class="wb-data-details">
              <summary>查看每日数值</summary>
              <table class="wb-table">
                <thead><tr><th scope="col">日期</th><th scope="col">已打包</th><th scope="col">面单下载</th></tr></thead>
                <tbody><tr v-for="(date, i) in report.dates" :key="date"><td>{{ date }}</td><td>{{ series[i] }}</td><td>{{ labelSeries[i] }}</td></tr></tbody>
              </table>
            </details>
          </section>
          <section class="wb-panel wb-rank-panel" aria-labelledby="wb-rank-title">
            <div class="wb-toolbar"><div><h3 id="wb-rank-title">员工作业量</h3><p>点击员工查看个人趋势</p></div></div>
            <div v-if="report.employees.length" class="wb-rank-list">
              <button v-for="member in report.employees" :key="member.code" type="button" class="wb-rank"
                :class="{ 'is-selected': code === member.code }" :aria-pressed="code === member.code" @click="code = code === member.code ? '' : member.code">
                <span class="wb-initial">{{ (member.name || member.code).slice(0, 1) }}</span>
                <span class="wb-rank-name"><strong>{{ member.name || member.code }}</strong><small>{{ member.code }}{{ member.active ? '' : ' · 已停用' }}</small></span>
                <span class="wb-rank-count"><strong>{{ member.packed }}</strong> 打包<br /><strong>{{ member.labels }}</strong> 下载</span>
              </button>
            </div>
            <el-empty v-else description="暂无员工记录" :image-size="65" />
          </section>
        </div>
      </template>
    </div>
    <section v-loading="pointsLoading" class="wb-panel wb-points" aria-labelledby="warehouse-points-title">
      <div class="wb-toolbar"><div><h3 id="warehouse-points-title">客户积分统计</h3>
        <p>按所选周期汇总入账和出库扣减。积分按仓库公司记账。</p></div></div>
      <el-alert v-if="pointsFailed" type="error" title="积分统计加载失败" :closable="false">
        <el-button size="mini" @click="load">重试</el-button>
      </el-alert>
      <div v-else class="wb-scroll">
        <table class="wb-table">
          <thead><tr><th scope="col">卖家</th><th scope="col">本期入账积分</th><th scope="col">本期通过笔数</th>
            <th scope="col">本期扣减积分</th><th scope="col">积分余额</th></tr></thead>
          <tbody>
            <tr v-for="row in points" :key="row.linkId"><td>{{ row.sellerName }}</td><td>{{ money(row.periodPoints) }}</td>
              <td>{{ row.approvedCount }}</td><td>{{ money(row.periodDeducted) }}</td><td class="wb-money">{{ money(row.pointsBalance) }} 积分</td></tr>
            <tr v-if="!points.length"><td colspan="5" class="wb-empty-row">暂无客户积分统计</td></tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<script>
import echarts from 'echarts'
import { getWarehousePerformance, getWarehousePointsActivity } from '@/api/warehouseNetwork'
import { money } from './display'

export default {
  props: { links: { type: Array, required: true } },
  data: () => ({
    report: null, code: '', linkId: '', siteId: '', end: '', days: 14, loading: true, failed: false, sequence: 0,
    points: [], pointsLoading: true, pointsFailed: false,
    picker: { disabledDate: date => date.getTime() > Date.now() }
  }),
  computed: {
    reportLinks() { return this.links.filter(row => row.warehouse) },
    reportSites() {
      return [...new Map(this.reportLinks.flatMap(row => (row.sites || []).map(site => [site.id, site]))).values()]
    },
    employee() { return this.report && this.report.employees.find(row => row.code === this.code) },
    series() { return this.employee ? this.employee.daily : this.report.daily },
    labelSeries() { return this.employee ? this.employee.labelDaily : this.report.labelDaily },
    labels() { return this.report.labelDaily.reduce((sum, value) => sum + value, 0) },
    packed() { return this.report.daily.reduce((sum, value) => sum + value, 0) },
    staffCount() { return this.report.employees.filter(row => row.packed > 0).length },
    customerCount() { return this.report.customers.filter(row => row.packed > 0).length }
  },
  watch: { code: 'renderChart' },
  mounted() {
    this.resizeChart = () => { if (this.chart) this.chart.resize() }
    if (window.ResizeObserver) this.resizeObserver = new ResizeObserver(this.resizeChart)
    else window.addEventListener('resize', this.resizeChart)
    this.motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (this.motion.addEventListener) this.motion.addEventListener('change', this.renderChart)
    else this.motion.addListener(this.renderChart)
    this.load()
  },
  beforeDestroy() {
    this.sequence++
    if (this.resizeObserver) this.resizeObserver.disconnect()
    else window.removeEventListener('resize', this.resizeChart)
    if (this.motion.removeEventListener) this.motion.removeEventListener('change', this.renderChart)
    else this.motion.removeListener(this.renderChart)
    if (this.chart) this.chart.dispose()
  },
  methods: {
    money,
    async loadPoints(period, sequence) {
      this.pointsLoading = true
      this.pointsFailed = false
      try {
        const { data } = await getWarehousePointsActivity(period)
        if (sequence === this.sequence) this.points = data
      } catch (_) { if (sequence === this.sequence) this.pointsFailed = true }
      finally { if (sequence === this.sequence) this.pointsLoading = false }
    },
    async load() {
      const sequence = ++this.sequence
      this.loading = true
      this.failed = false
      const period = { days: this.days, end: this.end || undefined, linkId: this.linkId || undefined }
      this.loadPoints(period, sequence)
      try {
        const { data } = await getWarehousePerformance({ ...period, siteId: this.siteId || undefined })
        if (sequence !== this.sequence) return
        this.report = data
        if (this.code && !this.employee) this.code = ''
        await this.$nextTick()
        if (sequence === this.sequence) this.renderChart()
      } catch (_) { if (sequence === this.sequence) this.failed = true }
      finally { if (sequence === this.sequence) this.loading = false }
    },
    renderChart() {
      if (!this.$refs.chart || !this.report) return
      const colors = getComputedStyle(this.$refs.chart)
      const primary = colors.getPropertyValue('--erp-primary').trim() || '#284c99'
      const muted = colors.getPropertyValue('--erp-muted').trim() || '#515c73'
      const line = colors.getPropertyValue('--erp-line').trim() || '#e5e7eb'
      if (!this.chart) {
        this.chart = echarts.init(this.$refs.chart, null, { renderer: 'canvas' })
        if (this.resizeObserver) this.resizeObserver.observe(this.$refs.chart)
      }
      this.chart.setOption({
        animation: !this.motion.matches,
        animationDuration: 360, animationDurationUpdate: 220,
        grid: { left: 12, right: 20, top: 34, bottom: 12, containLabel: true },
        legend: { top: 4, right: 14, textStyle: { color: muted } },
        tooltip: { trigger: 'axis', confine: true },
        xAxis: { type: 'category', data: this.report.dates.map(date => date.slice(5)), boundaryGap: true,
          axisTick: { show: false }, axisLine: { lineStyle: { color: line } }, axisLabel: { color: muted } },
        yAxis: { type: 'value', min: 0, minInterval: 1, axisLine: { show: false }, axisTick: { show: false },
          axisLabel: { color: muted }, splitLine: { lineStyle: { color: line } } },
        series: [{ name: '打包订单', type: 'line', data: this.series, symbol: 'circle', showSymbol: this.days <= 14,
          symbolSize: 5, itemStyle: { color: primary }, lineStyle: { color: primary, width: 2 },
          areaStyle: { color: primary, opacity: .07 } },
        { name: '面单下载', type: 'line', data: this.labelSeries, symbol: 'diamond', showSymbol: this.days <= 14,
          symbolSize: 5, itemStyle: { color: '#8a5f34' }, lineStyle: { color: '#8a5f34', width: 2, type: 'dashed' } }]
      })
    }
  }
}
</script>

<style scoped>
.wb-points { margin-top: 18px; padding: 16px; }
</style>
