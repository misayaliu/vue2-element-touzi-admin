<template>
  <div v-loading="loading" class="saas-license-page">
    <div class="page-heading">
      <div>
        <h2>租户管理</h2>
        <p>管理租户套餐、模块授权、成员和有效期。</p>
      </div>
      <div v-if="admin"><el-button icon="el-icon-document" @click="openGlobalAudit">授权操作日志</el-button><el-button icon="el-icon-refresh" :loading="loading" @click="loadAll">刷新</el-button>
        <el-button v-if="platformOwner" type="primary" icon="el-icon-plus" :disabled="!canProvision || !activePlans.length" @click="$refs.provision.open()">开通租户</el-button></div>
    </div>
    <el-alert v-if="platformOwner && !externalTenantsEnabled" class="commercial-status" title="当前处于内部运行模式，对外租户开通已暂停。" type="info" :closable="false" show-icon />
    <tenant-provision-dialog v-if="canProvision" ref="provision" :plans="activePlans" @provisioned="loadAll" />

    <div v-if="loadError" class="load-error">
      <el-alert title="授权数据加载失败" type="error" :closable="false" show-icon />
      <el-button size="small" @click="loadAll">重试</el-button>
    </div>
    <el-alert v-else-if="!loading && !admin" title="当前账号没有平台授权管理权限" type="error" :closable="false" show-icon />
    <template v-if="admin && !loadError">
      <el-tabs v-model="activeTab">
        <el-tab-pane label="租户授权" name="licenses">
          <div class="status-grid" aria-label="按授权状态筛选">
            <button
              v-for="metric in metrics" :key="metric.key" type="button"
              class="status-card" :class="[metric.tone, { selected: statusFilter === metric.key }]"
              :aria-pressed="statusFilter === metric.key" @click="statusFilter = metric.key"
            >
              <span><i :class="metric.icon" aria-hidden="true" />{{ metric.label }}</span>
              <strong>{{ metric.count }}</strong>
            </button>
          </div>
          <div class="tab-actions tenant-filters">
            <el-input v-model.trim="search" clearable prefix-icon="el-icon-search" placeholder="搜索租户名称、标识或套餐" aria-label="搜索租户" />
            <el-select v-model="statusFilter" aria-label="授权状态">
              <el-option label="全部状态" value="ALL" />
              <el-option label="需要处理" value="ATTENTION" />
              <el-option v-for="(state, code) in statusOptions" :key="code" :label="state.label" :value="code" />
            </el-select>
            <span class="hint">显示 {{ filteredLicenses.length }} / {{ licenses.length }} 个租户</span>
          </div>
          <el-table :data="filteredLicenses" row-key="tenantId" empty-text="没有符合筛选条件的租户" stripe>
            <el-table-column label="租户" min-width="160"><template slot-scope="scope"><strong>{{ scope.row.tenantName }}</strong><small>{{ scope.row.tenantKey }}</small></template></el-table-column>
            <el-table-column prop="planName" label="套餐" min-width="125"><template slot-scope="scope">{{ scope.row.planName || '未授权' }}</template></el-table-column>
            <el-table-column label="状态" width="90"><template slot-scope="scope"><el-tag size="mini" :type="licenseTagType(scope.row)">{{ licenseStatus(scope.row) }}</el-tag></template></el-table-column>
            <el-table-column label="有效期" min-width="175"><template slot-scope="scope">
              <template v-if="scope.row.licenseStatus">
                {{ scope.row.expiresAt ? formatDate(scope.row.expiresAt) : '永久有效' }}
                <small v-if="scope.row.startsAt">{{ formatDate(scope.row.startsAt) }} 开始</small>
              </template>
              <span v-else>—</span>
            </template></el-table-column>
            <el-table-column label="套餐权益" min-width="165"><template slot-scope="scope">
              <el-tag v-for="feature in planFeatures(scope.row).slice(0, 2)" :key="feature" size="mini" class="feature-tag">{{ featureLabel(feature) }}</el-tag>
              <el-tooltip v-if="planFeatures(scope.row).length > 2" :content="planFeatures(scope.row).slice(2).map(featureLabel).join('、')" placement="top">
                <el-tag size="mini" type="info">+{{ planFeatures(scope.row).length - 2 }}</el-tag>
              </el-tooltip>
              <span v-if="!planFeatures(scope.row).length">—</span>
            </template></el-table-column>
            <el-table-column label="用户 / 店铺上限" width="130"><template slot-scope="scope">{{ scope.row.licenseStatus ? `${limitText(scope.row.maxUsers)} / ${limitText(scope.row.maxShops)}` : '—' }}</template></el-table-column>
            <el-table-column prop="note" label="备注" min-width="120" show-overflow-tooltip />
            <el-table-column label="操作" :width="platformOwner ? 255 : 155" fixed="right"><template slot-scope="scope">
              <el-button v-if="scope.row.tenantKey !== 'evhome'" type="text" @click="openLicense(scope.row)">编辑授权</el-button>
              <span v-else class="hint internal-license">内部永久</span>
              <el-button v-if="platformOwner" type="text" @click="openModules(scope.row)">{{ scope.row.tenantKey === 'evhome' ? '查看模块' : '开放模块' }}</el-button>
              <el-button v-if="platformOwner" type="text" @click="openMembers(scope.row)">成员</el-button>
              <el-button type="text" @click="openAudit(scope.row)">记录</el-button>
            </template></el-table-column>
          </el-table>
        </el-tab-pane>
        <el-tab-pane label="套餐管理" name="plans">
          <div v-if="platformOwner" class="tab-actions plan-actions"><el-button type="primary" icon="el-icon-plus" @click="openPlan()">新增套餐</el-button></div>
          <el-table v-loading="loading" :data="plans" border stripe>
            <el-table-column prop="planCode" label="套餐代码" width="150" />
            <el-table-column prop="displayName" label="套餐名称" width="180" />
            <el-table-column label="功能" min-width="280"><template slot-scope="scope"><el-tag v-for="feature in planFeatures(scope.row)" :key="feature" size="mini" class="feature-tag">{{ featureLabel(feature) }}</el-tag></template></el-table-column>
            <el-table-column label="用户 / 店铺上限" width="130"><template slot-scope="scope">{{ limitText(scope.row.maxUsers) }} / {{ limitText(scope.row.maxShops) }}</template></el-table-column>
            <el-table-column label="状态" width="90"><template slot-scope="scope"><el-tag size="mini" :type="Number(scope.row.active) ? 'success' : 'info'">{{ Number(scope.row.active) ? '启用' : '停用' }}</el-tag></template></el-table-column>
            <el-table-column v-if="platformOwner" label="操作" width="90"><template slot-scope="scope"><el-button v-if="scope.row.planCode !== 'INTERNAL'" type="text" @click="openPlan(scope.row)">编辑</el-button><span v-else class="hint">系统套餐</span></template></el-table-column>
          </el-table>
        </el-tab-pane>
      </el-tabs>
    </template>

    <el-dialog title="功能模块" :visible.sync="modulesDialog" width="690px" :close-on-click-modal="false">
      <section v-loading="modulesLoading">
        <div class="module-summary">
          <div><strong>{{ selectedTenant.tenantName }}</strong><small>{{ selectedTenant.planName || '暂无套餐' }}</small></div>
          <el-tag :type="moduleAccess.internal ? 'success' : 'info'">{{ moduleAccess.internal ? '内部租户 · 全部保留' : `已选 ${activeModuleCount} 个模块` }}</el-tag>
        </div>
        <el-alert v-if="modulesError" title="模块配置加载失败" type="error" :closable="false" show-icon />
        <div v-else class="module-grid">
          <label v-for="item in moduleOptions" :key="item.code" class="module-option">
            <span><strong>{{ item.name }}</strong><small>{{ moduleDescription(item.code) }}</small></span>
            <el-switch :value="moduleAccess.internal || selectedModules.includes(item.code)" :aria-label="item.name"
              :disabled="!canToggleModule(item.code)" @change="value => toggleModule(item.code, value)" />
          </label>
        </div>
      </section>
      <span slot="footer">
        <el-button v-if="platformOwner" :disabled="modulesLoading || saving" @click="editSettingsManager">通知配置管理员</el-button>
        <el-button @click="modulesDialog = false">{{ moduleAccess.internal ? '关闭' : '取消' }}</el-button>
        <el-button v-if="!moduleAccess.internal" type="primary" :loading="saving" :disabled="modulesLoading || modulesError" @click="saveModules">保存开放范围</el-button>
      </span>
    </el-dialog>

    <el-dialog title="设置租户授权" :visible.sync="licenseDialog" width="600px" :close-on-click-modal="false">
      <el-form ref="licenseForm" :model="licenseForm" label-width="125px">
        <el-form-item label="租户"><strong>{{ selectedTenant.tenantName }}</strong><span class="hint">（{{ selectedTenant.tenantKey }}）</span></el-form-item>
        <el-form-item label="套餐" required><el-select v-model="licenseForm.planCode" style="width:100%"><el-option v-for="plan in activePlans" :key="plan.planCode" :label="`${plan.displayName} (${plan.planCode})`" :value="plan.planCode" /></el-select></el-form-item>
        <el-form-item label="授权状态"><el-radio-group v-model="licenseForm.status"><el-radio-button label="ACTIVE">启用</el-radio-button><el-radio-button label="SUSPENDED">暂停</el-radio-button></el-radio-group></el-form-item>
        <el-form-item label="开始时间"><el-date-picker v-model="licenseForm.startsAt" type="datetime" value-format="yyyy-MM-dd HH:mm:ss" placeholder="选择开始时间" style="width:100%" /></el-form-item>
        <el-form-item label="到期时间"><el-date-picker v-model="licenseForm.expiresAt" type="datetime" value-format="yyyy-MM-dd HH:mm:ss" clearable placeholder="留空表示永久" style="width:100%" /></el-form-item>
        <el-form-item label="用户数覆盖"><el-input-number v-model="licenseForm.maxUsersOverride" :min="0" :controls="false" placeholder="沿用套餐" style="width:100%" /></el-form-item>
        <el-form-item label="店铺数覆盖"><el-input-number v-model="licenseForm.maxShopsOverride" :min="0" :controls="false" placeholder="沿用套餐" style="width:100%" /></el-form-item>
        <el-form-item label="备注"><el-input v-model.trim="licenseForm.note" type="textarea" :rows="2" maxlength="1000" show-word-limit /></el-form-item>
      </el-form>
      <span slot="footer"><el-button @click="licenseDialog=false">取消</el-button><el-button type="primary" :loading="saving" @click="saveLicense">保存授权</el-button></span>
    </el-dialog>

    <el-dialog :title="planEditing ? '编辑套餐' : '新增套餐'" :visible.sync="planDialog" width="640px" :close-on-click-modal="false">
      <el-form :model="planForm" label-width="110px">
        <el-form-item label="套餐代码" required><el-input v-model.trim="planForm.planCode" :disabled="!!planEditing" maxlength="64" placeholder="例如 STANDARD" /></el-form-item>
        <el-form-item label="套餐名称" required><el-input v-model.trim="planForm.displayName" maxlength="120" /></el-form-item>
        <el-form-item label="包含功能"><el-checkbox-group v-model="planForm.features" class="feature-options"><el-checkbox v-for="item in featureOptions" :key="item.code" :label="item.code">{{ item.name }}</el-checkbox></el-checkbox-group></el-form-item>
        <el-form-item label="用户上限"><el-input-number v-model="planForm.maxUsers" :min="0" :controls="false" style="width:100%" /><span class="hint">填 0 表示不限制</span></el-form-item>
        <el-form-item label="店铺上限"><el-input-number v-model="planForm.maxShops" :min="0" :controls="false" style="width:100%" /><span class="hint">填 0 表示不限制</span></el-form-item>
        <el-form-item label="套餐状态"><el-switch v-model="planForm.active" active-text="启用" inactive-text="停用" /></el-form-item>
      </el-form>
      <span slot="footer"><el-button @click="planDialog=false">取消</el-button><el-button type="primary" :loading="saving" @click="savePlan">保存套餐</el-button></span>
    </el-dialog>

    <el-dialog :title="selectedTenant.tenantName ? `${selectedTenant.tenantName} · 授权记录` : '授权操作日志'" :visible.sync="auditDialog" width="850px">
      <el-table :data="auditRows" border stripe max-height="460">
        <el-table-column prop="createdAt" label="时间" width="175" />
        <el-table-column prop="tenantName" label="租户 / 对象" width="155" />
        <el-table-column prop="action" label="操作" width="145" />
        <el-table-column prop="operatedBy" label="操作人" width="130" />
        <el-table-column label="变更内容" min-width="260"><template slot-scope="scope"><pre class="audit-detail">{{ prettyDetail(scope.row.detail) }}</pre></template></el-table-column>
      </el-table>
    </el-dialog>
  </div>
