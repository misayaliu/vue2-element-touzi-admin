<template>
  <main class="warehouse-business">
    <header v-workspace-enter class="wb-heading">
      <div class="wb-title">
        <h1>{{ operator ? '仓库经营台' : '仓库合作' }}</h1>
        <p>{{ operator ? promotion && promotion.name : '寻找合作仓，查看积分充值记录。' }}</p>
      </div>
      <div v-if="operator" class="wb-controls">
        <router-link class="wb-action" :to="{ name: 'warehouseAnnouncementsAdmin' }"><i class="el-icon-bell" aria-hidden="true" /> 仓库公告</router-link>
        <router-link class="wb-action" :to="{ name: 'tenantMembers' }"><i class="el-icon-user" aria-hidden="true" /> 管理员工</router-link>
        <router-link class="wb-action wb-action-primary" :to="{ name: 'partnerWarehouseWork' }">打开作业台 <i class="el-icon-arrow-right" aria-hidden="true" /></router-link>
      </div>
    </header>

    <nav class="wb-nav" :aria-label="operator ? '仓库经营导航' : '合作仓导航'">
      <button v-for="item in tabs" :key="item.id" type="button" class="wb-nav-item" :class="{ 'is-current': tab === item.id }"
        :aria-current="tab === item.id ? 'page' : null" @click="selectTab(item.id)">
        <i :class="item.icon" aria-hidden="true" />{{ item.label }}
        <span v-if="item.id === 'customers' && pendingLinks" class="wb-nav-count" :aria-label="pendingLinks + ' 个待确认申请'">{{ pendingLinks }}</span>
      </button>
    </nav>

    <el-alert v-if="failed" title="仓库资料加载失败" type="error" :closable="false" show-icon>
      <el-button size="mini" @click="load">重新加载</el-button>
    </el-alert>

    <transition name="wb-change" mode="out-in">
      <div v-if="tab === 'overview'" key="overview"><warehouse-overview :links="links" /></div>
      <div v-else-if="tab === 'stock'" key="stock"><warehouse-stock-age :links="links" /></div>
      <warehouse-sites v-else-if="tab === 'sites'" key="sites" @changed="load" />
      <div v-else-if="tab === 'settings'" key="settings"><warehouse-brand-settings /><warehouse-points-settings /></div>
      <div v-else-if="tab === 'recharge'" :key="'recharge-' + rechargeClient">
        <warehouse-recharge operator :links="links" :initial-client="rechargeClient" @reviewed="loadTotals" />
      </div>
      <section v-else-if="tab === 'promotion'" key="promotion" v-loading="loading" class="wb-promotion">
        <div class="wb-toolbar"><div><h2>仓库推广</h2><p>在卖家的仓库合作页展示服务区域、接单能力和报价。</p></div>
          <span class="wb-status" :class="promotion && promotion.advertised ? 'wb-status-approved' : 'wb-status-neutral'">
            {{ promotion && promotion.advertised ? '推广中' : '未发布' }}
          </span>
        </div>
        <el-form v-if="promotion" class="wb-panel wb-promotion-form" label-position="top" @submit.native.prevent="save()">
          <div class="wb-promo-fields">
            <el-form-item label="服务区域" required><el-input v-model.trim="promotion.region" maxlength="100" label="服务区域" placeholder="如 深圳 / 珠三角" /></el-form-item>
            <el-form-item label="报价说明"><el-input v-model.trim="promotion.rates" maxlength="200" label="报价说明" /></el-form-item>
          </div>
          <el-form-item label="服务介绍" required><warehouse-intro-editor v-model="promotion.introBlocks" />
            <span class="wb-note">{{ introLength }} / 1000 字</span>
          </el-form-item>
          <div class="wb-controls">
            <el-button size="small" :loading="saving" @click="save(false)">{{ promotion.advertised ? '下架推广' : '保存草稿' }}</el-button>
            <el-button size="small" type="primary" native-type="submit" :loading="saving"
              :disabled="!promotion.region || !introLength || introLength > 1000">{{ promotion.advertised ? '更新推广' : '发布推广' }}</el-button>
          </div>
        </el-form>
      </section>
      <section v-else-if="tab === 'catalog'" key="catalog" v-loading="loading" class="wb-catalog">
        <div class="wb-toolbar"><div><h2>找合作仓</h2><p>比较服务。合作确认后，即可在待处理订单里分配订单。</p></div></div>
        <el-empty v-if="!ads.length && !loading" description="暂无推广中的仓库" :image-size="80" />
        <div v-else class="wb-ad-grid">
          <article v-for="ad in ads" :key="ad.id" class="wb-panel wb-ad">
            <div class="wb-ad-icon">
              <img v-if="ad.logoVersion" :src="warehouseLogoUrl(ad.id, ad.logoVersion)" alt="" width="32" height="32">
              <i v-else class="el-icon-box" aria-hidden="true" />
            </div>
            <div class="wb-ad-title"><h3>{{ ad.name }}</h3><span>{{ ad.region }}</span></div>
            <p>{{ ad.intro }}</p>
            <router-link class="wb-link" :to="{ name: 'warehouseMarket', query: { org: String(ad.id) } }">查看服务 <i class="el-icon-arrow-right" aria-hidden="true" /></router-link>
          </article>
        </div>
        <div v-if="page > 1 || ads.length === 20" class="wb-controls wb-page-actions">
          <el-button size="small" :disabled="page === 1" @click="changePage(-1)">上一页</el-button>
          <el-button size="small" :disabled="ads.length < 20" @click="changePage(1)">下一页</el-button>
        </div>
      </section>
      <warehouse-recharge v-else-if="sellerRecharge" :key="'seller-recharge-' + sellerRecharge.id" :partnership="sellerRecharge" @back="sellerRechargeId = null" />
      <section v-else key="customers" v-loading="loading" class="wb-customers">
        <div class="wb-toolbar">
          <div><h2>{{ operator ? '合作客户' : '我的合作仓' }}</h2>
            <p>{{ operator ? activeCount + ' 家合作中 · ' + pendingLinks + ' 个待确认申请' : '管理合作关系，查看各仓库的积分充值记录。' }}</p></div>
          <div class="wb-controls">
            <el-input v-model.trim="customerQuery" size="small" maxlength="100" clearable prefix-icon="el-icon-search" :placeholder="operator ? '搜索客户' : '搜索仓库'" label="搜索合作方" />
            <el-select v-model="customerState" size="small" placeholder="全部状态" clearable aria-label="合作状态">
              <el-option v-for="(label, key) in statuses" :key="key" :label="label" :value="key" />
            </el-select>
          </div>
        </div>
        <div class="wb-panel wb-table-panel">
          <div class="wb-scroll">
            <table class="wb-table">
              <thead><tr><th scope="col">{{ operator ? '卖家' : '仓库' }}</th><th scope="col">合作状态</th>
                <th v-if="operator" scope="col">积分余额</th><th v-if="operator" scope="col">待审申请</th><th scope="col">操作</th></tr></thead>
              <tbody>
                <tr v-for="row in filteredLinks" :key="row.id">
                  <td><strong>{{ operator ? row.sellerName : row.warehouseName }}</strong><small v-if="row.sites && row.sites.length">{{ siteNames(row) }}</small></td>
                  <td><span class="wb-status" :class="row.state === 'ACTIVE' ? 'wb-status-approved' : row.state === 'PENDING' ? 'wb-status-pending' : 'wb-status-neutral'">
                    {{ statuses[row.state] }}</span></td>
                  <td v-if="operator" class="wb-money">{{ totals[row.id] ? money(totals[row.id].pointsBalance) + ' 积分' : '—' }}</td>
                  <td v-if="operator">{{ totals[row.id] ? totals[row.id].pending : '—' }}</td>
                  <td><div class="wb-controls wb-row-actions">
                    <template v-if="operator && row.state === 'PENDING'">
                      <el-button size="mini" :disabled="busy" type="primary" @click="decide(row, true)">接受合作</el-button>
                      <el-button size="mini" :disabled="busy" @click="decide(row, false)">拒绝</el-button>
                    </template>
                    <router-link v-if="operator && row.state === 'ACTIVE'" class="wb-link" :to="{ name: 'partnerWarehouseWork', query: { client: String(row.id) } }">查看作业</router-link>
                    <button v-if="operator && row.warehouse" type="button" class="wb-link" @click="openRecharge(row)">积分记录</button>
                    <el-button v-if="!operator && canManage && row.warehouse" size="mini" :type="row.state === 'ACTIVE' ? 'primary' : ''" @click="sellerRechargeId = row.id">
                      {{ row.state === 'ACTIVE' ? '积分充值' : '积分记录' }}
                    </el-button>
                    <button v-if="canManage && (row.state === 'ACTIVE' || (!operator && row.state === 'PENDING'))" type="button" class="wb-link wb-link-muted" :disabled="busy" @click="close(row)">
                      {{ row.state === 'PENDING' ? '撤回申请' : '结束合作' }}
                    </button>
                  </div></td>
                </tr>
                <tr v-if="!filteredLinks.length"><td :colspan="operator ? 5 : 3" class="wb-empty-row">暂无符合条件的合作记录</td></tr>
              </tbody>
            </table>
          </div>
        </div>
        <warehouse-default-routes v-if="!operator && canManage && canRequest" :links="links" />
      </section>
    </transition>

    <el-dialog :title="selected ? selected.name : '仓库服务'" :visible.sync="showProfile" width="min(530px, 92vw)" @closed="clearProfile">
      <div v-loading="loadingProfile" class="wb-promotion-profile">
        <template v-if="selected">
          <dl><div><dt>服务区域</dt><dd>{{ selected.region }}</dd></div>
            <div><dt>服务介绍</dt><dd><warehouse-intro :blocks="selected.introBlocks" :plain="selected.intro" /></dd></div>
            <div v-if="selected.rates"><dt>报价说明</dt><dd>{{ selected.rates }}</dd></div></dl>
          <span v-if="selectedLink && ['PENDING','ACTIVE'].includes(selectedLink.state)" class="wb-status"
            :class="selectedLink.state === 'ACTIVE' ? 'wb-status-approved' : 'wb-status-pending'">{{ statuses[selectedLink.state] }}</span>
          <el-button v-else-if="canManage && canRequest" size="small" type="primary" :loading="busy" @click="request(selected)">申请合作</el-button>
          <p v-else-if="canManage" class="wb-note">请先开通订单履约与库存模块。</p>
          <p v-else class="wb-note">请联系租户管理员申请合作。</p>
        </template>
        <p v-else-if="!loadingProfile" class="wb-note">该推广暂不可查看。</p>
      </div>
    </el-dialog>
  </main>
