<template>
  <aside id="workspace-navigation" class="workspace-sidebar" :class="{ 'drawer-open': open }"
    aria-label="主菜单" :role="mobile && open ? 'dialog' : null" :aria-modal="mobile && open ? 'true' : null">
    <div class="brand">
      <img :src="workspaceLogo" alt="" @error="logoFailed = true" />
      <div class="brand-text"><strong :title="workspaceName">{{ workspaceName }}</strong><small>{{ brandName }}</small></div>
      <button v-if="mobile && open" ref="closeButton" type="button" class="close-menu" aria-label="关闭菜单" @click="$emit('close')">
        <i class="el-icon-close" aria-hidden="true"></i>
      </button>
    </div>
    <nav class="sidebar-navigation">
      <div v-for="group in groups" :key="group.title" class="nav-group">
        <div v-if="group.title !== '首页'" class="nav-group-title">{{ group.title }}</div>
        <router-link v-for="item in group.items" :key="item.path" :to="item.path" :title="item.title"
          :aria-label="item.title" :aria-current="$route.path === item.path ? 'page' : null"
          :class="{ 'is-active': $route.path === item.path }" class="nav-link" @click.native="$emit('navigate')">
          <i :class="item.icon" aria-hidden="true"></i>
          <span class="nav-title">{{ item.title }}</span>
          <span v-if="item.isChat && chatUnreadCount" class="unread">{{ chatUnreadCount > 99 ? '99+' : chatUnreadCount }}</span>
        </router-link>
      </div>
    </nav>
  </aside>
</template>

<script>
import { mapGetters } from 'vuex'
import { brandLogo, brandChineseName, brandName } from '@/utils/brand'
import { warehouseLogoUrl } from '@/api/warehouseNetwork'
import { workspaceNavigation } from '@/utils/workspaceNavigation'

export default {
  name: 'LeftMenu',
  props: { mobile: Boolean, open: Boolean },
  data() { return { brandName, logoFailed: false } },
  computed: {
    ...mapGetters(['permission_routers', 'chatUnreadCount', 'warehouseBrand']),
    workspaceName() { return this.warehouseBrand && this.warehouseBrand.name ? this.warehouseBrand.name : brandChineseName },
    workspaceLogo() {
      return !this.logoFailed && this.warehouseBrand && this.warehouseBrand.logoVersion ?
        warehouseLogoUrl(null, this.warehouseBrand.logoVersion) : brandLogo
    },
    groups() {
      return workspaceNavigation(this, this.permission_routers)
    }
  },
  watch: { warehouseBrand() { this.logoFailed = false } }
}
</script>

<style scoped>
.workspace-sidebar { display: flex; flex-direction: column; min-height: 0; min-width: 0; background: var(--erp-surface); color: var(--erp-ink); border-right: 1px solid var(--erp-line); }
.brand { min-height: 60px; display: flex; gap: 11px; align-items: center; padding: 0 16px; border-bottom: 1px solid var(--erp-line); }
.brand img { width: 32px; height: 32px; border-radius: 6px; object-fit: contain; flex-shrink: 0; }
.brand-text { display: grid; gap: 3px; white-space: nowrap; min-width: 0; }
.brand-text strong { font-size: 16px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; }
.brand-text small { color: var(--erp-muted); font-size: 11px; }
.sidebar-navigation { padding: 8px 11px 18px; overflow: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--erp-line) transparent; }
.nav-group { margin-top: 15px; }
.nav-group-title { margin: 0 10px 5px; font-size: 12px; font-weight: 600; color: var(--erp-muted); }
.nav-link { display: flex; align-items: center; gap: 10px; padding: 0 10px; min-height: 37px; margin: 2px 0; border-radius: 7px; color: var(--erp-muted); text-decoration: none; transition: background-color 150ms, color 150ms; }
.nav-link i { font-size: 16px; flex-shrink: 0; width: 17px; text-align: center; }
.nav-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
.nav-link:hover { background: var(--erp-canvas); color: var(--erp-ink); }
.nav-link.is-active { background: var(--erp-soft); color: var(--erp-primary-hover); font-weight: 650; }
.unread { margin-left: auto; border-radius: 8px; padding: 1px 5px; color: var(--erp-primary-hover); background: var(--erp-soft); font-size: 11px; }
.sidebar-compact .brand { padding: 0; justify-content: center; }
.sidebar-compact .brand-text,.sidebar-compact .nav-group-title,.sidebar-compact .nav-title,.sidebar-compact .unread { display: none; }
.sidebar-compact .sidebar-navigation { padding-inline: 8px; }
.sidebar-compact .nav-link { padding: 0; justify-content: center; }
@media (max-width: 760px) {
  .workspace-sidebar { display: none; position: fixed; z-index: 41; inset: 0 auto 0 0; width: min(320px, 86vw); box-shadow: var(--erp-shadow-raised); }
  .workspace-sidebar.drawer-open { display: flex; }
  .nav-link { min-height: 44px; }
  .close-menu { display: grid; place-items: center; margin-left: auto; width: 44px; height: 44px; border-radius: 7px; background: transparent; color: var(--erp-ink); cursor: pointer; font-size: 19px; }
  .close-menu:hover { background: var(--erp-canvas); }
}
</style>
