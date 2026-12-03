<template>
  <div class="sales-statistics" v-loading="loading">
    <div class="filter-bar">
      <el-form :inline="true" :model="filters" size="small" @submit.native.prevent>
        <el-form-item label="统计时间">
          <el-date-picker
            v-model="filters.dateRange"
            type="datetimerange"
            range-separator="至"
            start-placeholder="开始时间"
            end-placeholder="结束时间"
            :picker-options="pickerOptions"
            :clearable="false"
            value-format="yyyy-MM-dd HH:mm:ss"
          />
        </el-form-item>
        <el-form-item label="店铺">
          <el-select v-model="filters.shopId" clearable filterable placeholder="全部店铺">
            <el-option
              v-for="shop in shopList"
              :key="shop.shopId"
              :label="shop.shopName"
              :value="shop.shopId"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="平台">
          <el-select v-model="filters.platform" clearable placeholder="全部平台">
            <el-option label="Shopee" value="shopee" />
            <el-option label="TikTok" value="tiktok" />
          </el-select>
        </el-form-item>
        <el-form-item label="币种">
          <el-select v-model="filters.currency" clearable filterable placeholder="全部币种">
            <el-option v-for="currency in currencyOptions" :key="currency" :label="currency" :value="currency" />
          </el-select>
        </el-form-item>
        <el-form-item label="SKU 数量">
          <el-input-number v-model="filters.topLimit" :min="5" :max="50" :step="5" controls-position="right" />
        </el-form-item>
        <el-form-item label="车型数量">
          <el-input-number
            v-model="filters.modelTopLimit"
            :min="5"
            :max="50"
            :step="5"
            controls-position="right"
            @change="renderModelChart"
          />
        </el-form-item>
        <el-form-item class="filter-actions">
          <el-button type="primary" icon="el-icon-search" :loading="loading" @click="loadStatistics">查询</el-button>
          <el-button icon="el-icon-refresh" @click="resetFilters">重置</el-button>
        </el-form-item>
      </el-form>
    </div>

    <div class="summary-grid">
      <div class="metric-card">
        <span class="metric-label">有效订单</span>
        <strong>{{ formatInteger(statistics.totalOrderCount) }}</strong>
        <span class="metric-note">所选周期内已付款订单</span>
      </div>
      <div class="metric-card metric-card--green">
        <span class="metric-label">售出件数</span>
        <strong>{{ formatInteger(statistics.totalItemCount) }}</strong>
        <span class="metric-note">订单商品数量合计</span>
      </div>
      <div class="metric-card metric-card--gold">
        <span class="metric-label">平均每单件数</span>
        <strong>{{ averageItemsPerOrder }}</strong>
        <span class="metric-note">销量 / 有效订单</span>
      </div>
      <div class="metric-card metric-card--red">
        <span class="metric-label">交易币种</span>
        <strong>{{ currencySummaries.length }}</strong>
        <span class="metric-note">金额按币种分别统计</span>
      </div>
    </div>

    <div class="section-heading">
      <div>
        <h2>销售趋势</h2>
        <p>{{ statistics.startTime || '--' }} 至 {{ statistics.endTime || '--' }}</p>
      </div>
    </div>
    <div class="chart-grid">
      <section class="chart-panel">
        <div class="panel-heading">
          <h3>订单与销量</h3>
          <span>按天汇总</span>
        </div>
        <div ref="volumeChart" class="chart-canvas" />
      </section>
      <section class="chart-panel">
        <div class="panel-heading">
          <h3>销售额趋势</h3>
          <span>不同币种独立展示</span>
        </div>
        <div ref="amountChart" class="chart-canvas" />
      </section>
    </div>

    <div class="section-heading model-heading">
      <div>
        <h2>车型销量</h2>
        <p>规格号归一化统计，无法可靠识别的规格进入待归类</p>
      </div>
      <div class="recognition-rate">
        <span>识别率</span>
        <strong>{{ modelRecognitionRate }}%</strong>
      </div>
    </div>
    <div class="model-grid" v-loading="modelDetailLoading">
      <section class="chart-panel">
        <div class="panel-heading">
          <h3>{{ selectedModelName ? `${selectedModelName} · 规格明细` : '车型销量排行' }}</h3>
          <el-button
            v-if="selectedModelName"
            type="text"
            icon="el-icon-back"
            class="drillback-button"
            @click="closeModelDetails"
          >返回车型总览</el-button>
          <span v-else>点击柱子下钻查看规格</span>
        </div>
        <div ref="modelChart" class="chart-canvas" />
      </section>
      <section class="table-panel">
        <div class="panel-heading">
          <h3>{{ selectedModelName ? '规格号明细' : '车型统计明细' }}</h3>
          <span>{{ selectedModelName ? `${modelDetailRows.length} 个规格` : `${modelSummaries.length} 个分类` }}</span>
        </div>
        <el-table
          v-if="!selectedModelName"
          :data="modelSummaries"
          size="small"
          height="330"
          class="drilldown-table"
          empty-text="暂无车型数据"
          @row-click="openModelDetails"
        >
          <el-table-column prop="modelName" label="车型" min-width="155">
            <template slot-scope="scope">
              <span :class="{ 'unrecognized-model': !scope.row.recognized }">{{ scope.row.modelName }}</span>
            </template>
          </el-table-column>
          <el-table-column label="销量" width="80" align="right">
            <template slot-scope="scope">{{ formatInteger(scope.row.soldQuantity) }}</template>
          </el-table-column>
          <el-table-column label="订单" width="80" align="right">
            <template slot-scope="scope">{{ formatInteger(scope.row.orderCount) }}</template>
          </el-table-column>
          <el-table-column label="规格数" width="80" align="right">
            <template slot-scope="scope">{{ formatInteger(scope.row.skuCount) }}</template>
          </el-table-column>
        </el-table>
        <el-table v-else :data="modelDetailRows" size="small" height="330" empty-text="该分类暂无规格数据">
          <el-table-column prop="modelSku" label="规格号" min-width="155" show-overflow-tooltip />
          <el-table-column prop="itemName" label="商品名称" min-width="180" show-overflow-tooltip />
          <el-table-column label="销量" width="80" align="right">
            <template slot-scope="scope">{{ formatInteger(scope.row.soldQuantity) }}</template>
          </el-table-column>
          <el-table-column label="订单" width="80" align="right">
            <template slot-scope="scope">{{ formatInteger(scope.row.orderCount) }}</template>
          </el-table-column>
        </el-table>
      </section>
    </div>

    <div class="detail-grid">
      <section class="chart-panel sku-panel">
        <div class="panel-heading">
          <h3>热销 SKU</h3>
          <span>按售出件数排名</span>
        </div>
        <div ref="skuChart" class="chart-canvas chart-canvas--ranking" />
      </section>

      <section class="table-panel">
        <div class="panel-heading">
          <h3>币种汇总</h3>
          <span>{{ currencySummaries.length }} 个币种</span>
        </div>
        <el-table :data="currencySummaries" size="small" height="330" empty-text="暂无币种数据">
          <el-table-column prop="currency" label="币种" width="80" />
          <el-table-column label="销售额" min-width="125" align="right">
            <template slot-scope="scope">{{ formatAmount(scope.row.salesAmount) }}</template>
          </el-table-column>
          <el-table-column label="订单" width="80" align="right">
            <template slot-scope="scope">{{ formatInteger(scope.row.orderCount) }}</template>
          </el-table-column>
          <el-table-column label="件数" width="80" align="right">
            <template slot-scope="scope">{{ formatInteger(scope.row.itemCount) }}</template>
          </el-table-column>
          <el-table-column label="客单价" min-width="110" align="right">
            <template slot-scope="scope">{{ formatAmount(scope.row.averageOrderAmount) }}</template>
          </el-table-column>
        </el-table>
      </section>
    </div>

    <section class="table-panel shop-table">
      <div class="panel-heading">
        <h3>店铺销售汇总</h3>
        <span>金额按店铺和币种拆分</span>
      </div>
      <el-table :data="shopSummaries" size="small" max-height="420" empty-text="暂无店铺销售数据">
        <el-table-column label="店铺" min-width="180">
          <template slot-scope="scope">{{ getShopName(scope.row.shopId) }}</template>
        </el-table-column>
        <el-table-column prop="currency" label="币种" width="100" />
        <el-table-column label="订单数" min-width="110" align="right">
          <template slot-scope="scope">{{ formatInteger(scope.row.orderCount) }}</template>
        </el-table-column>
        <el-table-column label="售出件数" min-width="110" align="right">
          <template slot-scope="scope">{{ formatInteger(scope.row.itemCount) }}</template>
        </el-table-column>
        <el-table-column label="销售额" min-width="140" align="right">
          <template slot-scope="scope">{{ formatAmount(scope.row.salesAmount) }}</template>
        </el-table-column>
      </el-table>
    </section>
  </div>
