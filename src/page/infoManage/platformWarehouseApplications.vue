<template>
  <main class="platform-applications">
    <h1>入驻申请</h1>
    <el-alert v-if="registrationClosed" title="当前未开放对外入驻，已有仓库申请仍可查看。" type="info" :closable="false" show-icon />
    <warehouse-applications :plans="plans" :can-approve="canApprove" />
  </main>
</template>

<script>
import WarehouseApplications from './warehouseApplications.vue'
import { getSaasLicenseAdminState, getSaasPlans } from '@/api/saasAuthorization'

export default {
  name: 'PlatformWarehouseApplications',
  components: { WarehouseApplications },
  data: () => ({ plans: [], canApprove: false, registrationClosed: false }),
  async created() {
    try {
      const { data } = await getSaasLicenseAdminState()
      this.canApprove = !!(data.platformOwner && data.externalTenantsEnabled)
      this.registrationClosed = !data.externalTenantsEnabled
      if (this.canApprove) this.plans = (await getSaasPlans()).data.filter(plan => Number(plan.active) && plan.planCode !== 'INTERNAL')
    } catch (_) { /* The API client displays failures. */ }
  }
}
</script>

<style scoped>
.platform-applications { padding-bottom: 24px; }
.platform-applications h1 { margin: 0 0 16px; font-size: clamp(24px, 2.8vw, 32px); }
.platform-applications .el-alert { margin-bottom: 14px; }
</style>
