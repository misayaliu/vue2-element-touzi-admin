<template>
    <div class="menu_top" ref="menuTop">
        <el-tabs
            v-model="activePath"
            type="card"
            class="workspace-tabs"
            @tab-click="openTab"
            @tab-remove="removeTab">
            <el-tab-pane
                v-for="tab in visitedTabs"
                :key="tab.path"
                :name="tab.path"
                :closable="visitedTabs.length > 1">
                <span slot="label" class="tab-label">
                    <span>{{ tab.title }}</span>
                    <el-badge
                        v-if="tab.isChat && chatUnreadCount > 0"
                        class="chat-unread-badge"
                        :value="chatUnreadCount"
                        :max="99" />
                </span>
            </el-tab-pane>
        </el-tabs>
    </div>
</template>

<script>
import { mapGetters } from 'vuex'
import { resolveRouteTitle } from '@/utils/routeTitle'

const TAB_SESSION_KEY = 'workspace.visitedTabs'

export default {
    name: 'top-menu',
    data() {
        return {
            activePath: '',
            visitedTabs: []
        }
    },
    computed: {
        ...mapGetters(['chatUnreadCount', 'roles', 'hasFeature', 'workspaceScope'])
    },
    created() {
        this.restoreTabs()
        this.syncRouteTab(this.$route)
        this.setLeftInnerMenu()
    },
    methods: {
        restoreTabs() {
            if (!this.workspaceScope) return
            try {
                const value = JSON.parse(window.sessionStorage.getItem(TAB_SESSION_KEY + this.workspaceScope) || '[]')
                this.visitedTabs = Array.isArray(value) ? value.filter(item => {
                    if (!item || !item.path || !item.fullPath) return false
                    const route = this.$router.resolve(item.fullPath).route
                    return route.path === item.path && route.name && route.matched.every(record => {
                        const { roles, excludeRoles, feature, featureAny } = record.meta
                        return (!roles || roles.some(role => this.roles.includes(role))) &&
                            (!excludeRoles || !excludeRoles.some(role => this.roles.includes(role))) &&
                            (!feature || this.hasFeature(feature)) &&
                            (!featureAny || featureAny.some(item => this.hasFeature(item)))
                    })
                }) : []
            } catch (error) {
                this.visitedTabs = []
            }
        },
        persistTabs() {
            if (!this.workspaceScope) return
            try {
                window.sessionStorage.setItem(TAB_SESSION_KEY + this.workspaceScope, JSON.stringify(this.visitedTabs))
            } catch (error) {
                // 页签状态仅用于当前浏览器会话，存储失败不影响页面导航。
            }
        },
        syncRouteTab(route) {
            if (!route || !route.path || route.path === '/login') return
            const leaf = route.matched && route.matched.length ? route.matched[route.matched.length - 1] : route
            const tab = {
                path: route.path,
                fullPath: route.fullPath || route.path,
                title: resolveRouteTitle(this, leaf),
                isChat: !!leaf && ['chatAssistant', 'chatAssistantWorkstation'].includes(leaf.name || leaf.path)
            }
            const index = this.visitedTabs.findIndex(item => item.path === tab.path)
            if (index >= 0) this.$set(this.visitedTabs, index, tab)
            else this.visitedTabs.push(tab)
            this.activePath = tab.path
            this.persistTabs()
        },
        openTab(pane) {
            const tab = this.visitedTabs.find(item => item.path === pane.name)
            if (!tab || tab.fullPath === this.$route.fullPath) return
            this.$router.push(tab.fullPath).catch(() => {})
        },
        removeTab(path) {
            if (this.visitedTabs.length <= 1) return
            const index = this.visitedTabs.findIndex(item => item.path === path)
            if (index < 0) return
            const wasActive = this.activePath === path
            this.visitedTabs.splice(index, 1)
            this.persistTabs()
            if (wasActive) {
                const next = this.visitedTabs[Math.min(index, this.visitedTabs.length - 1)]
                if (next) this.$router.push(next.fullPath).catch(() => {})
            }
        },
        setLeftInnerMenu() {
            const parent = this.$route.matched && this.$route.matched[1]
            const leaf = this.$route.matched && this.$route.matched[2]
            if (!parent || !parent.meta) return
            const titleList = parent.meta.titleList
            const currentTitle = titleList && leaf && leaf.meta ? leaf.meta.title : ''
            if (titleList && parent.meta.routerType === 'leftmenu') {
                this.$store.dispatch('ClickLeftInnerMenu', { titleList })
                this.$store.dispatch('ClickTopMenu', { title: currentTitle })
            } else {
                this.$store.dispatch('ClickLeftInnerMenu', { titleList: [] })
                this.$store.dispatch('ClickTopMenu', { title: '' })
            }
        },
        handleRouteChange(route) {
            this.syncRouteTab(route)
            this.setLeftInnerMenu()
        }
    },
    watch: {
        '$route': 'handleRouteChange'
    }
}
</script>

<style lang="less" scoped>
.menu_top {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    padding: 0 12px 0 0;
    box-sizing: border-box;
}
.workspace-tabs {
    width: 100%;
}
.workspace-tabs /deep/ .el-tabs__header {
    height: 60px;
    margin: 0;
    border-bottom: 0;
}
.workspace-tabs /deep/ .el-tabs__nav-wrap,
.workspace-tabs /deep/ .el-tabs__nav-scroll {
    height: 60px;
}
.workspace-tabs /deep/ .el-tabs__nav-prev,
.workspace-tabs /deep/ .el-tabs__nav-next {
    line-height: 60px;
}
.workspace-tabs /deep/ .el-tabs__nav {
    margin-top: 13px;
    border: 0 !important;
}
.workspace-tabs /deep/ .el-tabs__item {
    height: 34px;
    line-height: 33px;
    margin-right: 7px;
    padding: 0 13px;
    color: var(--erp-muted);
    background: transparent;
    border: 1px solid transparent !important;
    border-radius: 7px;
}
.workspace-tabs /deep/ .el-tabs__item:hover {
    color: var(--erp-primary-hover);
    background: var(--erp-soft);
}
.workspace-tabs /deep/ .el-tabs__item.is-active {
    color: var(--erp-primary-hover);
    background: var(--erp-soft);
    border-color: var(--erp-accent-line) !important;
    font-weight: 600;
}
.workspace-tabs /deep/ .el-tabs__content {
    display: none;
}
.tab-label {
    display: inline-flex;
    align-items: center;
}
.chat-unread-badge {
    margin-left: 7px;
    line-height: 1;
}
</style>
