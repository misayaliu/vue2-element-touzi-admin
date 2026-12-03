<template>
  <section v-loading="loading">
    <header class="platform-header">
      <div><h2>TikTok Shop</h2><p>商家授权在新标签页打开。也可以重新同步已授权商家名下的店铺。</p></div>
      <div v-if="!denied" class="platform-actions">
        <el-button icon="el-icon-refresh" :disabled="loading || !!syncing" @click="load">刷新</el-button>
        <form :action="startUrl" method="post" target="_blank" rel="noopener" @submit="awaitingAuthorization = true">
          <input type="hidden" name="csrf" :value="csrf" />
          <el-button type="primary" icon="el-icon-plus" native-type="submit" :disabled="loading || !ready || !csrf">授权新商家</el-button>
        </form>
      </div>
    </header>
    <el-alert v-if="denied" title="当前账号没有 TikTok 店铺授权权限，请联系授权管理员。" type="warning" show-icon :closable="false" />
    <el-alert v-else-if="!loading && loadError" title="TikTok 授权信息加载失败，请刷新重试。" type="error" show-icon :closable="false" />
    <template v-else-if="!denied">
      <el-alert v-if="!loading && !ready" title="TikTok 应用授权配置尚未就绪，请联系平台管理员。" type="warning" show-icon :closable="false" />
      <el-table :data="grants" border empty-text="当前租户还没有授权 TikTok 商家">
        <el-table-column prop="seller_name" label="商家" min-width="160" />
        <el-table-column prop="seller_region" label="地区" width="90" />
        <el-table-column prop="shop_count" label="店铺数" width="90" align="right" />
        <el-table-column label="同步状态" min-width="128">
          <template slot-scope="{ row }"><el-tag size="mini" :type="row.shop_sync_status === 'SYNCED' ? 'success' : 'info'">{{ statusLabel(row.shop_sync_status) }}</el-tag></template>
        </el-table-column>
        <el-table-column label="操作" width="128">
          <template slot-scope="{ row }"><el-button type="text" :loading="syncing === row.id" :disabled="!ready || !!syncing" @click="sync(row.id)">同步店铺</el-button></template>
        </el-table-column>
      </el-table>
    </template>
  </section>
</template>

<script>
import request from '@/utils/axios'
import { appUrl } from '@/utils/env'

const oauthPath = '/api/tiktok/oauth'

export default {
  name: 'TiktokShopAuthorization',
  data() {
    return { ready: false, csrf: '', grants: [], loading: false, syncing: null, denied: false, loadError: false, awaitingAuthorization: false,
      startUrl: (appUrl || '').replace(/\/$/, '') + `${oauthPath}/start` }
  },
  created() { this.load() },
  mounted() { window.addEventListener('focus', this.refreshAfterAuthorization) },
  beforeDestroy() { window.removeEventListener('focus', this.refreshAfterAuthorization) },
  methods: {
    refreshAfterAuthorization() {
      if (!this.awaitingAuthorization) return
      this.awaitingAuthorization = false
      this.load()
    },
    async load() {
      this.loading = true
      this.loadError = false
      try {
        const { data } = await request({ url: `${oauthPath}/workspace`, method: 'get', silentError: true })
        this.ready = !!data.ready
        this.csrf = data.csrf || ''
        this.grants = data.grants || []
        this.denied = false
      } catch (error) {
        this.ready = false
        this.csrf = ''
        this.grants = []
        this.denied = error.status === 403 || error.code === 403
        this.loadError = !this.denied
      } finally { this.loading = false }
    },
    async sync(id) {
      if (this.syncing || !this.ready || !this.csrf) return
      this.syncing = id
      try {
        await request({ url: `${oauthPath}/workspace/sync/${encodeURIComponent(id)}`, method: 'post', timeout: 60000,
          headers: { 'X-TikTok-CSRF': this.csrf } })
        this.$message.success('TikTok 店铺已同步')
        await this.load()
      } catch (_) { /* The API interceptor displays the error. */ }
      finally { this.syncing = null }
    },
    statusLabel(status) { return { SYNCED: '已同步', PENDING: '待同步', FAILED: '同步失败' }[status] || status || '待同步' }
  }
}
</script>

<style scoped>
.platform-header { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; margin-bottom: 16px; }
.platform-header h2 { margin: 0 0 6px; font-size: 20px; }
.platform-header p { margin: 0; color: var(--erp-muted); }
.platform-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.el-alert + .el-table { margin-top: 12px; }
</style>
