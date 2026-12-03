<template>
  <main class="settings-center">
    <header>
      <h1>配置中心</h1>
      <p>管理当前租户的仓库、成本规则、消息通知和店铺授权。</p>
    </header>

    <section v-if="canViewPacking" v-loading="loading">
    <div v-if="loadError" class="load-error">
      <el-alert title="配置加载失败" type="error" :closable="false" show-icon />
      <el-button @click="load">重试</el-button>
    </div>

    <section v-else-if="ready" class="settings-card" aria-labelledby="packing-cost-title">
      <header class="card-heading">
        <h2 id="packing-cost-title">打包成本</h2>
        <p>适用于 Shopee 和 TikTok 的利润计算，金额单位为人民币。</p>
      </header>
      <div class="cost-layout">
        <el-form label-position="top" :model="form" :disabled="saving || !canEditPacking">
          <el-form-item label="计价方式">
            <el-radio-group v-model="form.mode" aria-label="计价方式">
              <el-radio-button label="FIXED">固定费用</el-radio-button>
              <el-radio-button label="TIERED">按商品件数</el-radio-button>
            </el-radio-group>
          </el-form-item>
          <el-form-item v-if="form.mode === 'FIXED'" label="每单费用（元）">
            <el-input-number v-model="form.fixedFee" :min="0" :max="maxAmount" :step="0.5" :precision="2" aria-label="每单费用" />
          </el-form-item>
          <template v-else>
            <el-form-item label="首件费用（元）">
              <el-input-number v-model="form.firstItemFee" :min="0" :max="maxAmount" :step="0.5" :precision="2" aria-label="首件费用" />
            </el-form-item>
            <el-form-item label="每增加一件（元）">
              <el-input-number v-model="form.additionalItemFee" :min="0" :max="maxAmount" :step="0.5" :precision="2" aria-label="每增加一件的费用" />
            </el-form-item>
          </template>
        </el-form>
        <aside class="cost-preview" aria-label="打包费用预览">
          <h3>费用预览</h3>
          <dl><div v-for="quantity in [1, 2, 3, 5]" :key="quantity">
            <dt>{{ quantity }} 件商品</dt>
            <dd>{{ preview(quantity) }}</dd>
          </div></dl>
          <p>同一 SKU 买多件也按实际件数计费。没有件数的订单按一件计算。</p>
        </aside>
      </div>
      <footer class="card-footer">
        <p>Shopee 已结算记录保留原成本。TikTok 按付款时生效的打包规则计算。</p>
        <div v-if="canEditPacking">
          <el-button :disabled="!dirty || saving" @click="restore">撤销更改</el-button>
          <el-button type="primary" :disabled="!dirty || !valid" :loading="saving" @click="save">保存设置</el-button>
        </div>
      </footer>
    </section>
    </section>
    <warehouse-directory-settings v-if="canManageWarehouses" />
    <wecom-notification-settings v-if="canViewNotifications" />
    <section v-if="canViewShopSettings && canAuthorizeShops" class="settings-card" aria-labelledby="shop-settings-title">
      <header class="card-heading"><h2 id="shop-settings-title">店铺授权</h2></header>
      <p>集中管理 Shopee、TikTok Shop 和 Ozon 店铺。</p>
      <router-link class="shop-settings-link" :to="{ name: 'shopAuthorization' }">管理店铺授权 <i class="el-icon-arrow-right" aria-hidden="true" /></router-link>
    </section>
  </main>
</template>

<script>
import { getPackingCost, savePackingCost } from '@/api/settings'
import WecomNotificationSettings from './wecomNotificationSettings.vue'
import WarehouseDirectorySettings from './warehouseDirectorySettings.vue'

const defaults = { mode: 'FIXED', fixedFee: 3, firstItemFee: 2.5, additionalItemFee: 0.5 }
const maxAmount = 999999.99