</template>

<script>
import { getSettingsManager, setSettingsManager } from '@/api/settings'
import { getSaasLicenseAdminState, getSaasLicenses, getSaasPlans, saveSaasPlan, updateTenantLicense, getTenantLicenseAudit, getSaasAuthorizationAudit, getTenantModuleAccess, saveTenantModuleAccess } from '@/api/saasAuthorization'
import TenantProvisionDialog from './tenantProvisionDialog.vue'

const featureOptions = [
  { code: 'CHAT', name: '客服' }, { code: 'ORDERS', name: '订单认领' }, { code: 'TODO', name: '待办事项' },
  { code: 'PACKING', name: '订单履约与打包' }, { code: 'SALES', name: '销量统计' }, { code: 'PROFIT', name: '利润与成本设置' },
  { code: 'VIDEO', name: '视频管理' }, { code: 'INVENTORY', name: '仓库库存' }, { code: 'CUSTOMER_MARK', name: '客户标记' },
  { code: 'EXCHANGE_RATES', name: '汇率中心' }, { code: 'EXCEL', name: 'Excel 工具' },
  { code: 'SYSTEM', name: '店铺授权' }, { code: 'ANALYTICS', name: '商品归因分析' }
]
const internalOptions = [
  { code: 'INTERNAL_PACKING', name: '我的待打包' },
  { code: 'VEHICLE', name: '车辆版本与适配 SKU' },
  { code: 'MARKET_SALES', name: '汽车市场销量' }
]

