<template>
  <main class="members-page">
    <header class="members-heading">
      <div>
        <h1>成员管理</h1>
        <p v-if="directory" class="members-scope">
          <span>{{ directory.tenantName }}</span>
          <span class="members-tenant-type">{{ tenantType }}</span>
          <span>{{ directory.activeUsers }} 位已启用<template v-if="directory.maxUsers"> / {{ directory.maxUsers }} 位额度</template></span>
        </p>
      </div>
      <div>
        <el-button v-if="tenantId" @click="$router.push({ name: 'saasAuthorization' })">返回租户管理</el-button>
        <el-button v-if="!warehouseOrganization" icon="el-icon-setting" :disabled="!directory" @click="managingRoles = true">自定义角色</el-button>
        <el-button type="primary" icon="el-icon-plus" :disabled="!directory || full" @click="openCreate">新增成员</el-button>
      </div>
    </header>
    <section class="members-panel" v-loading="loading">
      <el-alert v-if="failed" type="error" :closable="false" title="成员数据暂时无法加载" />
      <el-form v-if="directory" inline class="members-toolbar" @submit.native.prevent>
        <el-form-item><el-input v-model.trim="search" clearable prefix-icon="el-icon-search"
          label="搜索成员" placeholder="搜索姓名或登录账号" /></el-form-item>
        <el-form-item><el-select v-model="roleFilter" aria-label="岗位筛选">
          <el-option label="全部岗位" value="ALL" />
          <el-option v-for="option in roleFilterOptions" :key="option.code" :label="option.label" :value="option.code" />
        </el-select></el-form-item>
        <el-form-item><el-select v-model="filter" aria-label="成员状态">
          <el-option label="全部状态" value="ALL" /><el-option label="已启用" value="ACTIVE" /><el-option label="已停用" value="DISABLED" />
        </el-select></el-form-item>
      </el-form>
      <el-table v-if="directory" :data="members" empty-text="暂无符合条件的成员" row-key="id">
        <el-table-column label="成员" min-width="155" v-slot="{ row }">
          <strong>{{ row.name || row.code }}</strong><small>{{ row.code || '无登录账号' }}<template v-if="row.self"> · 你</template></small>
        </el-table-column>
        <el-table-column label="岗位" min-width="133" v-slot="{ row }">
          <span class="member-role" :class="{ 'member-role-platform': row.platformAccount }">{{ role(row) }}</span>
        </el-table-column>
        <el-table-column label="授权仓库" min-width="155" v-slot="{ row }">
          <template v-if="warehouseOrganization && row.admin">全部仓库</template>
          <template v-if="warehouseRole(row.role)">
            <template v-if="row.warehouseNames && row.warehouseNames.length">{{ row.warehouseNames.join('、') }}</template>
            <el-tag v-else type="warning" size="mini">未授权仓库</el-tag>
          </template>
          <span v-else>—</span>
        </el-table-column>
        <el-table-column label="状态" min-width="90" v-slot="{ row }">
          <el-tag size="mini" :type="row.active ? 'success' : 'info'">{{ row.active ? '已启用' : '已停用' }}</el-tag>
        </el-table-column>
        <el-table-column label="操作" min-width="235" v-slot="{ row }">
          <div v-if="row.code && !row.self && !row.platformAccount" class="member-actions">
            <el-button type="text" :disabled="saving || (!row.active && full)" @click="changeStatus(row)">{{ row.active ? '停用' : '恢复' }}</el-button>
            <el-button type="text" :disabled="saving" @click="openRoles(row)">调整角色</el-button>
            <el-button type="text" :disabled="saving" @click="openReset(row)">重置密码</el-button>
          </div>
        </el-table-column>
      </el-table>
    </section>
    <tenant-custom-roles v-if="directory && managingRoles" :tenant-id="tenantId"
      :roles="directory.customRoles || []" :features="directory.roleFeatures || []"
      @close="managingRoles = false" @saved="load" />
    <el-dialog :visible.sync="creating" title="新增成员" width="min(460px, 95vw)" :close-on-click-modal="false"
      :close-on-press-escape="!saving" :show-close="!saving" @closed="clearSecret">
      <el-form label-position="top" @submit.native.prevent="create">
        <el-form-item label="姓名" required><el-input v-model.trim="draft.name" maxlength="64" /></el-form-item>
        <el-form-item label="登录账号" required><el-input v-model.trim="draft.code" maxlength="32" autocomplete="off"
          placeholder="字母、数字、下划线或连字符" /></el-form-item>
        <el-form-item label="角色"><el-select v-model="draft.role" aria-label="选择角色">
          <el-option v-for="option in roleOptions" :key="option.code" :label="option.label" :value="option.code" />
        </el-select><small>{{ roleSummary(draft.role) }}</small></el-form-item>
        <el-form-item v-if="warehouseRole(draft.role)" label="授权仓库" required>
          <el-select v-model="draft.warehouseNames" multiple filterable placeholder="选择可作业的仓库">
            <el-option v-for="site in warehouseOptions" :key="site.name" :value="site.name" :label="site.name + (site.active ? '' : '（已停用）')" />
          </el-select>
          <small v-if="!warehouseOptions.length">请在该租户的配置中心新增仓库。</small>
          <small v-else>该员工只能在所选仓库处理作业。</small>
        </el-form-item>
        <el-form-item label="初始密码" required><el-input v-model="draft.password" type="password" show-password maxlength="72" autocomplete="new-password" /></el-form-item>
        <div class="members-dialog-actions"><el-button :disabled="saving" @click="creating = false">取消</el-button>
          <el-button type="primary" native-type="submit" :loading="saving" :disabled="!canCreate">创建账号</el-button></div>
      </el-form>
    </el-dialog>
    <el-dialog :visible.sync="editingRole" title="调整成员角色" width="min(460px, 95vw)" :close-on-click-modal="false"
      :close-on-press-escape="!saving" :show-close="!saving">
      <el-form label-position="top" @submit.native.prevent="changeRole">
        <p v-if="selected">{{ selected.name || selected.code }} · {{ role(selected) }}</p>
        <el-form-item label="新角色"><el-select v-model="selectedRole" aria-label="新角色">
          <el-option v-for="option in roleOptions" :key="option.code" :label="option.label" :value="option.code" />
        </el-select><small>{{ roleSummary(selectedRole) }}</small></el-form-item>
        <el-form-item v-if="warehouseRole(selectedRole)" label="授权仓库" required>
          <el-select v-model="selectedWarehouses" multiple filterable placeholder="选择可作业的仓库">
            <el-option v-for="site in warehouseOptions" :key="site.name" :value="site.name" :label="site.name + (site.active ? '' : '（已停用）')" />
          </el-select>
          <small v-if="!warehouseOptions.length">请在该租户的配置中心新增仓库。</small>
          <small v-else>该员工只能在所选仓库处理作业。</small>
        </el-form-item>
        <div class="members-dialog-actions"><el-button :disabled="saving" @click="editingRole = false">取消</el-button>
          <el-button type="primary" native-type="submit" :loading="saving" :disabled="!roleChanged">保存角色</el-button></div>
      </el-form>
    </el-dialog>
    <el-dialog :visible.sync="resetting" title="重置成员密码" width="min(460px, 95vw)" :close-on-click-modal="false"
      :close-on-press-escape="!saving" :show-close="!saving" @closed="clearSecret">
      <el-form label-position="top" @submit.native.prevent="reset">
        <p v-if="selected">为 {{ selected.name || selected.code }} 设置新密码。该成员需重新登录。</p>
        <el-form-item label="新密码" required><el-input v-model="draft.password" type="password" show-password maxlength="72" autocomplete="new-password" /></el-form-item>
        <div class="members-dialog-actions"><el-button :disabled="saving" @click="resetting = false">取消</el-button>
          <el-button type="primary" native-type="submit" :loading="saving" :disabled="!validPassword">保存新密码</el-button></div>
      </el-form>
    </el-dialog>
  </main>
