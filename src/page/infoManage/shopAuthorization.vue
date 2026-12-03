<template>
  <main class="shop-authorization">
    <header>
      <h1>店铺授权</h1>
      <p>管理当前租户的 Shopee、TikTok Shop 和 Ozon 店铺。</p>
    </header>
    <section class="authorization-panel" aria-label="按平台管理店铺授权">
      <el-tabs v-model="activePlatform">
        <el-tab-pane v-if="allowedPlatforms.includes('shopee')" label="Shopee" name="shopee" lazy><shopee-shop-authorization /></el-tab-pane>
        <el-tab-pane v-if="allowedPlatforms.includes('tiktok')" label="TikTok Shop" name="tiktok" lazy><tiktok-shop-authorization /></el-tab-pane>
        <el-tab-pane v-if="allowedPlatforms.includes('ozon')" label="Ozon" name="ozon" lazy><ozon-shop-settings /></el-tab-pane>
      </el-tabs>
    </section>
  </main>
</template>

<script>
import ShopeeShopAuthorization from './shopeeShopAuthorization.vue'
import TiktokShopAuthorization from './tiktokShopAuthorization.vue'
import OzonShopSettings from './ozonShopSettings.vue'

const platforms = ['shopee', 'tiktok', 'ozon']

export default {
  name: 'ShopAuthorization',
  components: { ShopeeShopAuthorization, TiktokShopAuthorization, OzonShopSettings },
  computed: {
    allowedPlatforms() { return platforms.filter(name => this.$store.getters.hasPermission(name.toUpperCase() + '_AUTH')) },
    activePlatform: {
      get() {
        const platform = this.$route.query.platform
        return this.allowedPlatforms.includes(platform) ? platform : this.allowedPlatforms[0]
      },
      set(platform) {
        if (platform !== this.activePlatform) {
          this.$router.replace({ name: 'shopAuthorization', query: { ...this.$route.query, platform } })
        }
      }
    }
  }
}
</script>

<style scoped>
.shop-authorization { min-height: calc(100vh - 138px); padding: 16px clamp(14px, 2vw, 28px) 28px; }
.shop-authorization h1 { margin: 0 0 6px; font-size: clamp(24px, 2.2vw, 33px); }
.shop-authorization p { margin: 0; color: var(--erp-muted); }
.authorization-panel { margin-top: 18px; padding: 0 clamp(12px, 2vw, 22px) 20px; border: 1px solid var(--erp-line); border-radius: var(--erp-radius); background: var(--erp-surface); }
.authorization-panel ::v-deep .el-tabs__item { height: 48px; line-height: 48px; font-weight: 650; }
.authorization-panel ::v-deep .el-tabs__header { margin-bottom: 20px; }
</style>
