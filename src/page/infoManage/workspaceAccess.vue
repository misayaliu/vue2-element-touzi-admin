<template>
  <main class="workspace-home workspace-wrap">
    <header class="home-heading">
      <div>
        <p class="home-date">{{ today }}</p>
        <h1>工作台</h1>
      </div>
      <router-link v-if="roles.includes('platform-owner')" :to="{ name: 'workspaceContent' }" class="workspace-action">
        <i class="el-icon-setting" aria-hidden="true"></i> 管理工作台内容
      </router-link>
    </header>

    <div v-if="shortcuts.length || activity.length" class="overview" :class="{ 'overview-split': shortcuts.length && activity.length }">
      <section v-if="shortcuts.length" class="quick-work" aria-labelledby="quick-title">
        <h2 id="quick-title">订单与仓配</h2>
        <div class="quick-links">
          <router-link v-for="(item, index) in shortcuts" :key="item.path" :to="item.path" class="quick-link"
            :class="{ 'quick-link-primary': index === 0 }">
            <span class="quick-icon"><i :class="item.icon" aria-hidden="true"></i></span>
            <span class="quick-label">{{ item.title }}</span>
            <i class="el-icon-arrow-right" aria-hidden="true"></i>
          </router-link>
        </div>
      </section>
      <section v-if="activity.length" class="activity" aria-labelledby="activity-title">
        <h2 id="activity-title">需要关注</h2>
        <div class="activity-grid">
          <router-link v-for="item in activity" :key="item.title" :to="item.to" class="activity-card">
            <i :class="item.icon" class="activity-icon" aria-hidden="true"></i>
            <strong>{{ item.count === null ? '—' : item.count }}</strong>
            <span>{{ item.title }}</span>
            <i class="el-icon-arrow-right" aria-hidden="true"></i>
          </router-link>
        </div>
      </section>
    </div>

    <section class="section module-directory" aria-labelledby="module-title">
      <div class="section-heading">
        <h2 id="module-title">{{ directoryText.title }}</h2>
        <div v-if="modules.length" class="module-search">
          <el-input id="workspace-module-search" v-model="search" clearable prefix-icon="el-icon-search" :label="directoryText.search"
            :placeholder="directoryText.search" size="small" />
        </div>
      </div>
      <p v-if="!modules.length" class="empty-state">{{ directoryText.noAccess }}</p>
      <p v-else-if="!matchingModules.length" class="empty-state">{{ directoryText.empty }}</p>
      <template v-else>
        <div v-if="!query && pinnedModules.length" class="favorite-bar">
          <h3>{{ directoryText.favorites }}</h3>
          <div class="favorite-links"><router-link v-for="item in pinnedModules" :key="item.path" :to="item.path" class="pinned-link">
            <i :class="item.icon" aria-hidden="true"></i> {{ item.title }}
          </router-link></div>
        </div>
        <transition-group name="directory-group" tag="div" class="directory-grid">
          <section v-for="group in visibleGroups" :key="group.title" class="directory-panel">
            <header class="directory-panel-head">
              <span class="directory-icon"><i :class="group.items[0].icon" aria-hidden="true"></i></span>
              <h3>{{ group.label }}</h3>
            </header>
            <ul class="directory-items">
              <li v-for="item in group.items" :key="item.path" class="directory-item">
                <router-link :to="item.path" :title="item.title">
                  <i :class="item.icon" aria-hidden="true"></i><span>{{ item.title }}</span>
                </router-link>
                <button type="button" class="pin" :aria-label="directoryText.pin + item.title" :aria-pressed="pins.includes(item.name)"
                  :title="pins.includes(item.name) ? directoryText.unpin : directoryText.pin.trim()" @click="togglePin(item)">
                  <i :class="pins.includes(item.name) ? 'el-icon-star-on' : 'el-icon-star-off'" aria-hidden="true"></i>
                </button>
              </li>
            </ul>
          </section>
        </transition-group>
      </template>
    </section>
    <div v-if="visibleCards.length || feedError || hasDismissedCards || warehouseAds.length" class="home-updates section" :class="{ 'updates-split': warehouseAds.length && (visibleCards.length || feedError || hasDismissedCards) }">
      <section v-if="visibleCards.length || feedError || hasDismissedCards" class="messages" aria-labelledby="message-title">
        <div class="section-heading">
          <h2 id="message-title">公告与消息</h2>
          <router-link :to="{ name: 'announcements' }" class="text-button">查看公告中心 <i class="el-icon-arrow-right" aria-hidden="true"></i></router-link>
        </div>
        <div v-if="hasDismissedCards" class="notice-controls">
          <button type="button" class="text-button" @click="showDismissed = !showDismissed">{{ showDismissed ? '隐藏已收起内容' : '查看已收起内容' }}</button>
        </div>
        <div v-if="visibleCards.length" class="notice-grid">
          <workspace-notice-card v-for="card in visibleCards" :key="card.id" :card="card" :dismissible="!dismissed.includes(cardKey(card))"
            :detail-to="card.kind === 'ANNOUNCEMENT' ? { name: 'announcements', query: { id: String(card.id) } } : null"
            @dismiss="dismiss(card)" />
        </div>
        <p v-if="feedError" class="notice-error" role="status">工作台消息暂时无法加载 <button class="text-button" type="button" @click="loadCards">重试</button></p>
      </section>

      <section v-if="warehouseAds.length" aria-labelledby="warehouse-promo-title">
        <div class="section-heading">
          <h2 id="warehouse-promo-title">仓库推广</h2>
          <router-link :to="{ name: 'warehouseMarket' }" class="text-button">查看全部仓库 <i class="el-icon-arrow-right" aria-hidden="true" /></router-link>
        </div>
        <div class="notice-grid">
          <workspace-notice-card v-for="ad in warehouseAds" :key="ad.id"
            :card="{ kind: 'PROMOTION', typeLabel: ad.region, title: ad.name, body: ad.intro.length > 95 ? ad.intro.slice(0, 95) + '…' : ad.intro }"
            :detail-to="{ name: 'warehouseMarket', query: { org: String(ad.id) } }" detail-label="查看仓库服务" />
        </div>
      </section>
    </div>
  </main>
