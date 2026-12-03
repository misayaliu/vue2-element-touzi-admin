<template>
  <div class="exchange-rate-page" v-loading="loading">
    <div class="page-heading">
      <div>
        <h2>汇率中心</h2>
        <p>统一查看各业务市场兑人民币汇率，并快速进行跨币种换算。</p>
      </div>
      <div class="heading-actions">
        <span class="updated-time">更新时间：{{ formatTime(overview.refreshedAt) }}</span>
        <el-button icon="el-icon-refresh" :loading="refreshing" @click="loadRates(true)">刷新汇率</el-button>
      </div>
    </div>

    <el-alert
      v-if="overview.partialFailure"
      title="部分币种暂未刷新成功；有历史数据的币种已自动回退到上次结果。"
      type="warning"
      :closable="false"
      show-icon
    />

    <section class="converter-panel">
      <div class="panel-title">
        <div><h3>金额换算</h3><p>所有币种通过人民币中间值换算</p></div>
        <el-tag size="small" type="info">内部估算</el-tag>
      </div>
      <div class="converter-row">
        <div class="amount-box">
          <span>金额</span>
          <el-input-number v-model="converter.amount" :min="0" :precision="2" :controls="false" />
        </div>
        <div class="currency-box">
          <span>从</span>
          <el-select v-model="converter.from" filterable>
            <el-option v-for="item in availableCurrencies" :key="item.code" :label="`${item.code} · ${item.name}`" :value="item.code" :disabled="item.unavailable" />
          </el-select>
        </div>
        <el-button class="swap-button" circle icon="el-icon-sort" title="交换币种" @click="swapCurrencies" />
        <div class="currency-box">
          <span>换算为</span>
          <el-select v-model="converter.to" filterable>
            <el-option v-for="item in availableCurrencies" :key="item.code" :label="`${item.code} · ${item.name}`" :value="item.code" :disabled="item.unavailable" />
          </el-select>
        </div>
        <div class="conversion-result">
          <span>换算结果</span>
          <strong>{{ conversionResult }}</strong>
          <small v-if="conversionRateText">{{ conversionRateText }}</small>
        </div>
      </div>
    </section>

    <section class="history-panel">
      <div class="panel-title history-title">
        <div>
          <h3>汇率 K 线</h3>
          <p>展示 1 人民币可兑换的目标币种历史走势</p>
        </div>
        <div class="history-controls">
          <el-select v-model="history.currency" size="small" filterable @change="loadHistory">
            <el-option
              v-for="item in rates"
              :key="item.currencyCode"
              :label="`${item.currencyCode} · ${item.currencyName}`"
              :value="item.currencyCode"
              :disabled="!item.foreignPerCny"
            />
          </el-select>
          <el-radio-group v-model="history.days" size="small" @change="loadHistory">
            <el-radio-button :label="30">30天</el-radio-button>
            <el-radio-button :label="60">60天</el-radio-button>
            <el-radio-button :label="90">90天</el-radio-button>
          </el-radio-group>
        </div>
      </div>
      <div class="history-summary">
        <div><span>最新</span><strong>{{ formatRate(historySummary.close) }} {{ history.currency }}</strong></div>
        <div><span>区间涨跌</span><strong :class="historySummary.change >= 0 ? 'rate-up' : 'rate-down'">{{ formatPercent(historySummary.change) }}</strong></div>
        <div><span>区间最高</span><strong>{{ formatRate(historySummary.high) }}</strong></div>
        <div><span>区间最低</span><strong>{{ formatRate(historySummary.low) }}</strong></div>
      </div>
      <div v-loading="history.loading" class="chart-wrap">
        <div v-show="history.candles.length" ref="rateKline" class="rate-kline" />
        <div v-if="!history.loading && !history.candles.length" class="chart-empty">暂无历史汇率数据</div>
      </div>
      <p class="history-note">{{ history.calculationNote || '历史参考汇率仅用于观察趋势，不代表银行或平台实际结算价。' }}</p>
    </section>

    <div class="rate-grid">
      <section v-for="item in rates" :key="item.currencyCode" class="rate-card" :class="`rate-card--${item.status.toLowerCase()}`">
        <div class="rate-card-head">
          <div><span class="market-badge">{{ item.market }}</span><strong>{{ item.currencyCode }}</strong></div>
          <el-tag size="mini" :type="statusType(item.status)">{{ statusText(item.status) }}</el-tag>
        </div>
        <p>{{ item.currencyName }}</p>
        <div class="rate-value"><small>1 CNY ≈</small><strong>{{ formatRate(item.foreignPerCny) }}</strong><span>{{ item.currencyCode }}</span></div>
        <div class="reverse-rate">1 {{ item.currencyCode }} ≈ {{ formatRate(item.cnyPerForeign) }} CNY</div>
      </section>
    </div>

    <section class="rate-table-panel">
      <div class="panel-title">
        <div><h3>汇率明细</h3><p><a v-if="overview.sourceUrl" :href="overview.sourceUrl" target="_blank" rel="noopener noreferrer">Rates by {{ overview.source }}</a><span v-else>{{ overview.source || '汇率服务' }}</span> · 缓存一小时</p></div>
      </div>
      <el-table :data="rates" border stripe empty-text="暂无汇率数据">
        <el-table-column label="市场" width="90"><template slot-scope="scope"><el-tag size="mini">{{ scope.row.market }}</el-tag></template></el-table-column>
        <el-table-column label="币种" min-width="180"><template slot-scope="scope"><strong>{{ scope.row.currencyCode }}</strong><small>{{ scope.row.currencyName }}</small></template></el-table-column>
        <el-table-column label="1 人民币可兑换" min-width="210" align="right"><template slot-scope="scope"><strong>{{ formatRate(scope.row.foreignPerCny) }} {{ scope.row.currencyCode }}</strong></template></el-table-column>
        <el-table-column label="1 单位外币折合人民币" min-width="220" align="right"><template slot-scope="scope"><strong>{{ formatRate(scope.row.cnyPerForeign) }} CNY</strong></template></el-table-column>
        <el-table-column label="数据时间" min-width="165"><template slot-scope="scope">{{ formatTime(scope.row.rateUpdatedAt) }}</template></el-table-column>
        <el-table-column label="状态" width="105"><template slot-scope="scope"><el-tag size="mini" :type="statusType(scope.row.status)">{{ scope.row.statusMessage || statusText(scope.row.status) }}</el-tag></template></el-table-column>
      </el-table>
      <p class="disclaimer">{{ overview.disclaimer }}</p>
    </section>
  </div>