</template>

<script>
import dayjs from 'dayjs'
import echarts from 'echarts'
import { getSalesModelDetails, getSalesStatistics } from '@/api/sales'
import { syncShopList } from '@/api/order'

const chartColors = ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#0891b2', '#7c3aed']

function emptyStatistics() {
  return {
    startTime: '',
    endTime: '',
    totalOrderCount: 0,
    totalItemCount: 0,
    currencySummaries: [],
    dailyTrend: [],
    shopSummaries: [],
    modelSummaries: [],
    topSkus: []
  }
}

export default {
  name: 'SalesStatistics',
  data() {
    return {
      loading: false,
      shopList: [],
      currencyOptions: ['SGD', 'MYR', 'THB', 'PHP', 'IDR', 'VND', 'USD', 'CNY'],
      filters: this.createDefaultFilters(),
      statistics: emptyStatistics(),
      selectedModelName: '',
      modelDetailRows: [],
      modelDetailLoading: false,
      charts: [],
      pickerOptions: {
        disabledDate(time) {
          return time.getTime() > Date.now()
        }
      }
    }
  },
  computed: {
    currencySummaries() {
      return this.statistics.currencySummaries || []
    },
    shopSummaries() {
      return this.statistics.shopSummaries || []
    },
    modelSummaries() {
      return this.statistics.modelSummaries || []
    },
    modelRecognitionRate() {
      const total = this.modelSummaries.reduce((sum, item) => sum + Number(item.soldQuantity || 0), 0)
      const recognized = this.modelSummaries
        .filter(item => item.recognized)
        .reduce((sum, item) => sum + Number(item.soldQuantity || 0), 0)
      return total ? ((recognized / total) * 100).toFixed(1) : '0.0'
    },
    averageItemsPerOrder() {
      const orders = Number(this.statistics.totalOrderCount || 0)
      return orders ? (Number(this.statistics.totalItemCount || 0) / orders).toFixed(2) : '0.00'
    }
  },
  created() {
    this.loadShops()
    this.loadStatistics()
  },
  mounted() {
    window.addEventListener('resize', this.resizeCharts)
  },
  beforeDestroy() {
    window.removeEventListener('resize', this.resizeCharts)
    this.charts.forEach(chart => chart.dispose())
  },
  methods: {
    createDefaultFilters() {
      return {
        dateRange: [
          dayjs().subtract(29, 'day').startOf('day').format('YYYY-MM-DD HH:mm:ss'),
          dayjs().endOf('day').format('YYYY-MM-DD HH:mm:ss')
        ],
        shopId: '',
        platform: '',
        currency: '',
        topLimit: 10,
        modelTopLimit: 10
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
    async loadStatistics() {
      if (!this.filters.dateRange || this.filters.dateRange.length !== 2) {
        this.$message.warning('请选择统计时间')
        return
      }

      this.loading = true
      this.selectedModelName = ''
      this.modelDetailRows = []
      try {
        const response = await getSalesStatistics(this.createStatisticsPayload())
        this.statistics = response && response.data ? response.data : emptyStatistics()
      } catch (error) {
        this.statistics = emptyStatistics()
      } finally {
        this.loading = false
        this.$nextTick(this.renderCharts)
      }
    },
    resetFilters() {
      this.filters = this.createDefaultFilters()
      this.loadStatistics()
    },
    createStatisticsPayload() {
      const payload = {
        startTime: this.filters.dateRange[0],
        endTime: this.filters.dateRange[1],
        topLimit: this.filters.topLimit
      }
      if (this.filters.shopId) payload.shopId = this.filters.shopId
      if (this.filters.platform) payload.platform = this.filters.platform
      if (this.filters.currency) payload.currency = this.filters.currency
      return payload
    },
    async openModelDetails(row) {
      if (!row || !row.modelName || this.modelDetailLoading) return
      this.modelDetailLoading = true
      try {
        const response = await getSalesModelDetails({
          ...this.createStatisticsPayload(),
          modelName: row.modelName,
          topLimit: 100
        })
        this.selectedModelName = row.modelName
        this.modelDetailRows = response && response.data ? response.data : []
        this.$nextTick(this.renderModelChart)
      } catch (error) {
        this.$message.error('车型规格明细加载失败')
      } finally {
        this.modelDetailLoading = false
      }
    },
    closeModelDetails() {
      this.selectedModelName = ''
      this.modelDetailRows = []
      this.$nextTick(this.renderModelChart)
    },
    getShopName(shopId) {
      const shop = this.shopList.find(item => String(item.shopId) === String(shopId))
      return shop ? shop.shopName : (shopId || '未知店铺')
    },
    formatInteger(value) {
      return Number(value || 0).toLocaleString('zh-CN')
    },
    formatAmount(value) {
      return Number(value || 0).toLocaleString('zh-CN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })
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
      this.renderVolumeChart()
      this.renderAmountChart()
      this.renderModelChart()
      this.renderSkuChart()
    },
    renderVolumeChart() {
      const chart = this.initChart('volumeChart')
      if (!chart) return
      const grouped = {}
      ;(this.statistics.dailyTrend || []).forEach(row => {
        if (!grouped[row.salesDate]) grouped[row.salesDate] = { orders: 0, items: 0 }
        grouped[row.salesDate].orders += Number(row.orderCount || 0)
        grouped[row.salesDate].items += Number(row.itemCount || 0)
      })
      const dates = Object.keys(grouped).sort()
      chart.setOption(this.createChartOption(dates, [
        { name: '订单数', type: 'line', smooth: true, symbolSize: 6, data: dates.map(date => grouped[date].orders) },
        { name: '售出件数', type: 'line', smooth: true, symbolSize: 6, data: dates.map(date => grouped[date].items) }
      ], dates.length === 0))
    },
    renderAmountChart() {
      const chart = this.initChart('amountChart')
      if (!chart) return
      const rows = this.statistics.dailyTrend || []
      const dates = Array.from(new Set(rows.map(row => row.salesDate))).sort()
      const currencies = Array.from(new Set(rows.map(row => row.currency || '未知')))
      const series = currencies.map(currency => ({
        name: currency,
        type: 'line',
        smooth: true,
        symbolSize: 6,
        data: dates.map(date => {
          const row = rows.find(item => item.salesDate === date && (item.currency || '未知') === currency)
          return row ? Number(row.salesAmount || 0) : 0
        })
      }))
      chart.setOption(this.createChartOption(dates, series, dates.length === 0, true))
    },
    createChartOption(dates, series, isEmpty, isAmount) {
      return {
        color: chartColors,
        title: isEmpty ? { text: '暂无数据', left: 'center', top: '42%', textStyle: { color: '#909399', fontSize: 14, fontWeight: 'normal' } } : undefined,
        tooltip: { trigger: 'axis', valueFormatter: isAmount ? value => this.formatAmount(value) : undefined },
        legend: { top: 4, right: 8, itemWidth: 14, textStyle: { color: '#606266' } },
        grid: { left: 16, right: 22, top: 48, bottom: 10, containLabel: true },
        xAxis: {
          type: 'category',
          boundaryGap: false,
          data: dates,
          axisLine: { lineStyle: { color: '#dcdfe6' } },
          axisLabel: { color: '#606266', hideOverlap: true }
        },
        yAxis: {
          type: 'value',
          minInterval: isAmount ? 0 : 1,
          splitLine: { lineStyle: { color: '#ebeef5' } },
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: { color: '#606266' }
        },
        series
      }
    },
    renderModelChart() {
      const chart = this.initChart('modelChart')
      if (!chart) return
      const isDrilldown = Boolean(this.selectedModelName)
      const sourceRows = isDrilldown ? this.modelDetailRows : this.modelSummaries
      const rows = sourceRows.slice(0, Number(this.filters.modelTopLimit || 10)).reverse()
      chart.setOption({
        color: [isDrilldown ? '#16a34a' : '#2563eb'],
        title: rows.length === 0 ? { text: '暂无数据', left: 'center', top: '42%', textStyle: { color: '#909399', fontSize: 14, fontWeight: 'normal' } } : undefined,
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' },
          formatter(params) {
            const row = rows[params[0].dataIndex]
            if (isDrilldown) {
              return `${row.modelSku || '未设置规格号'}<br/>${row.itemName || ''}<br/>售出件数：${row.soldQuantity || 0}<br/>订单数：${row.orderCount || 0}`
            }
            return `${row.modelName}<br/>售出件数：${row.soldQuantity || 0}<br/>订单数：${row.orderCount || 0}<br/>规格数：${row.skuCount || 0}<br/><span style="color:#dcdfe6">点击查看规格明细</span>`
          }
        },
        grid: { left: 18, right: 38, top: 16, bottom: 14, containLabel: true },
        xAxis: {
          type: 'value',
          minInterval: 1,
          splitLine: { lineStyle: { color: '#ebeef5' } },
          axisLine: { show: false },
          axisTick: { show: false }
        },
        yAxis: {
          type: 'category',
          data: rows.map(row => isDrilldown ? (row.modelSku || '未设置规格号') : row.modelName),
          axisLine: { lineStyle: { color: '#dcdfe6' } },
          axisTick: { show: false },
          axisLabel: { width: 140, overflow: 'truncate', color: '#606266' }
        },
        series: [{
          name: '售出件数',
          type: 'bar',
          barMaxWidth: 18,
          data: rows.map(row => ({
            value: Number(row.soldQuantity || 0),
            itemStyle: { color: isDrilldown ? '#16a34a' : (row.recognized ? '#2563eb' : '#d97706') }
          })),
          label: { show: true, position: 'right', color: '#303133' }
        }]
      })
      chart.off('click')
      if (!isDrilldown) {
        chart.on('click', params => this.openModelDetails(rows[params.dataIndex]))
      }
    },
    renderSkuChart() {
      const chart = this.initChart('skuChart')
      if (!chart) return
      const rows = (this.statistics.topSkus || []).slice().reverse()
      chart.setOption({
        color: ['#16a34a'],
        title: rows.length === 0 ? { text: '暂无数据', left: 'center', top: '42%', textStyle: { color: '#909399', fontSize: 14, fontWeight: 'normal' } } : undefined,
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' },
          formatter(params) {
            const row = rows[params[0].dataIndex]
            return `${row.modelSku || '未设置 SKU'}<br/>售出件数：${row.soldQuantity || 0}<br/>订单数：${row.orderCount || 0}`
          }
        },
        grid: { left: 18, right: 32, top: 16, bottom: 14, containLabel: true },
        xAxis: {
          type: 'value',
          minInterval: 1,
          splitLine: { lineStyle: { color: '#ebeef5' } },
          axisLine: { show: false },
          axisTick: { show: false }
        },
        yAxis: {
          type: 'category',
          data: rows.map(row => row.modelSku || '未设置 SKU'),
          axisLine: { lineStyle: { color: '#dcdfe6' } },
          axisTick: { show: false },
          axisLabel: { width: 120, overflow: 'truncate', color: '#606266' }
        },
        series: [{
          name: '售出件数',
          type: 'bar',
          barMaxWidth: 18,
          data: rows.map(row => Number(row.soldQuantity || 0)),
          itemStyle: { barBorderRadius: [0, 3, 3, 0] },
          label: { show: true, position: 'right', color: '#303133' }
        }]
      })
    },
    resizeCharts() {
      this.charts.forEach(chart => chart.resize())
    }
  }
}
</script>

<style lang="less" scoped>
.sales-statistics {
  min-height: 100%;
  padding: 18px;
  color: #303133;
  background: #f4f6f8;
  box-sizing: border-box;
}

.filter-bar,
.chart-panel,
.table-panel {
  min-width: 0;
  border: 1px solid #e4e7ed;
  border-radius: 6px;
  background: #fff;
}

.chart-panel,
.table-panel {
  overflow: hidden;
}

.filter-bar {
  padding: 16px 16px 0;
  margin-bottom: 16px;
}

.filter-bar .el-form-item {
  margin-right: 14px;
  margin-bottom: 16px;
}

.filter-bar .el-date-editor {
  width: 360px;
}

.filter-bar .el-select {
  width: 150px;
}

.filter-bar .el-input-number {
  width: 120px;
}

.filter-actions {
  margin-left: 4px;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 20px;
}

.metric-card {
  min-width: 0;
  padding: 16px 18px;
  border: 1px solid #dbe7fb;
  border-left: 4px solid #2563eb;
  border-radius: 6px;
  background: #fff;
}

.metric-card--green {
  border-color: #d7eadc;
  border-left-color: #16a34a;
}

.metric-card--gold {
  border-color: #f0e1bd;
  border-left-color: #d97706;
}

.metric-card--red {
  border-color: #f0d6d6;
  border-left-color: #dc2626;
}

.metric-label,
.metric-note {
  display: block;
  color: #606266;
  font-size: 13px;
}

.metric-card strong {
  display: block;
  margin: 8px 0 6px;
  font-size: 28px;
  line-height: 32px;
  letter-spacing: 0;
}

.metric-note {
  color: #909399;
  font-size: 12px;
}

.section-heading {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin: 0 0 10px;
}

.section-heading h2,
.panel-heading h3 {
  margin: 0;
  letter-spacing: 0;
}

.section-heading h2 {
  font-size: 18px;
}

.section-heading p {
  margin: 5px 0 0;
  color: #909399;
  font-size: 12px;
}

.chart-grid,
.model-grid,
.detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 14px;
}

