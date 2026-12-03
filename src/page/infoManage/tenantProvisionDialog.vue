<template>
  <el-dialog title="开通客户租户" :visible.sync="visible" width="min(680px, 95vw)" :show-close="!saving"
    :close-on-click-modal="false" :close-on-press-escape="!saving" @closed="draft.password = ''">
    <el-form label-position="top" @submit.native.prevent="submit">
      <div class="provision-fields">
        <el-form-item label="组织类型"><el-select v-model="draft.warehouseOrganization">
          <el-option label="电商卖家" :value="false" />
          <el-option label="独立仓库" :value="true" />
        </el-select></el-form-item>
        <el-form-item label="租户名称" required><el-input v-model.trim="draft.tenantName" maxlength="200" /></el-form-item>
        <el-form-item label="租户标识" required><el-input v-model.trim="draft.tenantKey" maxlength="64" placeholder="例如 north-shop" /></el-form-item>
        <el-form-item label="开通套餐" required><el-select v-model="draft.planCode">
          <el-option v-for="plan in plans" :key="plan.planCode" :label="plan.displayName" :value="plan.planCode" />
        </el-select></el-form-item>
        <el-form-item label="授权到期"><el-date-picker v-model="draft.expiresAt" type="datetime"
          value-format="yyyy-MM-dd HH:mm:ss" placeholder="留空时长期有效" /></el-form-item>
        <el-form-item label="首位管理员姓名" required><el-input v-model.trim="draft.adminName" maxlength="64" /></el-form-item>
        <el-form-item label="管理员登录账号" required><el-input v-model.trim="draft.adminCode" maxlength="32" autocomplete="off" /></el-form-item>
      </div>
      <el-form-item label="管理员初始密码" required>
        <el-input v-model="draft.password" maxlength="72" type="password" show-password autocomplete="new-password" />
      </el-form-item>
      <div class="provision-actions">
        <el-button :disabled="saving" @click="visible = false">取消</el-button>
        <el-button type="primary" native-type="submit" :disabled="!valid" :loading="saving">开通租户和账号</el-button>
      </div>
    </el-form>
  </el-dialog>
</template>

<script>
import { provisionTenant } from '@/api/tenantAccounts'

const empty = () => ({ tenantName: '', tenantKey: '', planCode: '', expiresAt: '', adminName: '', adminCode: '', password: '', warehouseOrganization: false })
const identifier = /^[a-z0-9][a-z0-9_-]{2,63}$/i

export default {
  name: 'TenantProvisionDialog',
  props: { plans: { type: Array, default: () => [] } },
  data() { return { visible: false, saving: false, draft: empty() } },
  computed: {
    valid() {
      const { tenantName, tenantKey, planCode, adminName, adminCode, password } = this.draft
      return tenantName && identifier.test(tenantKey) && planCode && adminName &&
        adminCode.length <= 32 && identifier.test(adminCode) && password.length >= 8 && password.trim()
    }
  },
  methods: {
    open() {
      this.draft = { ...empty(), planCode: this.plans.length === 1 ? this.plans[0].planCode : '' }
      this.visible = true
    },
    async submit() {
      if (!this.valid || this.saving) return
      this.saving = true
      try {
        await provisionTenant({ ...this.draft })
        this.draft.password = ''
        this.visible = false
        this.$message.success('租户与首位管理员已开通')
        this.$emit('provisioned')
      } catch (_) { /* The request interceptor displays the error. */ }
      finally { this.saving = false }
    }
  }
}
</script>

<style scoped>
.provision-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 14px; }
.provision-fields .el-select, .provision-fields .el-date-editor { width: 100%; }
.provision-actions { display: flex; justify-content: flex-end; }
@media (max-width: 540px) { .provision-fields { grid-template-columns: 1fr; } }
</style>