</template>

<script>
import {
  listWarehouseAds, getWarehouseAd, getWarehousePromotion, saveWarehousePromotion, listWarehousePartnerships,
  requestWarehousePartnership, decideWarehousePartnership, closeWarehousePartnership, getWarehouseRechargeTotals, warehouseLogoUrl
} from '@/api/warehouseNetwork'
import WarehouseOverview from './warehouseBusiness/WarehouseOverview.vue'
import WarehouseRecharge from './warehouseBusiness/WarehouseRecharge.vue'
import WarehouseStockAge from './warehouseBusiness/WarehouseStockAge.vue'
import WarehouseSites from './warehouseBusiness/WarehouseSites.vue'
import WarehousePointsSettings from './warehouseBusiness/WarehousePointsSettings.vue'
import WarehouseIntro from './warehouseBusiness/WarehouseIntro.vue'
import WarehouseIntroEditor from './warehouseBusiness/WarehouseIntroEditor.vue'
import WarehouseDefaultRoutes from './warehouseBusiness/WarehouseDefaultRoutes.vue'
import WarehouseBrandSettings from './warehouseBusiness/WarehouseBrandSettings.vue'
import { money } from './warehouseBusiness/display'

const statuses = { ACTIVE: '合作中', PENDING: '待确认', CLOSED: '已结束', REJECTED: '已拒绝' }
const editingPromotion = data => ({ ...data, introBlocks: data.introBlocks && data.introBlocks.length
  ? data.introBlocks : [{ type: 'PARAGRAPH', text: data.intro || '' }] })
