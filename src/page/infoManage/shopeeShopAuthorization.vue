<template>
  <div class="shopee-auth-page">
    <div class="page-heading">
      <div>
        <h2>Shopee</h2>
        <p>{{ autoRenewal ? '连接后自动续签，可在这里查看店铺状态。' : '查看店铺连接、续签和凭证到期时间。' }}</p>
      </div>
      <div class="actions">
        <el-button icon="el-icon-refresh" :loading="loading" @click="loadShops">刷新</el-button>
        <a v-if="available" :href="authorizationUrl()" target="_blank" rel="noopener noreferrer" class="el-button el-button--primary" @click="awaitingAuthorization = true">
          <i class="el-icon-plus" aria-hidden="true" /> 授权新店铺
        </a>
      </div>
    </div>

    <el-alert v-if="available" title="在新标签页登录 Shopee，选择要连接的站点店铺并确认。授权完成后回到这页查看状态。"
      type="info" :closable="false" show-icon class="notice" />
    <el-alert v-else-if="!loading" title="Shopee 授权入口暂不可用，请重试或联系平台管理员。"
      type="warning" :closable="false" show-icon class="notice" />

    <el-table v-loading="loading" :data="shops" border stripe empty-text="当前租户还没有授权 Shopee 店铺">
      <el-table-column prop="shopId" label="Shopee 店铺 ID" min-width="130" />
      <el-table-column label="最近授权" min-width="150">
        <template slot-scope="scope">{{ formatDate(scope.row.authorizedAt) }}</template>
      </el-table-column>
      <el-table-column label="最近续签" min-width="150" v-slot="{ row }">{{ formatDate(row.renewedAt) }}</el-table-column>
      <el-table-column label="访问凭证到期" min-width="150" v-slot="{ row }">{{ formatDate(row.accessExpiresAt) }}</el-table-column>
      <el-table-column label="连接状态" min-width="125" v-slot="{ row }">
        <el-tag :type="connection(row).type" size="mini">{{ connection(row).label }}</el-tag>
      </el-table-column>
      <el-table-column label="操作" width="105" v-slot="{ row }">
        <a v-if="available && ['REAUTH_REQUIRED', 'RECONNECT'].includes(row.credentialState)" :href="authorizationUrl(row.shopId)" target="_blank" rel="noopener noreferrer"
          class="el-button el-button--text" @click="awaitingAuthorization = true">重新授权</a>
      </el-table-column>
    </el-table>
  </div>
</template>

<script>
import { appUrl } from '@/utils/env'
import { getShopeeAuthorizationWorkspace } from '@/api/shopeeOAuth'

const states = {
  LEGACY: { label: '旧续签渠道', type: 'info' },
  ENROLLING: { label: '待接管', type: 'info' },
  READY: { label: '自动续签', type: 'success' },
  RETRY: { label: '续签待重试', type: 'warning' },
  REAUTH_REQUIRED: { label: '需重新授权', type: 'danger' },
  RECONNECT: { label: '需重新连接', type: 'warning' },
  SUSPENDED: { label: '自动续签暂停', type: 'warning' }
}

export default {
  name: 'ShopeeShopAuthorization',
  data() { return { loading: false, available: false, autoRenewal: false, shops: [], awaitingAuthorization: false } },
  created() { this.loadShops() },
  mounted() { window.addEventListener('focus', this.refreshAfterAuthorization) },
  beforeDestroy() { window.removeEventListener('focus', this.refreshAfterAuthorization) },
  methods: {
    async loadShops() {
      if (this.loading) return
      this.loading = true
      try {
        const { data } = await getShopeeAuthorizationWorkspace()
        this.available = data.available
        this.autoRenewal = data.autoRenewal
        this.shops = data.shops || []
      } catch (_) { /* The API interceptor displays the error. */ }
      finally { this.loading = false }
    },
    authorizationUrl(shopId) {
      const base = (appUrl || '').replace(/\/$/, '')
      const query = shopId ? `?shopId=${encodeURIComponent(shopId)}` : ''
      return `${base}/api/shopee/oauth/start${query}`
    },
    refreshAfterAuthorization() {
      if (!this.awaitingAuthorization) return
      this.loadShops()
    },
    connection(row) { return states[row.credentialState] || states.LEGACY },
    formatDate(value) {
      if (!value) return '—'
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return String(value)
      return date.toLocaleString()
    }
  }
}
</script>

<style scoped>
.page-heading { display: flex; align-items: center; justify-content: space-between; gap: 20px; margin-bottom: 18px; }
.page-heading h2 { margin: 0 0 6px; font-size: 20px; }
.page-heading p { margin: 0; color: var(--erp-muted); line-height: 1.6; }
.actions { display: flex; flex-shrink: 0; gap: 10px; }
.notice { margin-bottom: 18px; }
@media (max-width: 700px) { .page-heading { align-items: flex-start; flex-direction: column; } .actions { width: 100%; } }
</style>
