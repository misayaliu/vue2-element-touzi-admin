<template>
  <div class="monitor-page" v-loading="loading && !snapshot">
    <div class="page-heading">
      <div>
        <h2>系统监控</h2>
        <span>
          进程内接口指标，重启后清零；{{ minutes }} 分钟窗口
          <template v-if="generatedAt"> · 更新于 {{ dateTime(generatedAt) }}</template>
        </span>
      </div>
      <div class="heading-actions">
        <el-switch v-model="autoRefresh" active-text="自动刷新" />
        <el-button icon="el-icon-refresh" :loading="loading" @click="load">刷新</el-button>
      </div>
    </div>

    <el-alert
      v-if="error"
      class="monitor-alert"
      type="error"
      :title="error"
      :closable="false"
      show-icon
    />

    <div class="summary-strip">
      <div class="summary-item" :class="app.ready ? 'ok' : 'bad'">
        <span>服务状态</span>
        <strong>{{ app.ready ? '正常' : '未就绪' }}</strong>
        <small>已运行 {{ duration(app.uptimeSeconds) }} · v{{ app.version }}</small>
      </div>
      <div class="summary-item" :class="database.reachable ? 'ok' : 'bad'">
        <span>数据库</span>
        <strong>{{ database.reachable ? (database.latencyMs || 0) + ' ms' : '不可达' }}</strong>
        <small>
          连接 {{ pool.active || 0 }}/{{ pool.total || 0 }} · 等待 {{ pool.waiting || 0 }}
        </small>
      </div>
      <div class="summary-item" :class="api.serverErrors ? 'warn' : 'ok'">
        <span>接口错误（{{ minutes }}m）</span>
        <strong>{{ api.serverErrors || 0 }} 个 5xx</strong>
        <small>{{ api.clientErrors || 0 }} 个 4xx · {{ percent(api.errorRate) }} 错误率</small>
      </div>
      <div class="summary-item">
        <span>CPU / 内存</span>
        <strong>{{ percent(server.systemCpuLoad) }}</strong>
        <small>进程 {{ percent(server.processCpuLoad) }} · 内存 {{ memoryUsedPercent }}</small>
      </div>
    </div>

    <section class="panel">
      <div class="panel-heading">
        <strong>接口请求与错误趋势</strong>
        <span>按分钟聚合，蓝线为请求量，红线为错误数（4xx + 5xx）</span>
      </div>
      <div ref="trend" class="trend-chart" />
    </section>

    <div class="panel-grid">
      <section class="panel">
        <div class="panel-heading">
          <strong>数据库</strong>
          <span>{{ database.reachable ? 'MySQL 只读指标' : '无法连接' }}</span>
        </div>
        <dl class="kv">
          <dt>库大小</dt>
          <dd>{{ bytes(database.sizeBytes) }} · {{ database.tableCount || 0 }} 张表</dd>
          <dt>MySQL</dt>
          <dd>{{ mysql.version || '-' }} · 运行 {{ duration(mysql.uptimeSeconds) }}</dd>
          <dt>连接</dt>
          <dd>{{ mysql.threadsConnected || 0 }} 已连接 / {{ mysql.threadsRunning || 0 }} 执行中 · 上限 {{ mysql.maxConnections || '-' }}</dd>
          <dt>平均 QPS</dt>
          <dd>{{ mysql.avgQps == null ? '-' : mysql.avgQps }}</dd>
          <dt>慢查询 / 中断连接</dt>
          <dd>{{ mysql.slowQueries == null ? '-' : mysql.slowQueries }} / {{ mysql.abortedConnects == null ? '-' : mysql.abortedConnects }}</dd>
          <dt>锁等待 / 长事务</dt>
          <dd>{{ database.lockWaits == null ? '-' : database.lockWaits }} / {{ database.longTransactions == null ? '-' : database.longTransactions }}</dd>
        </dl>
        <el-table :data="database.topTables || []" size="mini" empty-text="暂无数据">
          <el-table-column prop="table" label="最大的表" min-width="170" show-overflow-tooltip />
          <el-table-column label="行数（估算）" width="110" align="right">
            <template slot-scope="scope">{{ number(scope.row.rows) }}</template>
          </el-table-column>
          <el-table-column label="大小" width="90" align="right">
            <template slot-scope="scope">{{ bytes(scope.row.bytes) }}</template>
          </el-table-column>
        </el-table>
      </section>

      <section class="panel">
        <div class="panel-heading">
          <strong>服务器与 JVM</strong>
          <span>{{ app.osName }} · PID {{ app.pid }}</span>
        </div>
        <div class="meter">
          <div class="meter-label"><span>堆内存</span><span>{{ bytes(jvm.heapUsed) }} / {{ bytes(jvm.heapMax) }}</span></div>
          <el-progress :percentage="heapPercent" :stroke-width="8" :show-text="false" />
        </div>
        <div class="meter" v-for="disk in server.disks || []" :key="disk.path">
          <div class="meter-label">
            <span>磁盘 {{ disk.path }}</span>
            <span>{{ bytes(disk.used) }} / {{ bytes(disk.total) }}（{{ percent(disk.usedRatio) }}）</span>
          </div>
          <el-progress
            :percentage="percentNumber(disk.usedRatio)"
            :stroke-width="8"
            :show-text="false"
            :color="disk.usedRatio > 0.85 ? '#e5484d' : '#3b82f6'"
          />
        </div>
        <dl class="kv">
          <dt>CPU 核数</dt>
          <dd>{{ server.cpuCores || '-' }} 核 · 系统负载 {{ server.systemLoadAverage == null ? '-' : server.systemLoadAverage }}</dd>
          <dt>物理内存</dt>
          <dd>{{ bytes(server.memoryFree) }} 可用 / {{ bytes(server.memoryTotal) }}</dd>
          <dt>线程</dt>
          <dd>{{ jvm.threadCount || 0 }} 当前 / {{ jvm.peakThreadCount || 0 }} 峰值</dd>
          <dt>GC</dt>
          <dd>{{ jvm.gcCount || 0 }} 次 · {{ jvm.gcTimeMs || 0 }} ms</dd>
          <dt>类加载</dt>
          <dd>{{ number(jvm.loadedClasses) }} · {{ app.javaVersion }}</dd>
        </dl>
      </section>
    </div>

    <div class="panel-grid">
      <section class="panel">
        <div class="panel-heading">
          <strong>错误最多的接口</strong>
          <span>5xx 排行（前 10）</span>
        </div>
        <el-table :data="api.topServerErrorPaths || []" size="mini" empty-text="窗口内没有 5xx">
          <el-table-column prop="method" label="方法" width="70" />
          <el-table-column prop="path" label="路径" min-width="200" show-overflow-tooltip />
          <el-table-column prop="count" label="次数" width="70" align="right" />
          <el-table-column label="最后" width="150">
            <template slot-scope="scope">
              {{ scope.row.lastStatus }} · {{ dateTime(scope.row.lastAt) }}
            </template>
          </el-table-column>
        </el-table>
      </section>

      <section class="panel">
        <div class="panel-heading">
          <strong>任务与租户</strong>
          <span>近 24 小时</span>
        </div>
        <dl class="kv">
          <dt>任务运行</dt>
          <dd>{{ tasks.runs || 0 }} 次 · 失败 {{ tasks.failed || 0 }} 次</dd>
          <dt>租户</dt>
          <dd>{{ tenants.total || 0 }} 个 · 授权 {{ licenseSummary }}</dd>
          <dt>套餐分布</dt>
          <dd>{{ planSummary }}</dd>
        </dl>
        <el-table :data="tasks.lastFailures || []" size="mini" empty-text="近 24 小时没有失败任务">
          <el-table-column prop="taskName" label="任务" min-width="150" show-overflow-tooltip />
          <el-table-column prop="status" label="状态" width="100">
            <template slot-scope="scope">
              <el-tag size="mini" type="danger">{{ scope.row.status }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="时间" width="150">
            <template slot-scope="scope">{{ dateTime(scope.row.executeTime) }}</template>
          </el-table-column>
        </el-table>
      </section>
    </div>

    <section class="panel">
      <div class="panel-heading">
        <strong>最近错误</strong>
        <span>窗口内最新的 20 条 5xx</span>
      </div>
      <el-table :data="api.recentErrors || []" size="mini" empty-text="窗口内没有 5xx">
        <el-table-column label="时间" width="165">
          <template slot-scope="scope">{{ dateTime(scope.row.at) }}</template>
        </el-table-column>
        <el-table-column prop="method" label="方法" width="70" />
        <el-table-column prop="path" label="路径" min-width="190" show-overflow-tooltip />
        <el-table-column prop="status" label="状态" width="70" />
        <el-table-column label="耗时" width="80" align="right">
          <template slot-scope="scope">{{ scope.row.durationMs }} ms</template>
        </el-table-column>
        <el-table-column label="异常" min-width="260" show-overflow-tooltip>
          <template slot-scope="scope">
            <span class="error-text">{{ scope.row.message || scope.row.exception || '-' }}</span>
          </template>
        </el-table-column>
      </el-table>
    </section>
  </div>
</template>

<script>
import echarts from 'echarts'
import { getMonitorOverview } from '@/api/monitor'

const REFRESH_MS = 30000

export default {
  name: 'PlatformMonitor',
  data() {
    return {
      loading: false,
      error: '',
      autoRefresh: true,
      minutes: 60,
      snapshot: null,
      timer: null,
      chart: null
    }
  },
  computed: {
    app() { return (this.snapshot && this.snapshot.app) || {} },
    jvm() { return (this.snapshot && this.snapshot.jvm) || {} },
    server() { return (this.snapshot && this.snapshot.server) || {} },
    database() { return (this.snapshot && this.snapshot.database) || {} },
    pool() { return this.database.pool || {} },
    mysql() { return this.database.mysql || {} },
    api() { return (this.snapshot && this.snapshot.api) || {} },
    tasks() { return (this.snapshot && this.snapshot.tasks) || {} },
    tenants() { return (this.snapshot && this.snapshot.tenants) || {} },
    generatedAt() { return this.snapshot && this.snapshot.generatedAt },
    heapPercent() {
      const max = this.jvm.heapMax || 0
      return max > 0 ? Math.min(100, Math.round((this.jvm.heapUsed / max) * 100)) : 0
    },
    memoryUsedPercent() {
      const total = this.server.memoryTotal || 0
      if (!total) return '-'
      return this.percent((total - (this.server.memoryFree || 0)) / total)
    },
    licenseSummary() {
      const licenses = this.tenants.licenses || {}
      const parts = Object.keys(licenses).map(key => `${key} ${licenses[key]}`)
      return parts.length ? parts.join(' / ') : '-'
    },
    planSummary() {
      const plans = this.tenants.plans || {}
      const parts = Object.keys(plans).map(key => `${key} ${plans[key]}`)
      return parts.length ? parts.join(' · ') : '-'
    }
  },
  watch: {
    autoRefresh(value) {
      if (value) this.startTimer()
      else this.stopTimer()
    }
  },
  mounted() {
    this.load()
    this.startTimer()
    window.addEventListener('resize', this.resizeChart)
  },
  beforeDestroy() {
    this.stopTimer()
    window.removeEventListener('resize', this.resizeChart)
    if (this.chart) {
      this.chart.dispose()
      this.chart = null
    }
  },
  methods: {
    load() {
      this.loading = true
      this.error = ''
      getMonitorOverview({ minutes: this.minutes })
        .then(res => {
          this.snapshot = res.data || {}
          this.$nextTick(this.renderChart)
        })
        .catch(err => {
          this.error = (err && err.message) || '读取监控数据失败'
        })
        .finally(() => {
          this.loading = false
        })
    },
    startTimer() {
      this.stopTimer()
      this.timer = setInterval(() => {
        if (!document.hidden) this.load()
      }, REFRESH_MS)
    },
    stopTimer() {
      if (this.timer) {
        clearInterval(this.timer)
        this.timer = null
      }
    },
    renderChart() {
      const series = this.api.series || []
      if (!this.$refs.trend) return
      if (!this.chart) this.chart = echarts.init(this.$refs.trend)
      this.chart.setOption({
        grid: { left: 46, right: 46, top: 34, bottom: 26 },
        tooltip: { trigger: 'axis' },
        legend: { data: ['请求', '错误'], right: 0, top: 0, itemWidth: 12, itemHeight: 8 },
        xAxis: {
          type: 'category',
          boundaryGap: false,
          data: series.map(point => this.timeLabel(point.minute))
        },
        yAxis: [
          { type: 'value', name: '请求', splitLine: { lineStyle: { color: '#eef1f6' } } },
          { type: 'value', name: '错误', splitLine: { show: false } }
        ],
        series: [
          {
            name: '请求',
            type: 'line',
            smooth: true,
            showSymbol: false,
            data: series.map(point => point.total),
            areaStyle: { opacity: 0.08 }
          },
          {
            name: '错误',
            type: 'line',
            smooth: true,
            showSymbol: false,
            yAxisIndex: 1,
            itemStyle: { color: '#e5484d' },
            lineStyle: { color: '#e5484d' },
            data: series.map(point => point.errors)
          }
        ]
      }, true)
    },
    resizeChart() {
      if (this.chart) this.chart.resize()
    },
    timeLabel(minute) {
      if (!minute) return ''
      const date = new Date(minute * 60000)
      return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
    },
    dateTime(value) {
      if (!value) return '-'
      const date = new Date(value)
      const pad = number => String(number).padStart(2, '0')
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    },
    duration(seconds) {
      if (seconds == null) return '-'
      const total = Math.max(0, Math.floor(seconds))
      const days = Math.floor(total / 86400)
      const hours = Math.floor((total % 86400) / 3600)
      const minutes = Math.floor((total % 3600) / 60)
      if (days) return `${days} 天 ${hours} 小时`
      if (hours) return `${hours} 小时 ${minutes} 分`
      if (minutes) return `${minutes} 分`
      return `${total} 秒`
    },
    bytes(value) {
      if (value == null) return '-'
      const units = ['B', 'KB', 'MB', 'GB', 'TB']
      let size = Number(value)
      let unit = 0
      while (size >= 1024 && unit < units.length - 1) {
        size /= 1024
        unit++
      }
      return `${size.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`
    },
    number(value) {
      if (value == null) return '-'
      return Number(value).toLocaleString()
    },
    percent(value) {
      if (value == null || Number.isNaN(Number(value))) return '-'
      return `${(Number(value) * 100).toFixed(1)}%`
    },
    percentNumber(value) {
      if (value == null) return 0
      return Math.min(100, Math.max(0, Math.round(Number(value) * 100)))
    }
  }
}
</script>

<style scoped>
.monitor-page { padding-block: 22px 40px; }
.page-heading { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; }
.page-heading h2 { margin: 0 0 6px; font-size: clamp(22px, 2.6vw, 30px); }
.page-heading span { color: var(--erp-muted, #7b8794); font-size: 13px; }
.heading-actions { display: flex; align-items: center; gap: 14px; }
.monitor-alert { margin-top: 14px; }

.summary-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-top: 16px; }
.summary-item { padding: 13px 15px; border: 1px solid var(--erp-line, #e5e9f0); border-radius: var(--erp-radius, 10px); background: var(--erp-surface, #fff); }
.summary-item span { display: block; color: var(--erp-muted, #7b8794); font-size: 12px; }
.summary-item strong { display: block; margin: 6px 0 4px; font-size: 20px; }
.summary-item small { color: var(--erp-muted, #7b8794); font-size: 12px; }
.summary-item.ok strong { color: #1a7f37; }
.summary-item.warn strong { color: #b45309; }
.summary-item.bad strong { color: #e5484d; }

.panel { margin-top: 14px; padding: 16px 18px; border: 1px solid var(--erp-line, #e5e9f0); border-radius: var(--erp-radius, 10px); background: var(--erp-surface, #fff); }
.panel-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.panel-heading { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
.panel-heading strong { font-size: 15px; }
.panel-heading span { color: var(--erp-muted, #7b8794); font-size: 12px; }
.trend-chart { height: 260px; }

.kv { display: grid; grid-template-columns: 120px 1fr; gap: 8px 12px; margin: 0 0 12px; font-size: 13px; }
.kv dt { color: var(--erp-muted, #7b8794); }
.kv dd { margin: 0; }

.meter { margin-bottom: 12px; }
.meter-label { display: flex; justify-content: space-between; margin-bottom: 5px; color: var(--erp-muted, #7b8794); font-size: 12px; }
.error-text { color: #b42318; }
@media (max-width: 1100px) {
  .summary-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .panel-grid { grid-template-columns: 1fr; }
}
</style>