</template>

<script>
import { mapGetters } from 'vuex'
import { gsap } from 'gsap'
import { getWorkspaceNotices } from '@/api/workspaceNotices'
import { listWarehouseAds } from '@/api/warehouseNetwork'
import WorkspaceNoticeCard from '@/components/workspaceNoticeCard.vue'
import { workspaceNavigation } from '@/utils/workspaceNavigation'

const englishGroups = {
  '订单与仓配': 'Orders & fulfillment', '运营与分析': 'Operations & analytics', '系统配置': 'Settings',
  '平台管理': 'Platform administration', 'EV.HOME 内部工具': 'EV.HOME internal tools', '其他工具': 'Other tools'
}
const moduleCopy = {
  zh: { title: '业务模块', search: '搜索模块', favorites: '我的常用',
    pin: '收藏', unpin: '取消收藏', empty: '没有找到相关模块。', noAccess: '暂无可使用的业务模块，请联系租户管理员。' },
  en: { title: 'Business modules', search: 'Find a module', favorites: 'Favorites',
    pin: 'Favorite ', unpin: 'Remove favorite', empty: 'No matching modules.', noAccess: 'No modules available. Contact your workspace administrator.' }
}

export default {
  components: { WorkspaceNoticeCard },
  data() {
    return { search: '', cards: [], pins: [], dismissed: [], showDismissed: false,
      feedError: false, feedLoading: false, feedTimer: null, warehouseAds: [] }
  },
  computed: {
    ...mapGetters(['permission_routers', 'roles', 'workspaceScope', 'workspaceTodoCount', 'chatUnreadCount']),
    directoryText() { return this.$i18n.locale === 'en' ? moduleCopy.en : moduleCopy.zh },
    today() { return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric', weekday: 'long' }).format(new Date()) },
    groups() { return workspaceNavigation(this, this.permission_routers).filter(group => !group.items.some(item => item.name === 'workspaceHome')) },
    modules() { return this.groups.flatMap(group => group.items) },
    shortcuts() {
      const candidates = this.roles.includes('warehouse-network')
        ? ['partnerWarehouseWork', 'warehouseBusiness', 'warehouseAnnouncementsAdmin']
        : ['marketplaceFulfillment', 'shippedOrders', 'warehouseInventory']
      return candidates.map(name => this.modules.find(item => item.name === name)).filter(Boolean).slice(0, 3)
    },
    query() { return this.search.trim().toLowerCase() },
    visibleGroups() {
      return this.groups.map(group => ({
        ...group,
        label: this.$i18n.locale === 'en' ? englishGroups[group.title] || group.title : group.title,
        items: group.items.filter(item => [group.title, englishGroups[group.title], item.title, item.name]
          .some(value => value && value.toLowerCase().includes(this.query)))
      })).filter(group => group.items.length)
    },
    matchingModules() { return this.visibleGroups.flatMap(group => group.items) },
    pinnedModules() { return this.pins.map(name => this.modules.find(item => item.name === name)).filter(Boolean) },
    activity() {
      const items = []
      if (this.modules.some(item => item.name === 'todoList')) items.push({
        title: '我的未完成待办', count: this.workspaceTodoCount, icon: 'el-icon-document-checked',
        to: { name: 'todoList', query: { mine: '1', status: 'unfinished' } }
      })
      const chat = this.modules.find(item => item.isChat)
      if (chat) items.push({ title: '客服未读', count: this.chatUnreadCount, icon: 'el-icon-chat-dot-round', to: chat.path })
      return items
    },
    visibleCards() { return this.showDismissed ? this.cards : this.cards.filter(card => !this.dismissed.includes(this.cardKey(card))) },
    hasDismissedCards() { return this.cards.some(card => this.dismissed.includes(this.cardKey(card))) }
  },
  mounted() {
    this.entrance = gsap.matchMedia(this.$el)
    this.entrance.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.timeline({ defaults: { ease: 'power2.out', clearProps: 'transform,opacity' } })
        .from('.home-heading, .overview', { y: 10, opacity: .5, duration: .36, stagger: .055 })
        .from('.quick-link, .activity-card', { y: 6, opacity: .65, duration: .27, stagger: .042 }, .13)
        .from('.directory-panel', { y: 9, opacity: .7, duration: .27, stagger: .035 }, .21)
    })
    this.pins = this.read('pins')
    this.dismissed = this.read('dismissed')
    this.loadCards()
    if (this.modules.some(module => module.name === 'warehouseMarket')) {
      listWarehouseAds({ size: 3 }).then(({ data }) => {
        if (Array.isArray(data)) this.warehouseAds = data
      }).catch(() => { this.warehouseAds = [] })
    }
    this.feedTimer = window.setInterval(this.loadCards, 60000)
    document.addEventListener('visibilitychange', this.loadCards)
  },
  beforeDestroy() {
    this.entrance.revert()
    window.clearInterval(this.feedTimer)
    document.removeEventListener('visibilitychange', this.loadCards)
  },
  methods: {
    key(type) { return 'erp.workspace.' + type + '.' + this.workspaceScope },
    read(type) {
      if (!this.workspaceScope) return []
      try {
        const value = JSON.parse(window.localStorage.getItem(this.key(type)) || '[]')
        return Array.isArray(value) ? value.filter(item => typeof item === 'string') : []
      } catch (_) { return [] }
    },
    remember(type, value) {
      if (!this.workspaceScope) return
      try { window.localStorage.setItem(this.key(type), JSON.stringify(value)) } catch (_) { /* Keep the setting for this view. */ }
    },
    async loadCards() {
      if (document.hidden || this.feedLoading) return
      this.feedLoading = true
      try {
        const { data } = await getWorkspaceNotices()
        this.cards = Array.isArray(data) ? data : []
        this.feedError = false
      } catch (_) { this.feedError = true }
      finally { this.feedLoading = false }
    },
    cardKey(card) { return card.id + ':' + card.revision },
    dismiss(card) {
      this.dismissed = [this.cardKey(card), ...this.dismissed].slice(0, 250)
      this.remember('dismissed', this.dismissed)
    },
    togglePin(item) {
      this.pins = this.pins.includes(item.name) ? this.pins.filter(name => name !== item.name) : [...this.pins, item.name]
      this.remember('pins', this.pins)
    }
  }
}
</script>