const ownerTabs = [
  { id: 'overview', label: '概览', icon: 'el-icon-data-line' },
  { id: 'customers', label: '客户', icon: 'el-icon-user' },
  { id: 'sites', label: '实体仓库', icon: 'el-icon-office-building' },
  { id: 'recharge', label: '积分充值', icon: 'el-icon-wallet' },
  { id: 'stock', label: '库存', icon: 'el-icon-box' },
  { id: 'promotion', label: '推广', icon: 'el-icon-position' },
  { id: 'settings', label: '设置', icon: 'el-icon-setting' }
]
const sellerTabs = [
  { id: 'catalog', label: '仓库市场', icon: 'el-icon-discover' },
  { id: 'customers', label: '我的合作仓', icon: 'el-icon-box' }
]

export default {
  props: { operator: Boolean },
  components: { WarehouseOverview, WarehouseRecharge, WarehouseStockAge, WarehouseSites, WarehousePointsSettings, WarehouseIntro, WarehouseIntroEditor, WarehouseDefaultRoutes, WarehouseBrandSettings },
  data() {
    return {
      tab: this.operator ? 'overview' : 'catalog', statuses, promotion: null, ads: [], links: [], totals: {},
      customerQuery: '', customerState: '', rechargeClient: null, sellerRechargeId: null, page: 1,
      loading: false, loadingProfile: false, saving: false, busy: false, failed: false,
      selected: null, showProfile: false, profileSequence: 0
    }
  },
  computed: {
    introLength() {
      return this.promotion ? this.promotion.introBlocks.map(block => block.text.trim()).filter(Boolean).join('\n').length : 0
    },
    tabs() { return this.operator ? ownerTabs : sellerTabs },
    canManage() { return this.operator || this.$store.getters.roles.includes('tenant-admin') },
    canRequest() { return this.$store.getters.hasFeature('PACKING') && this.$store.getters.hasFeature('INVENTORY') },
    selectedLink() { return this.selected && this.links.find(row => row.orgId === this.selected.id) },
    pendingLinks() { return this.links.filter(row => row.state === 'PENDING').length },
    activeCount() { return this.links.filter(row => row.state === 'ACTIVE').length },
    sellerRecharge() { return !this.operator && this.canManage && this.links.find(row => row.id === this.sellerRechargeId) },
    filteredLinks() {
      const query = this.customerQuery.toLowerCase()
      return this.links.filter(row => (!this.customerState || row.state === this.customerState) &&
        (this.operator ? row.sellerName : row.warehouseName).toLowerCase().includes(query))
    }
  },
  watch: {
    '$route.query.org': { immediate: true, handler: 'openProfile' },
    operator() {
      this.selectTab(this.operator ? 'overview' : 'catalog')
      this.promotion = null
      this.links = []
      this.totals = {}
      this.load()
    }
  },
  created() { this.load() },
  methods: {
    warehouseLogoUrl,
    money,
    siteNames(row) { return row.sites.map(site => site.city && !site.name.includes(site.city) ? site.name + ' · ' + site.city : site.name).join('、') },
    selectTab(id) {
      this.tab = id
      this.rechargeClient = null
      this.sellerRechargeId = null
      if (id === 'customers' && this.operator) this.loadTotals()
    },
    openRecharge(row) { this.selectTab('recharge'); this.rechargeClient = row.id },
    async load() {
      this.loading = true
      this.failed = false
      try {
        const [content, links] = await Promise.all([
          this.operator ? getWarehousePromotion() : listWarehouseAds({ page: this.page }), listWarehousePartnerships()
        ])
        if (this.operator) this.promotion = editingPromotion(content.data)
        else this.ads = content.data
        this.links = links.data
      } catch (_) { this.failed = true }
      finally { this.loading = false }
    },
    async loadTotals() {
      try {
        const { data } = await getWarehouseRechargeTotals()
        this.totals = Object.fromEntries(data.map(row => [row.linkId, row]))
      } catch (_) { this.totals = {} }
    },
    changePage(delta) { this.page += delta; this.load() },
    async openProfile(id) {
      const sequence = ++this.profileSequence
      if (this.operator || !id) { this.showProfile = false; return }
      this.selectTab('catalog')
      this.loadingProfile = true
      this.selected = null
      this.showProfile = true
      try {
        const { data } = await getWarehouseAd(id)
        if (sequence === this.profileSequence) this.selected = data
      } catch (_) { /* The request interceptor reports errors. */ }
      finally { if (sequence === this.profileSequence) this.loadingProfile = false }
    },
    clearProfile() {
      if (this.showProfile || !this.$route.query.org) return
      this.profileSequence++
      this.$router.replace({ name: 'warehouseMarket' })
    },
    async save(advertised = true) {
      if (this.saving) return
      this.saving = true
      try {
        this.promotion = editingPromotion((await saveWarehousePromotion({ ...this.promotion, advertised })).data)
        this.$message.success(advertised ? '推广已发布' : '推广设置已保存')
      } catch (_) { /* The request interceptor reports errors. */ }
      finally { this.saving = false }
    },
    async change(action, message) {
      if (this.busy) return
      this.busy = true
      try {
        await action()
        this.links = (await listWarehousePartnerships()).data
        this.$message.success(message)
        if (this.operator) this.loadTotals()
      } catch (_) { /* The request interceptor reports errors. */ }
      finally { this.busy = false }
    },
    request(ad) { return this.change(() => requestWarehousePartnership(ad.id), '合作申请已提交') },
    decide(row, accepted) {
      return this.change(() => decideWarehousePartnership(row.id, accepted), accepted ? '合作已开通' : '合作申请已拒绝')
    },
    async close(row) {
      const active = row.state === 'ACTIVE'
      try { await this.$confirm(active ? '结束后仓库将无法接收该卖家的新订单。' : '确认撤回此申请？', '确认合作状态', { type: 'warning' }) }
      catch (_) { return }
      return this.change(() => closeWarehousePartnership(row.id), active ? '合作已结束' : '申请已撤回')
    }
  }
}
</script>

<style src="./warehouseBusiness/warehouseBusiness.css"></style>
