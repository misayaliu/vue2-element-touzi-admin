<template>
  <main class="content-page workspace-wrap">
    <header class="page-heading">
      <div><h1>{{ title }}</h1>
        <p>{{ description }}</p></div>
      <el-button type="primary" icon="el-icon-plus" :disabled="!ready" @click="openEditor()">{{ kind === 'PROMOTION' ? '新建广告' : '新建公告' }}</el-button>
    </header>

    <section v-loading="loading" class="content-list" aria-label="内容列表">
      <div class="filter-bar">
        <el-input v-model="search" clearable prefix-icon="el-icon-search" placeholder="搜索标题或租户"
          label="搜索标题或租户" size="small" />
        <el-select v-model="status" clearable placeholder="全部状态" size="small" aria-label="筛选状态">
          <el-option v-for="(label, value) in statuses" :key="value" :value="value" :label="label" />
        </el-select>
        <el-button size="small" icon="el-icon-refresh" @click="load">刷新</el-button>
      </div>
      <el-table :data="pageRows" row-key="card.id" :empty-text="ready ? '暂无匹配内容' : '内容暂时无法加载'">
        <el-table-column label="标题" min-width="216">
          <template slot-scope="{ row }">
            <strong class="row-title">{{ row.card.title }}</strong>
            <small>{{ warehouse ? '仓库公告' : row.card.kind === 'PROMOTION' ? '推广' : '平台公告' }}</small>
          </template>
        </el-table-column>
        <el-table-column label="投放范围" min-width="140" show-overflow-tooltip>
          <template slot-scope="{ row }">
            <template v-if="row.card.kind === 'PROMOTION'">{{ placements[row.card.placement || 'WORKSPACE'] }}<small v-if="row.card.placement !== 'WEBSITE'">{{ audienceLabel(row.tenantId, row.audience) }}</small></template>
            <template v-else>{{ audienceLabel(row.tenantId, row.audience) }}</template>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="96">
          <template slot-scope="{ row }">
            <el-tag size="small" effect="plain" :type="tagType(row.status)">{{ statuses[row.status] }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="展示时间" min-width="190">
          <template slot-scope="{ row }">
            <span class="date-line">{{ formatDate(row.card.startsAt) }}</span>
            <small>{{ row.card.endsAt ? '至 ' + formatDate(row.card.endsAt) : '长期' }}</small>
          </template>
        </el-table-column>
        <el-table-column label="优先级" width="76" prop="priority" />
        <el-table-column label="操作" width="128">
          <template slot-scope="{ row }">
            <el-button type="text" :disabled="!!savingId" @click="openEditor(row)">编辑</el-button>
            <el-button v-if="row.published" type="text" :disabled="!!savingId" :loading="savingId === row.card.id"
              @click="unpublish(row)">下线</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div v-if="filtered.length > pageSize" class="pagination">
        <el-pagination :current-page.sync="page" :page-size="pageSize" :total="filtered.length" :pager-count="5"
          layout="prev, pager, next" />
      </div>
    </section>

    <el-dialog :title="(draft.id ? '编辑' : '新建') + (warehouse ? '仓库公告' : draft.kind === 'PROMOTION' ? '广告' : '平台公告')" :visible.sync="editor" width="min(760px, 94vw)"
      append-to-body custom-class="workspace-notice-dialog" top="5vh"
      :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving">
      <el-form class="notice-editor" label-position="top" @submit.native.prevent="save">
          <div class="fields">
            <el-form-item v-if="warehouse" label="接收对象">
              <div class="recipient-display"><i class="el-icon-user" aria-hidden="true" /> 本仓合作客户</div>
            </el-form-item>
            <el-form-item v-if="!warehouse && draft.kind === 'ANNOUNCEMENT'" label="接收对象">
              <el-select v-model="draft.audience" placeholder="选择接收对象">
                <el-option v-for="(label, key) in audiences" :key="key" :label="label" :value="key" />
              </el-select>
            </el-form-item>
            <el-form-item v-if="draft.kind === 'PROMOTION'" label="投放位置">
              <el-select v-model="draft.placement" @change="placementChanged">
                <el-option v-for="(label, value) in placements" :key="value" :value="value" :label="label" />
              </el-select>
            </el-form-item>
            <el-form-item v-if="!warehouse && (draft.kind === 'PROMOTION' || draft.audience === 'EVERYONE')" label="投放范围">
              <div v-if="draft.kind === 'PROMOTION' && draft.placement !== 'WORKSPACE'" class="recipient-display">公开访客均可查看</div>
              <template v-else>
              <el-select v-model="draft.tenantId" filterable placeholder="选择投放租户">
                <el-option label="全部租户" :value="0" />
                <el-option v-for="tenant in tenantChoices" :key="tenant.id" :label="tenant.name" :value="tenant.id" />
              </el-select>
              </template>
            </el-form-item>
          </div>
          <el-form-item label="标题" required>
            <el-input v-model="draft.title" maxlength="80" show-word-limit />
          </el-form-item>
          <el-form-item label="内容" required>
            <el-input v-model="draft.body" type="textarea" :rows="3" maxlength="500" show-word-limit />
          </el-form-item>
          <div v-if="draft.kind === 'PROMOTION'" class="ad-image-field">
            <label for="ad-image">广告图片</label>
            <input id="ad-image" type="file" accept="image/jpeg,image/png" :disabled="saving || imageLoading" aria-describedby="ad-image-hint" @change="chooseImage" />
            <small id="ad-image-hint">JPG 或 PNG，最多 768 KB。官网建议使用横图。</small>
            <el-button v-if="previewImage" type="text" size="small" :disabled="saving || imageLoading" @click="removeImage">移除图片</el-button>
          </div>
          <div class="fields">
            <el-form-item label="按钮文字">
              <el-input v-model="draft.linkLabel" maxlength="24" placeholder="可选，例如 查看活动" />
            </el-form-item>
            <el-form-item label="跳转链接">
              <el-input v-model="draft.linkUrl" maxlength="1024" placeholder="https://" />
            </el-form-item>
            <el-form-item label="开始时间">
              <el-date-picker v-model="draft.startsAt" type="datetime" value-format="timestamp" placeholder="保存时开始" />
            </el-form-item>
            <el-form-item label="结束时间">
              <el-date-picker v-model="draft.endsAt" type="datetime" value-format="timestamp" placeholder="长期展示" />
            </el-form-item>
            <el-form-item label="优先级">
              <el-input-number v-model="draft.priority" :min="0" :max="100" :step="1" controls-position="right" size="small" />
            </el-form-item>
            <el-form-item label="发布状态">
              <el-switch v-model="draft.published" active-text="启用投放" />
            </el-form-item>
          </div>
        <section class="preview" aria-label="内容预览">
          <h2>内容预览</h2>
          <workspace-notice-card :card="{ ...draft, source: warehouse ? 'WAREHOUSE' : 'PLATFORM', title: draft.title.trim() || '内容标题' }"
            :preview-image="previewImage" preview />
        </section>
        <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>
        <div class="dialog-buttons">
          <el-button :disabled="saving" @click="editor = false">取消</el-button>
          <el-button type="primary" native-type="submit" :loading="saving" :disabled="imageLoading">{{ draft.published ? '保存并启用' : '保存草稿' }}</el-button>
        </div>
      </el-form>
    </el-dialog>
  </main>
</template>

<script>
import { getWorkspaceNoticeDirectory, saveWorkspaceNotice, noticeImageUrl } from '@/api/workspaceNotices'
import { getSaasLicenses } from '@/api/saasAuthorization'
import WorkspaceNoticeCard from '@/components/workspaceNoticeCard.vue'

const audiences = { MANAGERS: '仓库负责人和电商管理员', WAREHOUSE_MANAGERS: '仓库负责人',
  SELLER_MANAGERS: '电商租户管理员', EVERYONE: '全部成员' }
const statuses = { DRAFT: '未发布', SCHEDULED: '待展示', LIVE: '展示中', ENDED: '已结束' }
const placements = { WORKSPACE: 'ERP 工作台', WEBSITE: '官网', BOTH: '官网和 ERP 工作台' }

function fromEntry(row) {
  if (!row) return { id: null, revision: null, kind: 'ANNOUNCEMENT', title: '', body: '', linkLabel: '', linkUrl: '',
    priority: 0, published: false, startsAt: null, endsAt: null, tenantId: 0, audience: 'MANAGERS',
    placement: 'WORKSPACE', imageData: null }
  return { ...row.card, linkLabel: row.card.linkLabel || '', linkUrl: row.card.linkUrl || '', priority: row.priority,
    published: row.published, tenantId: row.tenantId || 0, audience: row.audience || 'EVERYONE',
    placement: row.card.placement || 'WORKSPACE', imageData: null }
}

export default {
  components: { WorkspaceNoticeCard },
  props: { warehouse: Boolean, fixedKind: { type: String, default: 'ANNOUNCEMENT' } },
  data() {
    return { statuses, audiences, placements, rows: [], tenants: [], loading: false, ready: false, editor: false, saving: false,
      savingId: null, draft: fromEntry(), formError: '', search: '', status: '', imageLoading: false,
      page: 1, pageSize: 12, loadSequence: 0 }
  },
  computed: {
    kind() { return this.warehouse ? 'ANNOUNCEMENT' : this.fixedKind },
    title() { return this.warehouse ? '仓库公告管理' : this.kind === 'PROMOTION' ? '广告栏管理' : '平台公告' },
    description() {
      if (this.warehouse) return '向发布时已合作的客户发送放假、截单和出库安排。'
      return this.kind === 'PROMOTION' ? '上传推广图片，设置官网或工作台的展示时间和跳转链接。' : '发布平台公告并选择接收对象和展示时间。'
    },
    previewImage() {
      if (this.draft.imageData !== null) return this.draft.imageData
      return this.draft.hasImage ? noticeImageUrl(this.draft.id, this.draft.revision, 'ADMIN') : ''
    },
    filtered() {
      const query = this.search.trim().toLowerCase()
      return this.rows.filter(row => (!this.status || row.status === this.status) &&
        (!this.kind || row.card.kind === this.kind) &&
        [row.card.title, this.audienceLabel(row.tenantId, row.audience)].some(text => text.toLowerCase().includes(query)))
    },
    pageRows() { return this.filtered.slice((this.page - 1) * this.pageSize, this.page * this.pageSize) },
    tenantChoices() {
      const id = this.draft.tenantId
      return id && !this.tenants.some(tenant => tenant.id === id) ? [...this.tenants, { id, name: this.audienceLabel(id) }] : this.tenants
    }
  },
  watch: {
    search() { this.page = 1 },
    status() { this.page = 1 },
    kind() { this.page = 1 },
    warehouse() {
      this.editor = false
      this.ready = false
      this.rows = []
      this.tenants = []
      this.load()
    },
    filtered(value) { this.page = Math.min(this.page, Math.max(1, Math.ceil(value.length / this.pageSize))) }
  },
  created() { this.load() },
  methods: {
    async load() {
      const sequence = ++this.loadSequence
      this.loading = true
      try {
        const [content, tenants] = await Promise.all([
          getWorkspaceNoticeDirectory(this.warehouse), this.warehouse ? { data: [] } : getSaasLicenses()
        ])
        if (sequence !== this.loadSequence) return
        this.rows = content.data
        this.tenants = tenants.data.map(item => ({ id: item.tenantId, name: item.tenantName || item.tenantKey }))
        this.ready = true
      } catch (_) { /* The request interceptor reports the failure. */ }
      finally { if (sequence === this.loadSequence) this.loading = false }
    },
    audienceLabel(id, audience) {
      if (this.warehouse) return '本仓合作客户'
      if (audience && audience !== 'EVERYONE') return audiences[audience]
      if (id == null) return '全部租户'
      const tenant = this.tenants.find(item => item.id === id)
      return tenant ? tenant.name : '租户 ' + id
    },
    tagType(status) { return status === 'LIVE' ? 'success' : (status === 'SCHEDULED' ? 'warning' : 'info') },
    formatDate(timestamp) { return new Date(timestamp).toLocaleString('zh-CN', { hour12: false }) },
    openEditor(row) {
      this.draft = fromEntry(row)
      this.imageLoading = false
      if (!row && this.kind) this.draft.kind = this.kind
      this.formError = ''
      this.editor = true
    },
    placementChanged(placement) {
      if (placement !== 'WORKSPACE') this.draft.tenantId = 0
    },
    chooseImage(event) {
      const input = event.target
      const file = input.files[0]
      input.value = ''
      if (!file) return
      if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 768 * 1024) {
        this.formError = '请选择 768 KB 以内的 JPG 或 PNG 图片。'
        return
      }
      const draft = this.draft
      const reader = new FileReader()
      this.imageLoading = true
      reader.onload = () => {
        if (this.draft !== draft || !this.editor) return
        this.draft.imageData = reader.result
        this.formError = ''
      }
      reader.onerror = () => { if (this.draft === draft && this.editor) this.formError = '图片读取失败，请重试。' }
      reader.onloadend = () => { if (this.draft === draft) this.imageLoading = false }
      reader.readAsDataURL(file)
    },
    removeImage() { this.draft.imageData = ''; this.formError = '' },
    async write(draft) {
      const { id, revision, kind, title, body, linkLabel, linkUrl, priority, published, startsAt, endsAt, placement, imageData } = draft
      const input = { revision, kind, title, body, linkLabel, linkUrl, priority, published, startsAt, endsAt, placement, imageData }
      const audience = !this.warehouse && kind === 'ANNOUNCEMENT' ? draft.audience : null
      const tenantId = this.warehouse || (audience && audience !== 'EVERYONE') || placement !== 'WORKSPACE' ? null : draft.tenantId || null
      await saveWorkspaceNotice(id, { ...input, tenantId, audience }, this.warehouse)
      this.$root.$emit('workspace-content-saved')
    },
    async save() {
      if (this.saving || this.imageLoading) return
      const draft = this.draft
      this.formError = ''
      if (!draft.title.trim() || !draft.body.trim()) this.formError = '请填写标题和内容。'
      else if (!!draft.linkLabel.trim() !== !!draft.linkUrl.trim()) this.formError = '请同时填写按钮文字和链接。'
      else if (draft.endsAt && draft.endsAt <= (draft.startsAt || Date.now())) this.formError = '结束时间必须晚于开始时间。'
      if (this.formError) return
      this.saving = true
      try {
        await this.write(draft)
        this.editor = false
        this.$message.success('内容已保存')
        await this.load()
      } catch (error) { this.formError = error.message }
      finally { this.saving = false }
    },
    async unpublish(row) {
      if (this.savingId) return
      this.savingId = row.card.id
      try {
        await this.write({ ...fromEntry(row), published: false })
        this.$message.success('内容已下线')
        await this.load()
      } catch (_) { /* The request interceptor reports the failure. */ }
      finally { this.savingId = null }
    }
  }
}
</script>