</template>

<script>
import echarts from 'echarts'
import { getExchangeRates, getExchangeRateHistory } from '@/api/exchangeRate'

export default {
  name: 'ExchangeRateCenter',
  data() {
    return {
      loading: false,
      refreshing: false,
      overview: { rates: [], refreshedAt: null, partialFailure: false },
      converter: { amount: 100, from: 'MYR', to: 'CNY' },
      history: { currency: 'MYR', days: 30, candles: [], loading: false, calculationNote: '' },
      historyChart: null
    }
  },
  computed: {
    rates() { return this.overview.rates || [] },
    availableCurrencies() {
      return [{ code: 'CNY', name: '人民币', cnyPerForeign: 1, unavailable: false }].concat(this.rates.map(item => ({ code: item.currencyCode, name: item.currencyName, cnyPerForeign: Number(item.cnyPerForeign), unavailable: !item.cnyPerForeign })))
    },
    conversionValue() {
      const amount = Number(this.converter.amount)
      const fromRate = this.cnyPerUnit(this.converter.from)
      const toRate = this.cnyPerUnit(this.converter.to)
      if (!Number.isFinite(amount) || !fromRate || !toRate) return null
      return amount * fromRate / toRate
    },
    conversionResult() {
      if (this.conversionValue === null) return '暂无汇率'
      return `${this.formatAmount(this.conversionValue, this.converter.to)} ${this.converter.to}`
    },
    conversionRateText() {
      const fromRate = this.cnyPerUnit(this.converter.from)
      const toRate = this.cnyPerUnit(this.converter.to)
      if (!fromRate || !toRate) return ''
      return `1 ${this.converter.from} ≈ ${this.formatRate(fromRate / toRate)} ${this.converter.to}`
    },
    historySummary() {
      const candles = this.history.candles || []
      if (!candles.length) return { close: null, change: 0, high: null, low: null }
      const first = candles[0]
      const last = candles[candles.length - 1]
      const open = Number(first.open)
      const close = Number(last.close)
      const highs = candles.map(item => Number(item.high)).filter(Number.isFinite)
      const lows = candles.map(item => Number(item.low)).filter(Number.isFinite)
      return {
        close,
        change: open ? (close - open) / open * 100 : 0,
        high: highs.length ? Math.max(...highs) : null,
        low: lows.length ? Math.min(...lows) : null
      }
    }
  },
  created() { this.loadRates(false) },
  mounted() {
    window.addEventListener('resize', this.resizeHistoryChart)
    if (this.history.candles.length) this.renderHistoryChart()
  },
  beforeDestroy() {
    window.removeEventListener('resize', this.resizeHistoryChart)
    if (this.historyChart) this.historyChart.dispose()
  },
  methods: {
    async loadRates(force) {
      if (force) this.refreshing = true
      else this.loading = true
      try {
        const res = await getExchangeRates(force)
        this.overview = res.data || { rates: [] }
        if (!force || !this.history.candles.length) await this.loadHistory()
      } finally {
        this.loading = false
        this.refreshing = false
      }
    },
    async loadHistory() {
      this.history.loading = true
      try {
        const res = await getExchangeRateHistory(this.history.currency, this.history.days)
        const data = res.data || {}
        this.history.candles = data.candles || []
        this.history.calculationNote = data.calculationNote || ''
        await this.$nextTick()
        this.renderHistoryChart()
      } catch (error) {
        this.history.candles = []
        if (this.historyChart) this.historyChart.clear()
        this.$message.error((error && error.message) || '历史汇率加载失败')
      } finally {
        this.history.loading = false
      }
    },
    renderHistoryChart() {
      const element = this.$refs.rateKline
      if (!element || !this.history.candles.length) return
      this.historyChart = echarts.getInstanceByDom(element) || echarts.init(element)
      const dates = this.history.candles.map(item => item.date)
      const values = this.history.candles.map(item => [Number(item.open), Number(item.close), Number(item.low), Number(item.high)])
      const closes = this.history.candles.map(item => Number(item.close))
      this.historyChart.setOption({
        animation: false,
        grid: { left: 68, right: 28, top: 30, bottom: 70 },
        tooltip: { trigger: 'axis', axisPointer: { type: 'cross' }, valueFormatter: value => this.formatRate(value) },
        legend: { data: ['日K', 'MA5'], top: 0 },
        xAxis: { type: 'category', data: dates, boundaryGap: true, axisLine: { lineStyle: { color: '#d8dee8' } }, axisLabel: { color: '#7a8796' } },
        yAxis: { scale: true, splitLine: { lineStyle: { color: '#eef1f5' } }, axisLabel: { color: '#7a8796', formatter: value => this.compactRate(value) } },
        dataZoom: [{ type: 'inside', start: 0, end: 100 }, { show: true, type: 'slider', bottom: 16, height: 20, start: 0, end: 100 }],
        series: [
          {
            name: '日K',
            type: 'candlestick',
            data: values,
            itemStyle: { color: '#f05b72', color0: '#31a354', borderColor: '#f05b72', borderColor0: '#31a354' }
          },
          {
            name: 'MA5',
            type: 'line',
            data: this.movingAverage(closes, 5),
            smooth: true,
            symbol: 'none',
            lineStyle: { width: 1.5, color: '#5470c6' }
          }
        ]
      }, true)
    },
    movingAverage(values, windowSize) {
      return values.map((value, index) => {
        if (index < windowSize - 1) return '-'
        const window = values.slice(index - windowSize + 1, index + 1)
        return window.reduce((sum, item) => sum + item, 0) / windowSize
      })
    },
    resizeHistoryChart() { if (this.historyChart) this.historyChart.resize() },
    cnyPerUnit(code) {
      if (code === 'CNY') return 1
      const item = this.rates.find(rate => rate.currencyCode === code)
      return item && item.cnyPerForeign ? Number(item.cnyPerForeign) : null
    },
    swapCurrencies() { const from = this.converter.from; this.converter.from = this.converter.to; this.converter.to = from },
    formatRate(value) {
      if (value === null || value === undefined || value === '') return '--'
      const number = Number(value)
      if (!Number.isFinite(number)) return '--'
      return number.toLocaleString('zh-CN', { minimumFractionDigits: number < 0.01 ? 4 : 2, maximumFractionDigits: number < 0.01 ? 8 : 6 })
    },
    formatAmount(value, currency) {
      const digits = currency === 'VND' || currency === 'IDR' ? 0 : 2
      return Number(value).toLocaleString('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits })
    },
    compactRate(value) {
      const number = Number(value)
      if (!Number.isFinite(number)) return '--'
      if (number >= 1000) return number.toLocaleString('zh-CN', { maximumFractionDigits: 0 })
      if (number < 0.01) return number.toFixed(5)
      return number.toFixed(number < 1 ? 4 : 2)
    },
    formatPercent(value) {
      const number = Number(value)
      if (!Number.isFinite(number)) return '--'
      return `${number >= 0 ? '+' : ''}${number.toFixed(2)}%`
    },
    formatTime(value) { return value ? String(value).replace('T', ' ').slice(0, 19) : '--' },
    statusType(status) { return status === 'FRESH' ? 'success' : status === 'STALE' ? 'warning' : 'danger' },
    statusText(status) { return status === 'FRESH' ? '最新' : status === 'STALE' ? '历史数据' : '不可用' }
  }
}
</script>

<style scoped>
.exchange-rate-page { padding:22px; color:#273849; }.page-heading { display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:18px; }.page-heading h2 { margin:0 0 8px; font-size:22px; }.page-heading p,.panel-title p { margin:0; color:#8492a6; font-size:13px; }.heading-actions { display:flex; align-items:center; gap:12px; }.updated-time { color:#8492a6; font-size:12px; }.el-alert { margin-bottom:16px; }.converter-panel,.history-panel,.rate-table-panel { padding:20px; background:#fff; border:1px solid #e5eaf0; border-radius:8px; box-shadow:0 2px 10px rgba(42,63,84,.04); }.history-panel { margin-top:16px; }.panel-title { display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:18px; }.panel-title h3 { margin:0 0 6px; font-size:16px; }.history-controls { display:flex; align-items:center; gap:10px; }.history-controls .el-select { width:210px; }.history-summary { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:12px; margin-bottom:8px; }.history-summary>div { padding:10px 12px; background:#f7f9fc; border-radius:5px; }.history-summary span,.history-summary strong { display:block; }.history-summary span { margin-bottom:5px; color:#909399; font-size:12px; }.history-summary strong { font-size:15px; }.rate-up { color:#f05b72; }.rate-down { color:#31a354; }.chart-wrap { position:relative; min-height:390px; }.rate-kline { width:100%; height:390px; }.chart-empty { display:flex; align-items:center; justify-content:center; height:390px; color:#909399; }.history-note { margin:6px 0 0; color:#909399; font-size:12px; }.converter-row { display:grid; grid-template-columns:1.15fr 1fr 42px 1fr 1.4fr; gap:14px; align-items:end; }.amount-box,.currency-box { min-width:0; }.amount-box>span,.currency-box>span,.conversion-result>span { display:block; margin-bottom:7px; color:#8492a6; font-size:12px; }.amount-box .el-input-number,.currency-box .el-select { width:100%; }.swap-button { margin-bottom:1px; transform:rotate(90deg); }.conversion-result { min-height:40px; padding:10px 14px; background:#f2f8ff; border-left:3px solid #409eff; border-radius:4px; }.conversion-result strong { display:block; color:#1677d2; font-size:21px; line-height:25px; }.conversion-result small { display:block; margin-top:5px; color:#8492a6; }.rate-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:14px; margin:16px 0; }.rate-card { padding:17px; background:#fff; border:1px solid #e5eaf0; border-radius:8px; }.rate-card--stale { border-color:#f3d19e; }.rate-card--unavailable { opacity:.72; }.rate-card-head,.rate-card-head>div { display:flex; align-items:center; justify-content:space-between; gap:8px; }.rate-card-head>div { justify-content:flex-start; }.market-badge { display:inline-flex; align-items:center; justify-content:center; min-width:28px; height:22px; padding:0 5px; color:#409eff; background:#ecf5ff; border-radius:4px; font-size:11px; }.rate-card-head strong { font-size:15px; }.rate-card>p { margin:8px 0 13px; color:#8492a6; font-size:12px; }.rate-value { display:flex; align-items:baseline; gap:6px; }.rate-value small { color:#8492a6; }.rate-value strong { color:#23384d; font-size:24px; }.rate-value span { color:#63758a; font-size:12px; }.reverse-rate { margin-top:9px; padding-top:9px; color:#63758a; border-top:1px dashed #e4e8ed; font-size:12px; }.rate-table-panel strong,.rate-table-panel small { display:block; }.rate-table-panel small { margin-top:4px; color:#8492a6; }.disclaimer { margin:13px 0 0; color:#909399; font-size:12px; }.el-table { font-size:13px; }@media(max-width:1100px){.converter-row{grid-template-columns:1fr 1fr 42px 1fr}.conversion-result{grid-column:1/-1}.rate-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.history-summary{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:720px){.exchange-rate-page{padding:14px}.page-heading{display:block}.heading-actions{margin-top:12px;justify-content:space-between}.converter-row{grid-template-columns:1fr}.swap-button{transform:rotate(90deg);justify-self:center}.conversion-result{grid-column:auto}.rate-grid{grid-template-columns:1fr}.history-title{display:block}.history-controls{margin-top:12px;display:grid}.history-controls .el-select{width:100%}.history-summary{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>