<style scoped>
.workspace-home {
  --home-dark: #101a2a;
  --home-field: #fff;
  --home-rule: color-mix(in srgb, var(--erp-ink) 10%, var(--erp-surface));
  padding-block: clamp(22px, 4vw, 54px) 54px;
}
.home-heading, .section-heading { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.home-heading { margin-bottom: 23px; flex-wrap: wrap; }
.home-date { margin: 0 0 8px; font-size: 13px; color: var(--erp-muted); }
h1 { margin: 0; color: var(--erp-ink); font-size: clamp(35px, 4.3vw, 60px); font-weight: 740; line-height: 1.05; letter-spacing: -.05em; }
h2 { margin: 0; color: var(--erp-ink); font-size: 19px; font-weight: 690; letter-spacing: -.014em; }

.overview { display: grid; gap: 13px; }
.overview-split { grid-template-columns: minmax(0, 1.53fr) minmax(240px, 1fr); }
.quick-work, .activity { display: flex; flex-direction: column; gap: 17px; justify-content: space-between; min-width: 0; padding: clamp(16px, 2.4vw, 31px); border-radius: 15px; }
.quick-work {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  color: #f7faff;
  background: var(--home-dark);
}
.quick-work::before {
  position: absolute;
  z-index: -1;
  inset: 0;
  content: '';
  background: radial-gradient(ellipse at 100% 0%, color-mix(in srgb, var(--erp-primary) 66%, transparent), transparent 68%);
}
.quick-work h2 { color: inherit; font-size: 21px; }
.quick-links { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 123px), 1fr)); gap: 8px; }
.quick-link {
  min-width: 0;
  min-height: 57px;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  padding: 0 9px;
  border: 1px solid rgba(232,240,255,.23);
  border-radius: 9px;
  background: rgba(222,235,255,.08);
  color: #f7faff;
  font-size: 13px;
  font-weight: 630;
  text-decoration: none;
}
.quick-link-primary { background: #f3f7fe; border-color: #f3f7fe; color: #172238; }
.quick-link:hover { background: rgba(222,235,255,.18); }
.quick-link-primary:hover { background: #fff; }
.quick-link:focus-visible { outline-color: #adc9fb; }
.quick-label { line-height: 1.35; overflow-wrap: anywhere; }
.quick-icon { display: grid; place-items: center; width: 24px; height: 27px; font-size: 16px; }
.quick-link > i { padding-right: 3px; font-size: 12px; }

.activity { border: 1px solid var(--home-rule); background: var(--home-field); }
.activity-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 107px), 1fr)); gap: 0; }
.activity-card {
  position: relative;
  display: grid;
  align-content: start;
  gap: 5px;
  padding: 6px 10px 0;
  min-width: 0;
  min-height: 84px;
  color: var(--erp-ink);
  text-decoration: none;
}
.activity-card:first-child { padding-inline-start: 0; }
.activity-card + .activity-card { border-inline-start: 1px solid var(--home-rule); padding-inline-start: clamp(10px, 1.6vw, 23px); }
.activity-card strong { font-size: clamp(25px, 3.1vw, 39px); font-weight: 690; line-height: 1.06; letter-spacing: -.045em; font-variant-numeric: tabular-nums; }
.activity-card span { color: var(--erp-muted); font-size: 12px; overflow-wrap: anywhere; }
.activity-icon { color: var(--erp-primary); font-size: 15px; }
.activity-card .el-icon-arrow-right { position: absolute; top: 5px; right: 8px; color: var(--erp-muted); }
.activity-card:hover strong { color: var(--erp-primary); }