<style scoped>
.content-page { padding-block: 22px 42px; }
.page-heading { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; margin-bottom: 20px; }
.page-heading h1 { margin: 0; color: var(--erp-ink); font-size: 29px; }
.page-heading p { margin: 6px 0 0; color: var(--erp-muted); }
.content-list { border: 1px solid var(--erp-line); border-radius: 12px; background: var(--erp-surface); padding: 14px; }
.filter-bar { display: flex; align-items: center; flex-wrap: wrap; gap: 9px; margin-bottom: 13px; }
.filter-bar .el-input { width: min(100%, 240px); }
.filter-bar .el-select { width: min(100%, 140px); }
.row-title, .date-line { display: block; overflow-wrap: anywhere; }
.content-list small { display: block; color: var(--erp-muted); }
.pagination { padding: 12px 0 0; display: flex; justify-content: flex-end; }
.notice-editor .el-form-item { margin-bottom: 12px; }
.notice-editor ::v-deep .el-form-item__label { padding-bottom: 3px; line-height: 1.6; }
.fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 12px; }
.fields .el-date-editor, .fields .el-select { width: 100%; }
.recipient-display { padding: 0 10px; border: 1px solid var(--erp-line); border-radius: 7px; color: var(--erp-ink); }
.ad-image-field { display: grid; justify-items: start; gap: 6px; margin-bottom: 12px; color: var(--erp-ink); }
.ad-image-field input { max-width: 100%; }
.ad-image-field small { color: var(--erp-muted); }
.preview { padding-top: 8px; }
.preview h2 { margin: 0 0 8px; font-size: 14px; }
.form-error { margin: 12px 0 0; color: #a41f34; }
.dialog-buttons { display: flex; justify-content: flex-end; margin-top: 16px; }
@media (max-width: 760px) {
  .content-page { padding-block: 16px 28px; }
  .fields { grid-template-columns: 1fr; }
}
</style>

<style>
.workspace-notice-dialog { border-radius: 14px; box-shadow: 0 24px 65px rgba(24, 34, 48, .22); }
.workspace-notice-dialog .el-dialog__header { padding: 18px 20px; border-bottom: 1px solid var(--erp-line); }
.workspace-notice-dialog .el-dialog__title { color: var(--erp-ink); font-weight: 650; }
.workspace-notice-dialog .el-dialog__body { padding: 18px 20px 20px; }
.workspace-notice-dialog .el-button { border-radius: 7px; font-weight: 600; }
</style>
