<template>
  <section v-loading="loading" class="applications-panel" aria-label="仓库入驻申请">
    <div class="applications-toolbar">
      <div><h3>仓库入驻申请</h3><p>核对仓库资料。通过后开通仓库租户和负责人账号。</p></div>
      <el-select v-model="state" clearable size="small" placeholder="全部状态" aria-label="筛选申请状态" @change="goPage(1)">
        <el-option v-for="(label, key) in states" :key="key" :label="label" :value="key" />
      </el-select>
    </div>
    <el-alert v-if="loadFailed" type="error" title="入驻申请加载失败" :closable="false">
      <el-button type="text" size="small" @click="load">重试</el-button>
    </el-alert>
    <el-table v-else :data="rows" row-key="id" empty-text="没有符合条件的仓库申请">
      <el-table-column label="仓库" min-width="155"><template slot-scope="{ row }"><strong>{{ row.name }}</strong></template></el-table-column>
      <el-table-column prop="region" label="城市" min-width="105" />
      <el-table-column prop="adminName" label="负责人" min-width="95" />
      <el-table-column label="状态" width="95"><template slot-scope="{ row }"><el-tag size="mini" effect="plain" :type="tags[row.state]">{{ states[row.state] }}</el-tag></template></el-table-column>
      <el-table-column label="提交时间" min-width="150"><template slot-scope="{ row }">{{ format(row.submittedAt) }}</template></el-table-column>
      <el-table-column label="操作" width="95"><template slot-scope="{ row }">
        <el-button type="text" @click="open(row)">{{ row.state === 'PENDING' ? '审核' : '查看' }}</el-button>
      </template></el-table-column>
    </el-table>
    <el-pagination v-if="total > pageSize" :current-page="page" :page-size="pageSize" :total="total" layout="prev, pager, next" @current-change="goPage" />

    <el-dialog :visible.sync="visible" :title="selected && selected.state === 'PENDING' ? '审核仓库入驻' : '仓库申请详情'"
      width="min(620px, 94vw)" append-to-body :close-on-click-modal="!saving" :show-close="!saving" :close-on-press-escape="!saving">
      <template v-if="selected">
        <dl class="application-data">
          <div><dt>仓库名称</dt><dd>{{ selected.name }}</dd></div>
          <div><dt>所在城市</dt><dd>{{ selected.region }}</dd></div>
          <div><dt>负责人</dt><dd>{{ selected.adminName }}</dd></div>
          <div><dt>登录账号</dt><dd>{{ selected.adminCode }}</dd></div>
          <div><dt>联系方式</dt><dd>{{ selected.contact }}</dd></div>
          <div><dt>状态</dt><dd>{{ states[selected.state] }}</dd></div>
          <div class="application-summary"><dt>仓库服务说明</dt><dd>{{ selected.summary }}</dd></div>
          <div v-if="selected.note" class="application-summary"><dt>审核说明</dt><dd>{{ selected.note }}</dd></div>
          <div v-if="selected.tenantId"><dt>仓库租户 ID</dt><dd>{{ selected.tenantId }}</dd></div>
        </dl>
        <el-form v-if="selected.state === 'PENDING'" label-position="top">
          <el-form-item v-if="canApprove" label="通过后开通的套餐">
            <el-select v-model="planCode" filterable placeholder="选择有效套餐" :disabled="saving">
              <el-option v-for="plan in plans" :key="plan.planCode" :value="plan.planCode" :label="plan.displayName || plan.planName || plan.planCode" />
            </el-select>
          </el-form-item>
          <el-form-item label="审核说明（驳回时必填）">
            <el-input v-model.trim="note" type="textarea" :rows="2" maxlength="300" :disabled="saving" />
          </el-form-item>
          <div class="application-actions">
            <el-button :disabled="!note" :loading="saving" @click="decide(false)">驳回</el-button>
            <el-button v-if="canApprove" type="primary" :disabled="!planCode" :loading="saving" @click="decide(true)">通过并开通</el-button>
          </div>
        </el-form>
      </template>
    </el-dialog>
  </section>
</template>

<script>
import { listWarehouseApplications, reviewWarehouseApplication } from '@/api/onboarding'

const states = { PENDING: '待审核', APPROVED: '已通过', REJECTED: '未通过' }
const tags = { PENDING: 'warning', APPROVED: 'success', REJECTED: 'info' }

export default {
  props: { plans: { type: Array, default: () => [] }, canApprove: Boolean },
  data: () => ({ states, tags, rows: [], state: 'PENDING', total: 0, page: 1, pageSize: 20, sequence: 0,
    loading: false, loadFailed: false, selected: null, visible: false, planCode: '', note: '', saving: false }),
  created() { this.load() },
  beforeDestroy() { this.sequence++ },
  methods: {
    format(value) { return value ? value.replace('T', ' ').slice(0, 16) : '—' },
    goPage(page) { this.page = page; this.load() },
    async load() {
      const sequence = ++this.sequence
      this.loading = true
      this.loadFailed = false
      try {
        const { data } = await listWarehouseApplications(this.state || undefined, this.page)
        if (sequence !== this.sequence) return
        const last = Math.max(1, Math.ceil(data.total / data.pageSize))
        if (this.page > last) { this.goPage(last); return }
        this.rows = data.rows
        this.total = data.total
        this.pageSize = data.pageSize
      } catch (_) { if (sequence === this.sequence) this.loadFailed = true }
      finally { if (sequence === this.sequence) this.loading = false }
    },
    open(row) {
      this.selected = row
      const starter = this.plans.find(plan => plan.planCode === 'WAREHOUSE_STARTER')
      this.planCode = starter ? starter.planCode : ''
      this.note = ''
      this.visible = true
    },
    async decide(approved) {
      if (this.saving || (approved ? !this.canApprove || !this.planCode : !this.note)) return
      this.saving = true
      try {
        await reviewWarehouseApplication(this.selected.id, { approved, planCode: approved ? this.planCode : null, note: this.note })
        this.visible = false
        this.$message.success(approved ? '仓库及负责人账号已开通' : '已驳回入驻申请')
        this.load()
        if (approved) this.$emit('provisioned')
      } catch (_) { /* API feedback is presented by the request interceptor. */ }
      finally { this.saving = false }
    }
  }
}
</script>

<style scoped>
.applications-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding-block: 10px 17px; }
.applications-toolbar h3 { margin: 0; font-size: 18px; }
.applications-toolbar p { margin: 6px 0 0; color: var(--erp-muted); }
.application-data { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 0 0 18px; }
.application-data dt { color: var(--erp-muted); font-size: 12px; }
.application-data dd { margin: 4px 0 0; color: var(--erp-ink); white-space: pre-wrap; overflow-wrap: anywhere; }
.application-summary { grid-column: 1 / -1; }
.application-actions { display: flex; justify-content: flex-end; gap: 8px; }
.applications-panel .el-pagination { margin-top: 14px; text-align: right; }
</style>
