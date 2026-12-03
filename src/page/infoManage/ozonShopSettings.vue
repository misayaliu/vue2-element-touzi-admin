<template>
  <section class="ozon-settings">
    <h2>Ozon</h2>
    <p>使用具备 FBS 订单与履约权限的 Ozon Seller API 凭证。保存时会验证店铺的订单读取权限。</p>
    <section class="shop-settings-card">
      <el-form label-position="top" :disabled="saving" @submit.native.prevent="save">
        <el-form-item label="Client ID"><el-input v-model.trim="draft.clientId" inputmode="numeric" maxlength="19" /></el-form-item>
        <el-form-item label="店铺名称"><el-input v-model.trim="draft.name" maxlength="120" /></el-form-item>
        <el-form-item label="API Key"><el-input v-model.trim="draft.apiKey" type="password" maxlength="300" autocomplete="new-password" /></el-form-item>
        <el-button native-type="submit" type="primary" :loading="saving"
          :disabled="!draft.clientId || !draft.name || !draft.apiKey">验证并保存</el-button>
      </el-form>
      <el-table v-loading="loading" :data="stores" empty-text="尚未授权 Ozon 店铺">
        <el-table-column prop="name" label="已授权店铺" min-width="160" />
        <el-table-column prop="clientId" label="Client ID" min-width="120" />
        <el-table-column label="状态" width="92" v-slot="{ row }"><el-tag size="mini" :type="row.active === false ? 'info' : 'success'">{{ row.active === false ? '已暂停' : '已启用' }}</el-tag></el-table-column>
        <el-table-column label="操作" min-width="140" v-slot="{ row }">
          <el-button type="text" :disabled="saving" @click="draft = { clientId:row.clientId, name:row.name, apiKey:'' }">{{ row.active === false ? '重新授权' : '更新凭证' }}</el-button>
          <el-button v-if="row.active !== false" type="text" :disabled="saving" @click="pause(row)">暂停</el-button>
        </el-table-column>
      </el-table>
    </section>
  </section>
</template>

<script>
import { getOzonShopSettings, pauseOzonShop, saveOzonShop } from '@/api/ozon'

export default {
  data() { return { stores: [], loading: false, saving: false, draft: { clientId: '', name: '', apiKey: '' } } },
  created() { this.load() },
  methods: {
    async load() {
      this.loading = true
      try { this.stores = (await getOzonShopSettings()).data || [] } catch (_) { /* API interceptor reports errors. */ }
      finally { this.loading = false }
    },
    async save() {
      if (this.saving) return
      if (!/^\d{1,19}$/.test(this.draft.clientId)) return this.$message.warning('请输入数字 Client ID')
      this.saving = true
      try {
        await saveOzonShop(this.draft.clientId, { name: this.draft.name, apiKey: this.draft.apiKey })
        this.draft.apiKey = ''
        this.$message.success('Ozon 凭证已验证并保存')
        await this.load()
      } catch (_) { /* API interceptor reports errors. */ } finally { this.saving = false }
    },
    async pause(row) {
      try { await this.$confirm(`暂停「${row.name}」的订单同步和平台履约？`, '暂停店铺', { type: 'warning' }) } catch (_) { return }
      if (this.saving) return
      this.saving = true
      try { await pauseOzonShop(row.clientId); await this.load() }
      catch (_) { /* API interceptor reports errors. */ }
      finally { this.saving = false }
    }
  }
}
</script>

<style scoped>
h2 { margin: 0 0 6px; font-size: 20px; }
p { margin: 0 0 16px; color: var(--erp-muted); }
.shop-settings-card { display: grid; align-items: start; grid-template-columns: minmax(240px, 320px) minmax(0, 1fr); gap: 26px; }
@media (max-width: 860px) { .shop-settings-card { grid-template-columns: 1fr; } }
</style>
