<template>
  <main class="announcement-center workspace-wrap">
    <header class="page-heading">
      <h1>公告中心</h1>
      <router-link v-if="roles.includes('platform-owner')" :to="{ name: 'workspaceContent', query: { kind: 'ANNOUNCEMENT' } }" class="workspace-action">
        <i class="el-icon-setting" aria-hidden="true"></i> 管理平台公告
      </router-link>
      <router-link v-else-if="roles.includes('warehouse-network-manager')" :to="{ name: 'warehouseAnnouncementsAdmin' }" class="workspace-action">
        <i class="el-icon-edit-outline" aria-hidden="true"></i> 发布仓库公告
      </router-link>
    </header>

    <el-radio-group v-model="source" size="small" class="source-tabs" aria-label="公告来源" @change="changeSource">
      <el-radio-button label="">全部公告</el-radio-button>
      <el-radio-button label="PLATFORM">平台公告</el-radio-button>
      <el-radio-button label="WAREHOUSE">仓库公告</el-radio-button>
    </el-radio-group>
    <div class="announcement-panels">
      <section class="panel inbox" aria-label="公告列表">
        <div class="inbox-toolbar">
          <el-radio-group v-model="filter" size="small" aria-label="公告筛选" @change="changeFilter">
            <el-radio-button label="ALL">全部</el-radio-button>
            <el-radio-button label="UNREAD">未读</el-radio-button>
          </el-radio-group>
          <el-button v-if="total" type="text" size="small" :loading="markingAll" :disabled="loading" @click="readAll">全部标为已读</el-button>
        </div>
        <div v-if="listError" class="empty" role="status">
          公告暂时无法加载。<el-button type="text" @click="loadList">重试</el-button>
        </div>
        <div v-else-if="!items.length" class="empty" role="status">
          {{ loading ? '正在加载公告…' : filter === 'UNREAD' ? '没有未读公告' : '暂无已发布的公告' }}
        </div>
        <ol v-else class="inbox-list" :aria-busy="loading">
          <li v-for="item in items" :key="item.card.id">
            <router-link :to="link(item.card.id)" :class="['message-link', { selected: item.card.id === selectedId }]"
              :aria-current="item.card.id === selectedId ? 'true' : null" @click.native="focusDetail">
              <span :class="['marker', { unread: !item.read }]" aria-hidden="true"></span>
              <span class="message-label">
                <strong>{{ item.card.title }}</strong>
                <small>{{ sourceLabel(item.card) }} · {{ formatDate(item.card.startsAt) }}<span v-if="!item.read"> · 未读</span></small>
              </span>
              <i class="el-icon-arrow-right" aria-hidden="true"></i>
            </router-link>
          </li>
        </ol>
        <el-pagination v-if="total > pageSize" class="pager" :current-page="page" :page-size="pageSize" :total="total"
          :pager-count="5" layout="prev, pager, next" @current-change="goPage" />
      </section>

      <section ref="detail" tabindex="-1" class="panel detail" aria-label="公告详情" :aria-busy="loadingDetail">
        <div v-if="detailError" class="empty" role="status">
          {{ detailError }} <el-button type="text" @click="loadDetail">刷新</el-button>
        </div>
        <div v-else-if="!detail" class="empty reader-empty">
          <i class="el-icon-document" aria-hidden="true"></i>
          {{ loadingDetail ? '正在加载公告…' : '选择一条公告查看详情' }}
        </div>
        <article v-else :key="detail.card.id" v-workspace-enter>
          <div class="detail-meta">
            <el-tag size="mini" effect="plain">{{ sourceLabel(detail.card) }}</el-tag>
            <time :datetime="new Date(detail.card.startsAt).toISOString()">{{ formatDate(detail.card.startsAt) }}</time>
            <el-tag v-if="detail.card.endsAt && detail.card.endsAt <= Date.now()" size="mini" type="info" effect="plain">已结束</el-tag>
          </div>
          <h2>{{ detail.card.title }}</h2>
          <p class="body">{{ detail.card.body }}</p>
          <a v-if="detail.card.linkLabel && /^https:\/\//i.test(detail.card.linkUrl || '')" class="external-link"
            :href="detail.card.linkUrl" target="_blank" rel="noopener noreferrer">{{ detail.card.linkLabel }}
            <i class="el-icon-top-right" aria-hidden="true"></i></a>
          <p v-if="readError" class="read-error" role="status">
            未能保存已读状态。<el-button type="text" @click="markSelectedRead">重试</el-button>
          </p>
        </article>
      </section>
    </div>
  </main>
</template>

<script>
import { mapGetters } from 'vuex'
import { getAnnouncements, getAnnouncement, markAnnouncementRead, markAllAnnouncementsRead } from '@/api/workspaceNotices'
import workspaceEnter from '@/utils/workspaceEnter'

const format = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  hourCycle: 'h23'
})