export default {
  name: 'SettingsCenter',
  components: { WecomNotificationSettings, WarehouseDirectorySettings },
  data() {
    return { loading: false, saving: false, ready: false, loadError: false, saved: null, form: { ...defaults }, maxAmount }
  },
  computed: {
    canViewPacking() { return this.$store.getters.hasFeature('PROFIT') },
    canManageWarehouses() { return this.$store.getters.roles.includes('warehouse-staff') && this.$store.getters.roles.includes('tenant-admin') },
    canEditPacking() { return this.$store.getters.hasPermission('FINANCE_WRITE') },
    canAuthorizeShops() { return this.$store.getters.roles.includes('shop-authorizer') },
    canViewNotifications() { return this.$store.getters.hasFeature('TODO') || this.$store.getters.hasFeature('ORDERS') },
    canViewShopSettings() { return this.$store.getters.hasFeature('SYSTEM') },
    dirty() {
      return this.saved && Object.keys(defaults).some(key => this.form[key] !== this.saved[key])
    },
    valid() {
      const fields = this.form.mode === 'FIXED' ? ['fixedFee'] : ['firstItemFee', 'additionalItemFee']
      return fields.every(key => Number.isFinite(this.form[key]) && this.form[key] >= 0 && this.form[key] <= maxAmount)
    }
  },
  created() { if (this.canViewPacking) this.load() },
  methods: {
    async load() {
      this.loading = true
      this.loadError = false
      try {
        const response = await getPackingCost()
        this.apply(response.data)
        this.ready = true
      } catch (_) {
        this.loadError = true
      } finally {
        this.loading = false
      }
    },
    apply(data) {
      this.saved = { ...defaults }
      Object.keys(defaults).forEach(key => {
        if (data && data[key] != null) this.saved[key] = data[key]
      })
      this.restore()
    },
    restore() { this.form = { ...this.saved } },
    preview(quantity) {
      if (!this.valid) return '—'
      const amount = this.form.mode === 'FIXED'
        ? this.form.fixedFee : this.form.firstItemFee + (quantity - 1) * this.form.additionalItemFee
      return `¥ ${amount.toFixed(2)}`
    },
    async save() {
      if (!this.dirty || !this.valid || this.saving) return
      this.saving = true
      try {
        const response = await savePackingCost(this.form)
        this.apply(response.data)
        this.$message.success('打包成本设置已保存')
      } catch (_) {
        // The request interceptor reports the error and the draft stays editable.
      } finally {
        this.saving = false
      }
    }
  }
}
</script>

<style scoped>
.settings-center { min-height: calc(100vh - 138px); padding: 16px 28px 26px; color: var(--erp-ink); }
.settings-center h1 { margin: 0 0 6px; font-size: clamp(24px, 2.2vw, 33px); font-weight: 750; }
.settings-center p { margin: 0; color: var(--erp-muted); font-size: 13px; line-height: 1.6; }
.settings-card { max-width: 980px; margin-top: 18px; padding: 20px; background: var(--erp-surface); border: 1px solid var(--erp-line); border-radius: var(--erp-radius); }
.card-heading h2 { margin: 0 0 4px; font-size: 19px; }
.cost-layout { display: grid; grid-template-columns: minmax(220px, 1fr) minmax(220px, 1fr); gap: 28px; margin: 22px 0; align-items: start; }
.cost-preview { padding: 16px 20px; border-radius: 9px; background: var(--erp-soft); }
.cost-preview h3 { margin: 0; font-size: 15px; }
.cost-preview dl { margin: 10px 0; }
.cost-preview dl div { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #dce5f1; }
.cost-preview dd { margin: 0; font-weight: 600; color: var(--erp-primary); font-variant-numeric: tabular-nums; }
.card-footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding-top: 16px; border-top: 1px solid #e4eaf3; }
.load-error { display: flex; align-items: center; gap: 12px; margin-top: 20px; }
.shop-settings-link { display: inline-block; margin-top: 12px; padding: 8px 12px; color: var(--erp-primary); border: 1px solid var(--erp-line); border-radius: 7px; }
.shop-settings-link:hover,.shop-settings-link:focus-visible { background: var(--erp-soft); }
@media (max-width: 760px) { .settings-center { padding-inline: 14px; } .cost-layout { grid-template-columns: 1fr; } }
</style>
