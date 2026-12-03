<template>
  <div class="task-run-page">
    <div class="page-heading">
      <div>
        <h2>定时任务运行记录</h2>
        <span>默认近 7 天；空跑成功按小时保留心跳，历史保留期由后端配置</span>
      </div>
      <el-button icon="el-icon-refresh" :loading="refreshing" @click="refresh">刷新</el-button>
    </div>

    <div class="summary-strip">
      <div class="summary-item">
        <span>今日记录</span>
        <strong>{{ stats.total || 0 }}</strong>
      </div>
      <div class="summary-item success">
        <span>成功</span>
        <strong>{{ stats.success || 0 }}</strong>
      </div>
      <div class="summary-item partial">
        <span>部分异常</span>
        <strong>{{ stats.partial || 0 }}</strong>
      </div>
      <div class="summary-item failed">
        <span>失败 / 中断</span>
        <strong>{{ (stats.failed || 0) + (stats.interrupted || 0) }}</strong>
      </div>
      <div class="summary-item running">
        <span>运行中</span>
        <strong>{{ stats.running || 0 }}</strong>
      </div>
      <div class="summary-item processed">
        <span>今日处理</span>
        <strong>{{ formatNumber(stats.processed || 0) }}</strong>
      </div>
    </div>

    <el-alert
      v-if="criticalTasks.length"
      class="health-alert"
      type="error"
      :closable="false"
      show-icon
    >
      <template slot="title">
        {{ criticalTasks.length }} 个任务已连续失败至少 3 次：
        {{ criticalTasks.map(item => item.taskName).join('、') }}
      </template>
    </el-alert>

    <div class="health-panel">
      <div class="section-heading">
        <div>
          <strong>任务健康概览</strong>
          <span>基于每个任务最近 20 次运行计算</span>
        </div>
        <span class="health-summary">
          正常 {{ healthyTaskCount }} · 异常 {{ unhealthyTasks.length }}
        </span>
      </div>
      <el-table
        :data="taskHealth"
        size="small"
        row-key="taskCode"
        empty-text="任务运行后会生成健康数据"
        :row-class-name="healthRowClass"
      >
        <el-table-column label="健康状态" width="104">
          <template slot-scope="scope">
            <el-tag size="mini" :type="healthType(scope.row.healthStatus)">
              {{ healthLabel(scope.row.healthStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="任务" min-width="200">
          <template slot-scope="scope">
            <button class="task-filter-link" @click="filterByTask(scope.row)">
              {{ scope.row.taskName || scope.row.taskCode }}
            </button>
            <div class="task-code">{{ scope.row.taskCode }}</div>
          </template>
        </el-table-column>
        <el-table-column label="最近状态" width="100">
          <template slot-scope="scope">
            <el-tooltip
              :disabled="!scope.row.lastError"
              :content="firstLine(scope.row.lastError)"
              placement="top"
            >
              <span :class="['latest-status', { abnormal: isFailureStatus(scope.row.lastStatus) }]">
                {{ statusLabel(scope.row.lastStatus) }}
              </span>
            </el-tooltip>
          </template>
        </el-table-column>
        <el-table-column label="最近运行" width="162">
          <template slot-scope="scope">{{ formatDate(scope.row.lastStartTime) }}</template>
        </el-table-column>
        <el-table-column label="最后成功" width="162">
          <template slot-scope="scope">{{ formatDate(scope.row.lastSuccessTime) }}</template>
        </el-table-column>
        <el-table-column label="连续失败" width="88" align="right">
          <template slot-scope="scope">
            <strong v-if="scope.row.consecutiveFailures" class="failure-count">
              {{ scope.row.consecutiveFailures }} 次
            </strong>
            <span v-else>0</span>
          </template>
        </el-table-column>
        <el-table-column label="近期成功率" width="104" align="right">
          <template slot-scope="scope">
            <span :class="{ 'low-rate': scope.row.recentSuccessRate < 80 }">
              {{ scope.row.recentSuccessRate.toFixed(1) }}%
            </span>
          </template>
        </el-table-column>
        <el-table-column label="平均耗时" width="100" align="right">
          <template slot-scope="scope">{{ formatDuration(scope.row.recentAverageDurationMs) }}</template>
        </el-table-column>
        <el-table-column label="最近处理" width="88" align="right">
          <template slot-scope="scope">
            {{ scope.row.lastProcessedCount == null ? '—' : formatNumber(scope.row.lastProcessedCount) }}
          </template>
        </el-table-column>
      </el-table>
    </div>

    <div class="filter-bar">
      <el-input
        v-model.trim="filters.keyword"
        class="keyword-input"
        clearable
        prefix-icon="el-icon-search"
        placeholder="搜索任务或错误"
        @keyup.enter.native="search"
        @clear="search"
      />
      <el-select v-model="filters.taskCode" clearable filterable placeholder="全部任务" @change="search">
        <el-option
          v-for="item in taskOptions"
          :key="item.taskCode"
          :label="item.taskName"
          :value="item.taskCode"
        />
      </el-select>
      <el-select v-model="filters.status" clearable placeholder="全部状态" @change="search">
        <el-option label="运行中" value="RUNNING" />
        <el-option label="成功" value="SUCCESS" />
        <el-option label="部分异常" value="PARTIAL" />
        <el-option label="失败" value="FAILED" />
        <el-option label="已中断" value="INTERRUPTED" />
      </el-select>
      <el-date-picker
        v-model="filters.dateRange"
        type="datetimerange"
        range-separator="至"
        start-placeholder="开始时间"
        end-placeholder="结束时间"
        value-format="yyyy-MM-dd HH:mm:ss"
        @change="search"
      />
      <el-button type="primary" icon="el-icon-search" @click="search">查询</el-button>
      <el-button @click="resetFilters">重置</el-button>
    </div>

    <el-table
      v-loading="loading"
      :data="records"
      row-key="id"
      class="run-table"
      empty-text="暂无运行记录"
    >
      <el-table-column type="expand" width="44">
        <template slot-scope="scope">
          <div v-if="scope.row.errorMessage" class="error-detail">
            <div class="error-title"><i class="el-icon-warning-outline" /> 错误详情</div>
            <pre>{{ scope.row.errorMessage }}</pre>
          </div>
          <div v-else class="no-error">本次运行没有错误详情</div>
        </template>
      </el-table-column>
      <el-table-column label="任务" min-width="210">
        <template slot-scope="scope">
          <div class="task-name">{{ scope.row.taskName || scope.row.taskCode || '-' }}</div>
          <div class="task-code">{{ scope.row.taskCode || '-' }}</div>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="108">
        <template slot-scope="scope">
          <el-tag size="small" :type="statusType(scope.row.status)">
            {{ statusLabel(scope.row.status) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="开始时间" width="168">
        <template slot-scope="scope">{{ formatDate(scope.row.executeTime) }}</template>
      </el-table-column>
      <el-table-column label="结束时间" width="168">
        <template slot-scope="scope">{{ scope.row.endTime ? formatDate(scope.row.endTime) : '—' }}</template>
      </el-table-column>
      <el-table-column label="耗时" width="100" align="right">
        <template slot-scope="scope">{{ formatDuration(scope.row.durationMs) }}</template>
      </el-table-column>
      <el-table-column label="处理数量" width="100" align="right">
        <template slot-scope="scope">
          <strong v-if="scope.row.processedCount != null">{{ formatNumber(scope.row.processedCount) }}</strong>
          <span v-else class="muted">—</span>
        </template>
      </el-table-column>
      <el-table-column label="成功 / 失败" width="120" align="right">
        <template slot-scope="scope">
          <span v-if="scope.row.successCount != null" class="count-pair">
            <em>{{ scope.row.successCount }}</em> / <b>{{ scope.row.failureCount || 0 }}</b>
          </span>
          <span v-else class="muted">—</span>
        </template>
      </el-table-column>
      <el-table-column label="错误" min-width="180" show-overflow-tooltip>
        <template slot-scope="scope">
          <span v-if="scope.row.errorMessage" class="error-summary">{{ firstLine(scope.row.errorMessage) }}</span>
          <span v-else class="muted">—</span>
        </template>
      </el-table-column>
    </el-table>

    <div class="pagination-bar">
      <el-pagination
        background
        :current-page="pagination.currentPage"
        :page-size="pagination.pageSize"
        :page-sizes="[20, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper"
        :total="pagination.total"
        @size-change="changePageSize"
        @current-change="changePage"
      />
    </div>
  </div>
</template>

<script>
import dayjs from 'dayjs'
import { getTaskHealth, getTaskOptions, getTaskRunList, getTaskRunStats } from '@/api/taskRun'

const recentDateRange = () => [
  dayjs().subtract(6, 'day').startOf('day').format('YYYY-MM-DD HH:mm:ss'),
  dayjs().endOf('day').format('YYYY-MM-DD HH:mm:ss')
]

export default {
  name: 'TaskRunList',
  data() {
    return {
      loading: false,
      refreshing: false,
      records: [],
      taskHealth: [],
      taskOptions: [],
      stats: {},
      timer: null,
      filters: {
        keyword: '',
        taskCode: '',
        status: '',
        dateRange: recentDateRange()
      },
      pagination: {
        currentPage: 1,
        pageSize: 20,
        total: 0
      }
    }
  },
  created() {
    this.refresh(true)
    this.timer = window.setInterval(() => this.refresh(false), 15000)
  },
  beforeDestroy() {
    if (this.timer) window.clearInterval(this.timer)
  },
  computed: {
    criticalTasks() {
      return this.taskHealth.filter(item => item.healthStatus === 'CRITICAL')
    },
    unhealthyTasks() {
      return this.taskHealth.filter(item => ['CRITICAL', 'WARNING'].includes(item.healthStatus))
    },
    healthyTaskCount() {
      return this.taskHealth.filter(item => ['HEALTHY', 'RUNNING'].includes(item.healthStatus)).length
    }
  },
  methods: {
    async refresh(showLoading = true) {
      if (showLoading) this.refreshing = true
      try {
        await Promise.all([
          this.loadRecords(showLoading), this.loadStats(), this.loadOptions(), this.loadHealth()
        ])
      } catch (error) {
        if (showLoading) this.$message.error('运行记录加载失败')
      } finally {
        this.refreshing = false
      }
    },
    async loadRecords(showLoading) {
      if (showLoading) this.loading = true
      try {
        const range = this.filters.dateRange || []
        const res = await getTaskRunList({
          keyword: this.filters.keyword || undefined,
          taskCode: this.filters.taskCode || undefined,
          status: this.filters.status || undefined,
          startTime: range[0] || undefined,
          endTime: range[1] || undefined,
          currentPage: this.pagination.currentPage,
          pageSize: this.pagination.pageSize
        })
        const page = res.data || {}
        this.records = page.records || []
        this.pagination.total = Number(page.total || 0)
      } finally {
        this.loading = false
      }
    },
    async loadStats() {
      const res = await getTaskRunStats()
      this.stats = res.data || {}
    },
    async loadOptions() {
      const res = await getTaskOptions()
      this.taskOptions = (res.data || []).map(item => ({
        taskCode: item.taskCode || item.TASKCODE || item.taskcode,
        taskName: item.taskName || item.TASKNAME || item.taskname || item.taskCode
      })).filter(item => item.taskCode)
    },
    async loadHealth() {
      const res = await getTaskHealth()
      this.taskHealth = res.data || []
    },
    search() {
      this.pagination.currentPage = 1
      this.refresh(true)
    },
    resetFilters() {
      this.filters = { keyword: '', taskCode: '', status: '', dateRange: recentDateRange() }
      this.search()
    },
    changePage(page) {
      this.pagination.currentPage = page
      this.loadRecords(true)
    },
    changePageSize(size) {
      this.pagination.pageSize = size
      this.pagination.currentPage = 1
      this.loadRecords(true)
    },
    filterByTask(task) {
      this.filters.taskCode = task.taskCode
      this.filters.status = ''
      this.search()
      this.$nextTick(() => {
        const target = this.$el.querySelector('.filter-bar')
        if (target && target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    },
    statusLabel(status) {
      return {
        RUNNING: '运行中', SUCCESS: '成功', PARTIAL: '部分异常',
        FAILED: '失败', INTERRUPTED: '已中断'
      }[status] || status || '未知'
    },
    statusType(status) {
      return {
        RUNNING: '', SUCCESS: 'success', PARTIAL: 'warning',
        FAILED: 'danger', INTERRUPTED: 'info'
      }[status] || 'info'
    },
    healthLabel(status) {
      return { CRITICAL: '严重', WARNING: '异常', RUNNING: '运行中', HEALTHY: '正常' }[status] || '未知'
    },
    healthType(status) {
      return { CRITICAL: 'danger', WARNING: 'warning', RUNNING: '', HEALTHY: 'success' }[status] || 'info'
    },
    isFailureStatus(status) {
      return ['FAILED', 'PARTIAL', 'INTERRUPTED'].includes(status)
    },
    healthRowClass({ row }) {
      return `health-row-${String(row.healthStatus || '').toLowerCase()}`
    },
    formatDate(value) {
      return value ? dayjs(value).format('YYYY-MM-DD HH:mm:ss') : '—'
    },
    formatDuration(ms) {
      if (ms == null) return '—'
      if (ms < 1000) return `${ms} ms`
      if (ms < 60000) return `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)} 秒`
      const minutes = Math.floor(ms / 60000)
      const seconds = Math.floor((ms % 60000) / 1000)
      return `${minutes}分 ${seconds}秒`
    },
    formatNumber(value) {
      return Number(value || 0).toLocaleString()
    },
    firstLine(value) {
      return String(value || '').split(/\r?\n/)[0]
    }
  }
}
</script>

<style lang="less" scoped>
.task-run-page {
  min-height: calc(100vh - 120px);
  padding: 24px;
  color: #263238;
  background: #f4f6f8;
}

.page-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 18px;
}

.page-heading h2 {
  margin: 0 0 5px;
  font-size: 22px;
  font-weight: 600;
}

.page-heading span { color: #7b8794; font-size: 13px; }

.summary-strip {
  display: grid;
  grid-template-columns: repeat(6, minmax(110px, 1fr));
  margin-bottom: 16px;
  overflow: hidden;
  background: #fff;
  border: 1px solid #dfe4e8;
  border-radius: 6px;
}

.summary-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 68px;
  padding: 0 18px;
  border-right: 1px solid #edf0f2;
}

.summary-item:last-child { border-right: 0; }
.summary-item span { color: #66727d; font-size: 12px; }
.summary-item strong { font-size: 23px; font-weight: 600; }
.summary-item.success strong { color: #2f855a; }
.summary-item.partial strong { color: #d48806; }
.summary-item.failed strong { color: #c2413b; }
.summary-item.running strong { color: #1677a5; }
.summary-item.processed strong { color: #6941c6; }

.health-alert { margin-bottom: 12px; }

.health-panel {
  margin-bottom: 16px;
  overflow: hidden;
  background: #fff;
  border: 1px solid #dfe4e8;
  border-radius: 6px;
}

.section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 48px;
  padding: 0 16px;
  border-bottom: 1px solid #edf0f2;
}

.section-heading strong { margin-right: 10px; color: #263238; font-size: 15px; }
.section-heading span { color: #87929c; font-size: 12px; }
.health-summary { color: #5f6c76 !important; }
.task-filter-link {
  padding: 0;
  color: #1677a5;
  font: inherit;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  background: none;
  border: 0;
}
.task-filter-link:hover { color: #409eff; text-decoration: underline; }
.latest-status.abnormal, .failure-count, .low-rate { color: #c2413b; font-weight: 600; }
/deep/ .health-row-critical td { background: #fff5f4; }
/deep/ .health-row-warning td { background: #fffbeb; }

.filter-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px;
  background: #fff;
  border: 1px solid #dfe4e8;
  border-bottom: 0;
  border-radius: 6px 6px 0 0;
}

.keyword-input { width: 230px; }
.filter-bar .el-select { width: 180px; }
.run-table { width: 100%; border: 1px solid #dfe4e8; }
.task-name { color: #263238; font-weight: 600; }
.task-code { margin-top: 4px; color: #8b96a0; font-size: 11px; }
.muted { color: #a0a9b1; }
.count-pair em { color: #2f855a; font-style: normal; font-weight: 600; }
.count-pair b { color: #c2413b; }
.error-summary { color: #c2413b; }
.error-detail { margin: 4px 20px 12px 48px; }
.error-title { margin-bottom: 8px; color: #c2413b; font-weight: 600; }
.error-detail pre {
  max-height: 320px;
  margin: 0;
  padding: 14px;
  overflow: auto;
  color: #7f1d1d;
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  line-height: 19px;
  white-space: pre-wrap;
  word-break: break-word;
  background: #fff7f6;
  border: 1px solid #ffd5d2;
  border-radius: 5px;
}
.no-error { padding: 8px 48px; color: #9aa4ad; }
.pagination-bar { display: flex; justify-content: flex-end; padding-top: 16px; }

@media (max-width: 1200px) {
  .summary-strip { grid-template-columns: repeat(3, 1fr); }
  .summary-item:nth-child(3) { border-right: 0; }
  .filter-bar { flex-wrap: wrap; }
}

@media (max-width: 760px) {
  .task-run-page { padding: 14px; }
  .summary-strip { grid-template-columns: repeat(2, 1fr); }
  .summary-item:nth-child(3) { border-right: 1px solid #edf0f2; }
  .summary-item:nth-child(2n) { border-right: 0; }
  .keyword-input, .filter-bar .el-select, .filter-bar .el-date-editor { width: 100%; }
  .pagination-bar { overflow-x: auto; justify-content: flex-start; }
  .health-panel { overflow-x: auto; }
  .health-panel .el-table { min-width: 1050px; }
}
</style>