const statusOptions = {
  ACTIVE: { label: '有效', tag: 'success' },
  SCHEDULED: { label: '待生效', tag: 'warning' },
  UNLICENSED: { label: '未授权', tag: 'info' },
  SUSPENDED: { label: '已暂停', tag: 'danger' },
  EXPIRED: { label: '已到期', tag: 'danger' },
  PLAN_DISABLED: { label: '套餐停用', tag: 'danger' },
  TENANT_DISABLED: { label: '租户停用', tag: 'danger' }
}

const attentionStates = ['SUSPENDED', 'EXPIRED', 'PLAN_DISABLED', 'TENANT_DISABLED', 'UNLICENSED']

export default {
  name: 'SaasAuthorization',
  components: { TenantProvisionDialog },
  data() {
    return {
      activeTab: 'licenses', admin: false, platformOwner: false, externalTenantsEnabled: false, loading: true, loadError: false, saving: false, licenses: [], plans: [],
      search: '', statusFilter: 'ALL', statusOptions,
      licenseDialog: false, planDialog: false, auditDialog: false, planEditing: false,
      modulesDialog: false, modulesLoading: false, modulesError: false,
      moduleAccess: { internal: false, eligible: [] }, selectedModules: [],
      selectedTenant: {}, auditRows: [], featureOptions,
      licenseForm: { planCode: '', status: 'ACTIVE', startsAt: '', expiresAt: '', maxUsersOverride: null, maxShopsOverride: null, note: '' },
      planForm: { planCode: '', displayName: '', features: [], maxUsers: 0, maxShops: 0, active: true }
    }
  },
  computed: {
    canProvision() { return this.platformOwner && this.externalTenantsEnabled },
    moduleOptions() { return this.moduleAccess.internal ? [...this.featureOptions, ...internalOptions] : this.featureOptions },
    activeModuleCount() { return this.selectedModules.length },
    activePlans() { return this.plans.filter(item => item.planCode !== 'INTERNAL' && Number(item.active)) },
    metrics() {
      const states = this.licenses.map(this.effectiveStatus)
      return [
        { key: 'ALL', label: '租户总数', icon: 'el-icon-office-building', tone: 'all', count: states.length },
        { key: 'ACTIVE', label: '授权有效', icon: 'el-icon-circle-check', tone: 'active', count: states.filter(state => state === 'ACTIVE').length },
        { key: 'SCHEDULED', label: '待生效', icon: 'el-icon-time', tone: 'scheduled', count: states.filter(state => state === 'SCHEDULED').length },
        { key: 'ATTENTION', label: '需要处理', icon: 'el-icon-warning-outline', tone: 'attention', count: states.filter(state => attentionStates.includes(state)).length }
      ]
    },
    filteredLicenses() {
      const search = this.search.toLowerCase()
      return this.licenses.filter(row => {
        const state = this.effectiveStatus(row)
        const matchesStatus = this.statusFilter === 'ALL' || this.statusFilter === state ||
          (this.statusFilter === 'ATTENTION' && attentionStates.includes(state))
        return matchesStatus && [row.tenantName, row.tenantKey, row.planName, row.planCode]
          .some(value => String(value || '').toLowerCase().includes(search))
      })
    }
  },
  created() { this.loadAll() },
  methods: {
    openMembers(row) {
      return this.$router.push({ name: 'platformTenantMembers', query: { tenantId: String(row.tenantId) } })
    },
    async editSettingsManager() {
      const tenant = this.selectedTenant.tenantId
      if (!tenant || this.saving) return
      this.saving = true
      try {
        const current = (await getSettingsManager(tenant)).data
        const result = await this.$prompt('填写该租户员工的登录账号，留空可撤销授权。', '指定通知配置管理员', {
          inputValue: current || '', inputValidator: value => !value || value.trim().length <= 128 || '账号最长 128 字符'
        })
        await setSettingsManager(tenant, (result.value || '').trim())
        this.$message.success('通知配置管理员已更新')
      } catch (_) { /* API interceptor displays errors. */ }
      finally { this.saving = false }
    },
    moduleDescription(code) {
      if (this.moduleAccess.internal) return '内部功能保留'
      if (!this.moduleAccess.eligible.includes(code)) return '套餐未包含'
      if (code === 'VIDEO' && !this.selectedModules.includes('CHAT')) return '需同时开放客服'
      if (!this.selectedModules.includes(code)) return '未开放'
      return this.effectiveStatus(this.selectedTenant) === 'ACTIVE' ? '已选开放' : '授权生效后开放'
    },
    canToggleModule(code) {
      return !this.moduleAccess.internal && !this.modulesLoading && !this.saving && this.moduleAccess.eligible.includes(code) &&
        (code !== 'VIDEO' || this.selectedModules.includes('CHAT'))
    },
    async openModules(row) {
      this.selectedTenant = row
      this.modulesDialog = true
      this.modulesLoading = true
      this.modulesError = false
      this.moduleAccess = { internal: row.tenantKey === 'evhome', eligible: [] }
      this.selectedModules = []
      try {
        const { data } = await getTenantModuleAccess(row.tenantId)
        if (this.selectedTenant.tenantId !== row.tenantId) return
        this.moduleAccess = data
        this.selectedModules = data.selected.filter(code => data.eligible.includes(code))
      } catch (_) { this.modulesError = true } finally { this.modulesLoading = false }
    },
    toggleModule(code, value) {
      if (!this.canToggleModule(code)) return
      this.selectedModules = value ? [...this.selectedModules, code] :
        this.selectedModules.filter(item => item !== code && (code !== 'CHAT' || item !== 'VIDEO'))
    },
    async saveModules() {
      if (this.moduleAccess.internal || this.saving || this.modulesLoading) return
      this.saving = true
      try {
        await saveTenantModuleAccess(this.selectedTenant.tenantId, this.selectedModules)
        this.$message.success('租户模块已保存')
        this.modulesDialog = false
      } catch (_) { /* The API interceptor shows the error. */ } finally { this.saving = false }
    },
    async loadAll() {
      this.loading = true
      this.loadError = false
      try {
        const state = await getSaasLicenseAdminState()
        this.admin = !!(state.data && state.data.platformAdmin)
        this.platformOwner = !!(state.data && state.data.platformOwner)
        this.externalTenantsEnabled = !!(state.data && state.data.externalTenantsEnabled)
        if (!this.admin) return
        const [licenseRes, planRes] = await Promise.all([getSaasLicenses(), getSaasPlans()])
        this.licenses = licenseRes.data || []
        this.plans = planRes.data || []
      } catch (_) {
        this.loadError = true
      } finally { this.loading = false }
    },
    openLicense(row) {
      this.selectedTenant = row
      this.licenseForm = {
        planCode: this.activePlans.some(plan => plan.planCode === row.planCode) ? row.planCode : '',
        status: row.licenseStatus || 'ACTIVE',
        startsAt: this.formatDate(row.startsAt, true), expiresAt: this.formatDate(row.expiresAt, true),
        maxUsersOverride: row.maxUsersOverride === undefined ? null : row.maxUsersOverride,
        maxShopsOverride: row.maxShopsOverride === undefined ? null : row.maxShopsOverride, note: row.note || ''
      }
      this.licenseDialog = true
    },
    async saveLicense() {
      if (!this.licenseForm.planCode) return this.$message.warning('请选择套餐')
      if (this.licenseForm.startsAt && this.licenseForm.expiresAt && this.licenseForm.expiresAt <= this.licenseForm.startsAt) {
        return this.$message.warning('到期时间必须晚于开始时间')
      }
      this.saving = true
      try {
        await updateTenantLicense(this.selectedTenant.tenantId, this.licenseForm)
        this.$message.success('租户授权已更新'); this.licenseDialog = false; await this.loadAll()
      } finally { this.saving = false }
    },
    openPlan(row) {
      this.planEditing = !!row
      const included = row ? this.planFeatures(row) : []
      this.planForm = row ? {
        planCode: row.planCode, displayName: row.displayName,
        features: featureOptions.map(item => item.code).filter(code => included.includes('*') || included.includes(code)),
        maxUsers: Number(row.maxUsers) || 0, maxShops: Number(row.maxShops) || 0, active: !!Number(row.active)
      } : { planCode: '', displayName: '', features: [], maxUsers: 0, maxShops: 0, active: true }
      this.planDialog = true
    },
    async savePlan() {
      if (!this.planForm.planCode || !this.planForm.displayName) return this.$message.warning('请填写套餐代码和名称')
      this.saving = true
      try {
        await saveSaasPlan(this.planForm)
        this.$message.success('套餐已保存'); this.planDialog = false; await this.loadAll()
      } finally { this.saving = false }
    },
    async openAudit(row) {
      this.selectedTenant = row; this.auditDialog = true; this.auditRows = []
      const res = await getTenantLicenseAudit(row.tenantId); this.auditRows = res.data || []
    },
    async openGlobalAudit() {
      this.selectedTenant = {}; this.auditDialog = true; this.auditRows = []
      const res = await getSaasAuthorizationAudit(); this.auditRows = res.data || []
    },
    planFeatures(row) {
      try {
        const included = JSON.parse(row.featuresJson || '[]')
        if (row.planCode === 'INTERNAL' || row.tenantKey === 'evhome') return included
        return included.filter(code => code === '*' || featureOptions.some(item => item.code === code))
      } catch (_) { return [] }
    },
    featureLabel(code) { const item = [...featureOptions, ...internalOptions].find(option => option.code === code); return code === '*' ? '套餐功能全开' : item ? item.name : code },
    limitText(value) { return !value || Number(value) === 0 ? '不限' : value },
    formatDate(value, editor) {
      if (!value) return ''
      const text = String(value).replace('T', ' ')
      return editor ? text.slice(0, 19) : text.slice(0, 16)
    },
    effectiveStatus(row) {
      return row.effectiveStatus || row.licenseStatus || 'UNLICENSED'
    },
    licenseStatus(row) { return (statusOptions[this.effectiveStatus(row)] || statusOptions.UNLICENSED).label },
    licenseTagType(row) { return (statusOptions[this.effectiveStatus(row)] || statusOptions.UNLICENSED).tag },
    prettyDetail(value) { try { return JSON.stringify(JSON.parse(value), null, 2) } catch (_) { return value || '-' } }
  }
}
</script>