</template>

<script>
import { createTenantMember, getTenantMembers, resetTenantMember, updateTenantMember } from '@/api/tenantAccounts'
import TenantCustomRoles from './tenantCustomRoles.vue'

const warehouseRole = role => ['WAREHOUSE', 'WAREHOUSE_ADMIN'].includes(role)
const empty = () => ({ name: '', code: '', password: '', role: 'OPERATIONS', warehouseNames: [] })
const roleAssignment = value => value.startsWith('custom:')
  ? { role: 'CUSTOM', customRoleId: Number(value.slice('custom:'.length)) }
  : { role: value }

export default {
  name: 'TenantMembers',
  components: { TenantCustomRoles },
  data() {
    return { directory: null, draft: empty(), search: '', filter: 'ALL', roleFilter: 'ALL', sequence: 0, loading: false, failed: false,
      creating: false, resetting: false, editingRole: false, managingRoles: false, saving: false, selected: null, selectedRole: '', selectedWarehouses: [] }
  },
  computed: {
    tenantId() { return this.$route.query.tenantId || undefined },
    warehouseOrganization() { return Boolean(this.directory && this.directory.warehouseOrganization) },
    tenantType() {
      if (this.warehouseOrganization) return '仓库租户'
      return this.directory && this.directory.internalTenant ? 'EV.HOME 内部卖家租户' : '电商卖家租户'
    },
    warehouseOptions() { return this.directory && this.directory.warehouses || [] },
    roleChanged() {
      if (!this.selected || !this.selectedRole) return false
      if (this.warehouseRole(this.selectedRole) && !this.selectedWarehouses.length) return false
      const current = this.selected.warehouseNames || []
      return this.selectedRole !== this.roleKey(this.selected) || (this.warehouseRole(this.selectedRole) &&
        (this.selectedWarehouses.length !== current.length || this.selectedWarehouses.some(name => !current.includes(name))))
    },
    roleOptions() {
      if (!this.directory) return []
      const custom = (this.directory.customRoles || []).filter(role => role.active)
        .map(role => ({ code: 'custom:' + role.id, label: role.name, summary: '自定义角色' }))
      return [...(this.directory.roles || []), ...custom]
    },
    roleFilterOptions() {
      const roles = [...this.roleOptions]
      if (this.directory.members.some(row => row.platformOwner)) roles.push({ code: 'PLATFORM_OWNER', label: '平台超级管理员' })
      if (this.directory.members.some(row => row.platformAccount && !row.platformOwner)) {
        roles.push({ code: 'PLATFORM_ADMIN', label: '平台授权管理员' })
      }
      return roles
    },
    full() { return this.directory && this.directory.maxUsers > 0 && this.directory.activeUsers >= this.directory.maxUsers },
    members() {
      const term = this.search.toLowerCase()
      return this.directory.members.filter(row => (this.filter === 'ALL' || row.active === (this.filter === 'ACTIVE')) &&
        (this.roleFilter === 'ALL' || this.roleFilter === this.displayRoleKey(row)) &&
        [row.name, row.code].some(value => String(value || '').toLowerCase().includes(term)))
    },
    validPassword() { return this.draft.password.length >= 8 && !!this.draft.password.trim() },
    canCreate() {
      return !this.full && this.draft.name && /^[a-z0-9][a-z0-9_-]{2,31}$/i.test(this.draft.code) &&
        this.validPassword && (!this.warehouseRole(this.draft.role) || this.draft.warehouseNames.length > 0)
    }
  },
  watch: {
    tenantId() {
      this.creating = false
      this.resetting = false
      this.editingRole = false
      this.managingRoles = false
      this.directory = null
      this.roleFilter = 'ALL'
      this.load()
    }
  },
  created() { this.load() },
  methods: {
    warehouseRole(role) { return this.warehouseOrganization ? role === 'STAFF' : warehouseRole(role) },
    async load() {
      const sequence = ++this.sequence
      this.loading = true
      this.failed = false
      try {
        const { data } = await getTenantMembers(this.tenantId)
        if (sequence === this.sequence) this.directory = data
      } catch (_) { if (sequence === this.sequence) this.failed = true }
      finally { if (sequence === this.sequence) this.loading = false }
    },
    role(row) {
      if (row.role === 'CUSTOM') {
        const custom = (this.directory.customRoles || []).find(role => role.id === row.customRoleId)
        return custom ? custom.name + (custom.active ? '' : '（已停用）') : '角色不可用'
      }
      const current = this.roleOptions.find(option => option.code === row.role)
      if (row.platformAccount) return row.platformOwner ? '平台超级管理员' : '平台授权管理员'
      return current ? current.label : row.admin ? '租户管理员' : '通用员工'
    },
    roleKey(row) { return row.role === 'CUSTOM' ? 'custom:' + row.customRoleId : row.role },
    displayRoleKey(row) {
      if (row.platformAccount) return row.platformOwner ? 'PLATFORM_OWNER' : 'PLATFORM_ADMIN'
      return this.roleKey(row)
    },
    roleSummary(code) { return (this.roleOptions.find(option => option.code === code) || {}).summary || '' },
    openCreate() {
      this.draft = { ...empty(), role: this.warehouseOrganization ? 'STAFF' : 'OPERATIONS' }
      this.creating = true
    },
    openRoles(row) {
      this.selected = row
      this.selectedWarehouses = [...(row.warehouseNames || [])]
      const key = this.roleKey(row)
      this.selectedRole = this.roleOptions.some(option => option.code === key) ? key : ''
      this.editingRole = true
    },
    openReset(row) { this.draft = empty(); this.selected = row; this.resetting = true },
    clearSecret() { this.draft.password = '' },
    async submit(operation, message, close) {
      if (this.saving) return
      this.saving = true
      try {
        await operation()
        if (close) this[close] = false
        this.clearSecret()
        this.$message.success(message)
        await this.load()
      } catch (_) { /* The request interceptor displays the error. */ }
      finally { this.saving = false }
    },
    create() {
      if (this.canCreate) return this.submit(() => createTenantMember(this.tenantId,
        { ...this.draft, ...roleAssignment(this.draft.role), warehouseNames: this.warehouseRole(this.draft.role) ? this.draft.warehouseNames : [] }),
        '成员已创建', 'creating')
    },
    reset() {
      if (this.selected && this.validPassword) {
        return this.submit(() => resetTenantMember(this.tenantId, this.selected.id, this.draft.password), '密码已重置', 'resetting')
      }
    },
    async changeStatus(row) {
      const tenant = this.tenantId
      const label = row.active ? '停用' : '恢复'
      try { await this.$confirm(`确定${label}「${row.name || row.code}」的账号？`, `${label}账号`, { type: 'warning' }) } catch (_) { return }
      if (tenant !== this.tenantId) return
      return this.submit(() => updateTenantMember(tenant, row.id, { active: !row.active }), `账号已${label}`)
    },
    changeRole() {
      if (!this.roleChanged) return
      return this.submit(() => updateTenantMember(this.tenantId, this.selected.id, {
        ...roleAssignment(this.selectedRole), warehouseNames: this.warehouseRole(this.selectedRole) ? this.selectedWarehouses : []
      }), '角色已更新', 'editingRole')
    }
  }
}
</script>