.model-grid {
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
}

.model-heading {
  margin-top: 20px;
}

.recognition-rate {
  display: flex;
  align-items: baseline;
  gap: 8px;
  color: #606266;
  font-size: 13px;
}

.recognition-rate strong {
  color: #2563eb;
  font-size: 20px;
  letter-spacing: 0;
}

.unrecognized-model {
  color: #d97706;
  font-weight: 600;
}

.drilldown-table /deep/ .el-table__row {
  cursor: pointer;
}

.drillback-button {
  padding: 0;
}

.panel-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 48px;
  padding: 0 16px;
  border-bottom: 1px solid #ebeef5;
}

.panel-heading h3 {
  font-size: 15px;
}

.panel-heading span {
  color: #909399;
  font-size: 12px;
}

.chart-canvas {
  width: 100%;
  height: 330px;
}

.chart-canvas--ranking {
  height: 330px;
}

.shop-table {
  margin-bottom: 8px;
}

@media (max-width: 1200px) {
  .summary-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .chart-grid,
  .model-grid,
  .detail-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 700px) {
  .sales-statistics {
    padding: 10px;
  }

  .summary-grid {
    grid-template-columns: 1fr;
  }

  .filter-bar .el-date-editor,
  .filter-bar .el-select,
  .filter-bar .el-input-number {
    width: 100%;
  }

  .filter-bar .el-form-item {
    display: block;
    margin-right: 0;
  }
}
</style>
