<template>
    <div class="home erp-workspace" :class="{ 'sidebar-compact': !sidebar.opened && !isMobile }">
        <a v-show="!mobileMenuOpen" class="skip-link" href="#workspace-content" @click.prevent="$refs.menu_content.focus()">跳到页面内容</a>
        <button v-if="mobileMenuOpen" class="menu-backdrop" type="button" tabindex="-1" aria-hidden="true" @click="closeMobileMenu"></button>
        <left-menu ref="navigation" :mobile="isMobile" :open="mobileMenuOpen" @close="closeMobileMenu"
            @navigate="closeMobileMenu" @keydown.native="handleMenuKey"></left-menu>
        <div class="menu_right" ref="menu_right" :inert="mobileMenuOpen ? '' : null">
            <head-nav ref="header" :mobile="isMobile" :menu-open="mobileMenuOpen" @toggle-menu="openMobileMenu"></head-nav>
            <div id="workspace-content" class="menu_content" ref="menu_content" tabindex="-1">
                <bread v-if="hasBreadcrumb"></bread>
                <div class="workspace-route" :class="{ 'workspace-route--under-breadcrumb': hasBreadcrumb }">
                    <router-view class="workspace-route-page"></router-view>
                </div>
            </div>
            <footerNav></footerNav>
            <backTop :ele="$refs.menu_right"></backTop>
        </div>
    </div>
</template>
<script>
    import { mapGetters } from 'vuex'
    import { displayAccent } from '@/utils/workspaceAppearance'
    import { gsap } from 'gsap'

    import HeadNav from './headNav.vue';
	import LeftMenu from './leftMenu.vue';
	import Bread from './bread.vue';
	import FooterNav from './footerNav.vue';
	import backTop from 'cps/backTop';

    export default {
        name: 'home',
        data(){
            return {
                chatUnreadTimer: null,
                mobileBreakpoint: window.matchMedia('(max-width: 760px)'),
                isMobile: false,
                mobileMenuOpen: false
            }
        },
        computed:{
            ...mapGetters(['sidebar', 'chatUnreadCount', 'hasFeature', 'workspaceAccent']),
            hasBreadcrumb() { return !['marketplaceFulfillment', 'shippedOrders', 'workspaceHome', 'platformHome'].includes(this.$route.name) }
        },
        components:{
            HeadNav,
            LeftMenu,
            Bread,
            FooterNav,
            backTop
        },
        mounted (){
            this.drawerMotion = gsap.matchMedia()
            this.syncViewport()
            this.mobileBreakpoint.addEventListener('change', this.syncViewport)
            this.refreshChatUnread()
            this.chatUnreadTimer = window.setInterval(this.refreshChatUnread, 15000)
            document.addEventListener('visibilitychange', this.handleVisibilityChange)
        },
        beforeDestroy(){
            this.drawerMotion.revert()
            document.documentElement.style.removeProperty('--erp-theme-accent')
            this.mobileBreakpoint.removeEventListener('change', this.syncViewport)
            if(this.chatUnreadTimer) window.clearInterval(this.chatUnreadTimer)
            document.removeEventListener('visibilitychange', this.handleVisibilityChange)
        },
        watch:{
            workspaceAccent: {
                immediate: true,
                handler(accent) {
                    document.documentElement.style.setProperty('--erp-theme-accent', displayAccent(accent))
                }
            },
            chatUnreadCount(){
                this.updateBrowserTabTitle()
            },
            '$route.fullPath'(){
                this.$nextTick(() => window.setTimeout(this.updateBrowserTabTitle, 0))
            }
        },
        methods:{
            syncViewport() {
                this.isMobile = this.mobileBreakpoint.matches
                if (!this.isMobile && this.mobileMenuOpen) {
                    this.mobileMenuOpen = false
                    this.drawerMotion.revert()
                }
            },
            openMobileMenu() {
                this.mobileMenuOpen = true
                this.$nextTick(() => {
                    const button = this.$refs.navigation && this.$refs.navigation.$refs.closeButton
                    if (!button || !this.mobileMenuOpen) return
                    button.focus()
                    this.drawerMotion.add('(prefers-reduced-motion: no-preference)', () => {
                        gsap.from(this.$refs.navigation.$el, { x: -28, opacity: .72, duration: .25,
                            ease: 'power2.out', clearProps: 'transform,opacity' })
                    })
                })
            },
            closeMobileMenu() {
                if (!this.mobileMenuOpen) return
                this.mobileMenuOpen = false
                this.drawerMotion.revert()
                this.$nextTick(() => {
                    const button = this.$refs.header && this.$refs.header.$refs.menuToggle
                    if (button) button.focus()
                })
            },
            handleMenuKey(event) {
                if (!this.mobileMenuOpen) return
                if (event.key === 'Escape') {
                    event.preventDefault()
                    this.closeMobileMenu()
                    return
                }
                if (event.key !== 'Tab') return
                const focusable = this.$refs.navigation.$el.querySelectorAll('button, a[href]')
                const first = focusable[0]
                const last = focusable[focusable.length - 1]
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault()
                    last.focus()
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault()
                    first.focus()
                }
            },
            async refreshChatUnread(){
                if(document.hidden || !this.hasFeature('CHAT')) return
                try {
                    await this.$store.dispatch('refreshChatUnread')
                } catch (error) {
                    // 后台计数失败时保留上次结果，下一轮自动重试。
                }
            },
            handleVisibilityChange(){
                if(!document.hidden) this.refreshChatUnread()
            },
            updateBrowserTabTitle(){
                const baseTitle = String(document.title || 'Bayline Partner').replace(/^\(\d+\+?\)\s*/, '')
                const count = Number(this.chatUnreadCount || 0)
                document.title = count > 0 ? `(${count > 99 ? '99+' : count}) ${baseTitle}` : baseTitle
            }
        }
    }
</script>
<style scoped>
.home {
  --sidebar-width: 218px;
  display: grid;
  grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
  width: 100%;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
}
.home.sidebar-compact { --sidebar-width: 64px; }
.menu_right { overflow: auto; min-width: 0; min-height: 0; background: var(--erp-canvas); }
.menu_content { position: relative; min-height: calc(100vh - 110px); scroll-margin-top: 60px; }
.menu_content:focus-visible { outline-offset: -2px; }
.skip-link { position: fixed; top: 8px; left: 8px; padding: 10px 14px; z-index: 50; border-radius: 7px; background: var(--erp-surface); color: var(--erp-primary); transform: translateY(-160%); }
.skip-link:focus { transform: translateY(0); }
.menu-backdrop { position: fixed; inset: 0; z-index: 40; width: 100%; height: 100%; background: rgba(15, 23, 42, .4); }
@media (max-width: 760px) {
  .home { grid-template-columns: minmax(0, 1fr); }
}
</style>