<style scoped>
.members-page { display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; }
.members-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
.members-heading > div { min-width: 0; }
.members-heading > div:last-child { display: flex; flex-wrap: wrap; gap: 8px; }
.members-heading .el-button { margin-left: 0; }
.members-heading h1 { margin: 0; font-size: 25px; color: var(--erp-ink); }
.members-heading p { margin: 7px 0 0; color: var(--erp-muted); }
.members-scope { display: flex; align-items: center; flex-wrap: wrap; gap: 7px 10px; }
.members-tenant-type, .member-role { display: inline-flex; align-items: center; min-height: 25px; padding: 0 8px; border: 1px solid var(--erp-line); border-radius: 7px; color: var(--erp-ink); font-size: 12px; }
.member-role-platform { color: var(--erp-primary-hover); border-color: var(--erp-accent-line); background: var(--erp-soft); }
.members-panel { min-width: 0; min-height: 140px; padding: 16px; border: 1px solid var(--erp-line); border-radius: var(--erp-radius); background: var(--erp-surface); }
.members-toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
.members-toolbar .el-form-item { margin: 0; }
.members-toolbar .el-select { max-width: 162px; }
.members-panel small { display: block; color: var(--erp-muted); }
.member-actions { display: flex; flex-wrap: wrap; gap: 12px; }
.member-actions .el-button { margin-left: 0; }
.members-dialog-actions { display: flex; justify-content: flex-end; }
</style>
