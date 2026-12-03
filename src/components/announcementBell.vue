<template>
  <router-link :to="{ name: 'announcements' }" class="announcement-bell" :aria-label="label" :title="label">
    <i class="el-icon-bell" aria-hidden="true"></i>
    <span v-if="unread" aria-hidden="true">{{ unread > 99 ? '99+' : unread }}</span>
  </router-link>
</template>

<script>
import { getAnnouncementUnreadCount } from '@/api/workspaceNotices'

export default {
  data() { return { unread: 0, poll: null, request: 0 } },
  computed: {
    label() { return this.unread ? `公告中心，${this.unread} 条未读` : '公告中心' }
  },
  mounted() {
    this.refresh()
    this.poll = window.setInterval(this.refresh, 60000)
    document.addEventListener('visibilitychange', this.refresh)
    this.$root.$on('announcement-read', this.refresh)
    this.$root.$on('workspace-content-saved', this.refresh)
  },
  beforeDestroy() {
    this.request++
    window.clearInterval(this.poll)
    document.removeEventListener('visibilitychange', this.refresh)
    this.$root.$off('announcement-read', this.refresh)
    this.$root.$off('workspace-content-saved', this.refresh)
  },
  methods: {
    async refresh() {
      if (document.hidden) return
      const request = ++this.request
      try {
        const { data } = await getAnnouncementUnreadCount()
        if (request === this.request) this.unread = Number(data) || 0
      } catch (_) { /* Keep the last count when the request fails. */ }
    }
  }
}
</script>

<style scoped>
.announcement-bell { position: relative; display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; min-width: 34px; height: 34px; padding: 0 7px; gap: 3px; border: 1px solid var(--erp-line); border-radius: 7px; background: var(--erp-surface); color: var(--erp-muted); text-decoration: none; }
.announcement-bell i { font-size: 17px; }
.announcement-bell span { padding: 0 4px; border-radius: 8px; font-size: 11px; font-weight: 650; line-height: 16px; color: var(--erp-primary-hover); background: var(--erp-soft); }
.announcement-bell:hover, .announcement-bell.router-link-active { background: var(--erp-soft); color: var(--erp-primary-hover); }
@media (max-width: 760px) {
  .announcement-bell { min-width: 44px; height: 44px; }
}
</style>