<style scoped>
.saas-license-page { padding: 16px 28px 26px; color: var(--erp-ink); min-height: calc(100vh - 138px); }
.commercial-status { margin-bottom: 15px; }
.page-heading { display: flex; flex-wrap: wrap; gap: 16px; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; }
.page-heading h2 { margin: 0 0 8px; color: var(--erp-ink); font-size: clamp(24px, 2.2vw, 33px); font-weight: 750; }
.page-heading p,.hint { color: #8793a1; font-size: 13px; }
.page-heading p { margin: 0; }
.tab-actions { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
.plan-actions { justify-content: flex-end; }
.tenant-filters { flex-wrap: wrap; justify-content: flex-start; gap: 12px; }
.tenant-filters .el-input { width: 280px; max-width: 100%; }
.tenant-filters .el-select { width: 155px; }
.load-error { display: flex; align-items: center; gap: 12px; }
.status-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 14px; margin: 5px 0 20px; }
.status-card {
  --accent: #18704f;
  display: grid; gap: 10px; padding: 16px 18px; text-align: left; font: inherit;
  color: var(--erp-ink); background: var(--erp-surface); border: 1px solid var(--erp-line); border-radius: var(--erp-radius); cursor: pointer;
}
.status-card i { color: var(--accent); margin-right: 7px; font-size: 16px; }
.status-card strong { color: var(--accent); font-size: 29px; font-variant-numeric: tabular-nums; }
.status-card.active { --accent: #16754c; }
.status-card.scheduled { --accent: #805408; }
.status-card.attention { --accent: #ac3a38; }
.status-card:hover, .status-card:focus-visible, .status-card.selected { border-color: var(--accent); background: #fff; }
.status-card.selected { box-shadow: inset 0 3px var(--accent); }
.saas-license-page small { display: block; color: #8b95a1; margin-top: 4px; }
.internal-license { margin-right: 10px; }
.feature-tag { margin: 2px 4px 2px 0; }
.module-summary { display: flex; justify-content: space-between; align-items: center; background: #f2f6fc; padding: 14px; border-radius: 8px; margin-bottom: 15px; }
.module-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 9px; }
.module-option { display: flex; justify-content: space-between; align-items: center; border: 1px solid #e1e8f2; border-radius: 7px; padding: 11px 13px; gap: 8px; }
.feature-options { display: grid; grid-template-columns: repeat(3, minmax(120px, 1fr)); row-gap: 8px; }
.audit-detail { white-space: pre-wrap; word-break: break-word; margin: 0; max-height: 180px; overflow: auto; font-family: Consolas, monospace; font-size: 12px; }
</style>