.section { margin-top: clamp(23px, 3.1vw, 42px); }
.module-search { width: min(58%, 250px); }
.module-search ::v-deep .el-input__inner { height: 42px; border-color: var(--home-rule); border-radius: 9px; }
.directory-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 355px), 1fr));
  align-items: start;
  gap: 11px;
  margin-top: 13px;
}
.directory-panel { min-width: 0; border: 1px solid var(--home-rule); border-radius: 13px; background: var(--home-field); }
.directory-panel-head { display: flex; align-items: center; gap: 9px; padding: 12px 14px; border-bottom: 1px solid var(--home-rule); }
.directory-panel-head h3 { margin: 0; color: var(--erp-ink); font-size: 14px; font-weight: 680; }
.directory-icon { display: grid; place-items: center; width: 25px; height: 26px; color: var(--erp-primary); font-size: 16px; }
.directory-items { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1px 4px; margin: 0; padding: 6px; list-style: none; }
.directory-item { display: flex; min-width: 0; align-items: stretch; border-radius: 7px; }
.directory-item a, .pinned-link { display: flex; align-items: center; gap: 9px; min-width: 0; min-height: 38px; font-size: 13px; text-decoration: none; color: var(--erp-ink); }
.directory-item a { flex: 1; padding-inline: 10px; }
.directory-item a span { overflow-wrap: anywhere; line-height: 1.38; }
.directory-item a i, .pinned-link i { color: var(--erp-primary-hover); font-size: 14px; flex-shrink: 0; }
.directory-item:is(:hover,:focus-within) { background: var(--erp-soft); }
.favorite-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin-top: 13px; }
.favorite-bar h3 { margin: 0; color: var(--erp-muted); font-size: 12px; font-weight: 650; }
.favorite-links { display: flex; flex-wrap: wrap; gap: 6px; }
.pinned-link { min-height: 32px; padding-inline: 10px; border: 1px solid var(--home-rule); border-radius: 20px; background: var(--home-field); }
.pinned-link:hover { border-color: var(--erp-accent-line); background: var(--erp-soft); }
.pin { flex: 0 0 39px; border: 0; border-radius: 6px; color: var(--erp-muted); background: transparent; cursor: pointer; }
.pin:hover, .pin[aria-pressed="true"] { color: #895c1a; }
.pin i { display: inline-block; font-size: 16px; }

.home-updates { display: grid; align-items: start; gap: 18px; }
.updates-split { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.home-updates > section { min-width: 0; }
.notice-grid { display: grid; gap: 8px; margin-top: 11px; }
.notice-grid ::v-deep .notice { border-color: var(--home-rule); border-radius: 11px; }
.notice-controls { display: flex; justify-content: flex-end; }
.notice-error, .empty-state { color: var(--erp-muted); }
.empty-state { margin: 12px 0 0; padding: 14px; border: 1px solid var(--home-rule); border-radius: 11px; background: var(--home-field); }
.text-button { display: inline-flex; align-items: center; gap: 4px; min-height: 35px; border: 0; background: transparent; color: var(--erp-primary-hover); cursor: pointer; font-weight: 650; text-decoration: none; font-size: 13px; }
.text-button:hover { text-decoration: underline; text-underline-offset: 3px; }

@media (prefers-reduced-motion: no-preference) {
  .quick-link, .directory-item, .pinned-link { transition: transform 160ms var(--erp-ease), background-color 160ms var(--erp-ease), border-color 160ms var(--erp-ease); }
  .quick-link:hover { transform: translateY(-2px); }
  .quick-link:active { transform: translateY(1px); }
  .quick-link > i, .activity-card > .el-icon-arrow-right, .pin i { transition: transform 170ms var(--erp-ease); }
  .quick-link:hover > i, .activity-card:hover > .el-icon-arrow-right { transform: translateX(3px); }
  .pin[aria-pressed="true"] i { transform: scale(1.15); }
  .directory-group-enter-active { transition: opacity 170ms ease, transform 200ms var(--erp-ease); }
  .directory-group-enter { opacity: 0; transform: translateY(5px); }
}
@media (max-width: 1024px) {
  .overview-split { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 760px) {
  .workspace-home { padding-block: 22px 34px; }
  .quick-links, .updates-split { grid-template-columns: minmax(0, 1fr); }
  .quick-link, .text-button, .directory-item a { min-height: 44px; }
  .module-search ::v-deep .el-input__inner { height: 44px; }
  .pin { flex-basis: 44px; }
  .directory-items { grid-template-columns: minmax(0, 1fr); }
  .section-heading { flex-wrap: wrap; }
}
</style>