export default {
  directives: { workspaceEnter },
  data() {
    return {
      items: [], detail: null, total: 0, page: 1, pageSize: 12, filter: 'ALL', source: '',
      loading: false, loadingDetail: false, markingAll: false, marking: false,
      listError: false, detailError: '', readError: false, listRequest: 0, detailRequest: 0
    }
  },
  computed: {
    ...mapGetters(['roles']),
    selectedId() {
      const id = Number(this.$route.query.id)
      return Number.isSafeInteger(id) && id > 0 ? id : null
    }
  },
  watch: { selectedId: 'loadDetail' },
  created() {
    this.loadList()
    this.loadDetail()
  },
  beforeDestroy() {
    this.listRequest++
    this.detailRequest++
  },
  methods: {
    link(id) { return { name: 'announcements', query: { id: String(id) } } },
    formatDate(value) { return format.format(value) },
    sourceLabel(card) { return card.source === 'WAREHOUSE' ? card.publisherName || '仓库公告' : '平台公告' },
    changeSource() {
      if (this.selectedId) this.$router.replace({ name: 'announcements' })
      this.goPage(1)
    },
    focusDetail() { this.$nextTick(() => { if (this.$refs.detail) this.$refs.detail.focus() }) },
    changeFilter() { this.goPage(1) },
    goPage(page) { this.page = page; this.loadList() },
    async loadList() {
      const request = ++this.listRequest
      this.loading = true
      this.listError = false
      try {
        const { data } = await getAnnouncements(this.page, this.filter === 'UNREAD', this.source || undefined)
        if (request !== this.listRequest) return
        const last = Math.max(1, Math.ceil(data.total / data.pageSize))
        if (this.page > last) {
          this.goPage(last)
          return
        }
        this.items = data.items
        this.total = data.total
        this.pageSize = data.pageSize
      } catch (_) { if (request === this.listRequest) this.listError = true }
      finally { if (request === this.listRequest) this.loading = false }
    },
    async loadDetail() {
      const request = ++this.detailRequest
      this.detail = null
      this.detailError = ''
      this.readError = false
      this.marking = false
      this.loadingDetail = !!this.selectedId
      if (!this.selectedId) return
      try {
        const { data } = await getAnnouncement(this.selectedId)
        if (request !== this.detailRequest) return
        this.detail = data
        if (!data.read) this.markSelectedRead()
      } catch (error) {
        if (request === this.detailRequest) this.detailError = error.status === 404 ? '公告不存在或已下线。' : '公告详情暂时无法加载。'
      } finally { if (request === this.detailRequest) this.loadingDetail = false }
    },
    async markSelectedRead() {
      if (!this.detail || this.detail.read || this.marking) return
      const request = this.detailRequest
      const { id, revision } = this.detail.card
      this.marking = true
      this.readError = false
      try {
        await markAnnouncementRead(id, revision)
        if (request !== this.detailRequest) return
        this.detail.read = true
        this.$root.$emit('announcement-read')
        this.loadList()
      } catch (_) { if (request === this.detailRequest) this.readError = true }
      finally { if (request === this.detailRequest) this.marking = false }
    },
    async readAll() {
      if (this.markingAll) return
      this.markingAll = true
      const request = this.detailRequest
      try {
        await markAllAnnouncementsRead(this.source || undefined)
        this.$root.$emit('announcement-read')
        if (request !== this.detailRequest) return
        if (this.detail) this.detail.read = true
        this.readError = false
      } catch (_) { /* The request interceptor reports the error. */ }
      finally { this.markingAll = false; this.loadList() }
    }
  }
}
</script>

<style scoped>
.announcement-center { padding-block: 22px 42px; }
.page-heading { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 20px; }
.page-heading h1 { margin: 0; color: var(--erp-ink); font-size: clamp(27px, 2.7vw, 37px); letter-spacing: -.028em; font-weight: 620; }
.external-link { color: var(--erp-primary-hover); font-weight: 620; text-underline-offset: 3px; }
.source-tabs { margin-bottom: 16px; }
.announcement-panels { display: grid; align-items: start; grid-template-columns: minmax(270px, .85fr) minmax(0, 1.5fr); gap: 14px; }
.panel { min-width: 0; border: 1px solid var(--erp-line); background: var(--erp-surface); border-radius: 12px; }
.inbox-toolbar { display: flex; flex-wrap: wrap; gap: 7px; align-items: center; justify-content: space-between; padding: 12px; border-bottom: 1px solid var(--erp-line); }
.inbox-list { margin: 0; padding: 7px; list-style: none; }
.inbox-list li + li { border-top: 1px solid var(--erp-canvas); }
.message-link { display: grid; grid-template-columns: 9px minmax(0, 1fr) 14px; align-items: center; gap: 10px; padding: 12px 10px; color: var(--erp-ink); text-decoration: none; border-radius: 7px; }
.message-link.selected, .message-link:hover { background: var(--erp-soft); }
.message-label { min-width: 0; display: grid; gap: 4px; }
.message-label strong { font-size: 14px; overflow-wrap: anywhere; }
.message-label small, .message-link > i, .detail-meta, .empty { color: var(--erp-muted); }
.marker { width: 8px; height: 8px; border-radius: 50%; }
.marker.unread { background: var(--erp-primary); }
.detail { min-height: 246px; padding: 24px 26px; }
.detail-meta { display: flex; align-items: center; gap: 10px; font-size: 12px; }
.detail h2 { margin: 8px 0 14px; color: var(--erp-ink); font-size: 23px; overflow-wrap: anywhere; }
.body { max-width: 62ch; white-space: pre-wrap; overflow-wrap: anywhere; margin: 0 0 16px; line-height: 1.85; font-size: 15px; }
.empty { padding: 18px; }
.detail .empty { padding: 6px 0; }
.reader-empty { display: flex; align-items: center; gap: 9px; }
.reader-empty i { color: var(--erp-primary); font-size: 20px; }
.pager { padding: 8px 12px 12px; }
.read-error { color: #99283d; }
@media (max-width: 880px) {
  .announcement-panels { grid-template-columns: minmax(0, 1fr); }
  .announcement-center { padding-block: 16px 30px; }
  .detail { padding: 18px; }
  .inbox-toolbar ::v-deep .el-radio-button__inner { min-height: 44px; line-height: 26px; }
  .inbox-toolbar .el-button { min-height: 44px; }
}
</style>
