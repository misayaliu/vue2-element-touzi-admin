<template>
  <div class="partner-work">
    <section class="client-picker" aria-label="筛选订单作业">
      <h1>客户订单作业</h1>
      <div class="work-filter">
        <label for="work-site">作业仓库</label>
        <el-select id="work-site" v-model="siteId" :disabled="!sites.length" filterable placeholder="选择站点">
          <el-option v-for="row in sites" :key="row.id" :value="row.id" :label="siteLabel(row)" />
        </el-select>
      </div>
      <div class="work-filter">
        <label for="work-seller">合作卖家</label>
        <el-select id="work-seller" v-model="selected" filterable :loading="loading" :disabled="!activeLinks.length" placeholder="选择合作卖家">
          <el-option v-for="row in activeLinks" :key="row.id" :value="String(row.id)" :label="row.sellerName" />
        </el-select>
      </div>
      <el-button v-if="failed" size="small" @click="load">重新加载</el-button>
    </section>
    <section class="work-scan" aria-label="扫码查单">
      <form @submit.prevent="scan">
        <label for="work-barcode">扫码查单</label>
        <input id="work-barcode" ref="barcode" v-model.trim="barcode" maxlength="104" type="search" autocomplete="off"
          spellcheck="false" placeholder="扫描面单号或快递单号，回车查单" @keydown.enter="scanEnter" />
        <el-button type="primary" native-type="submit" :loading="scanning" :disabled="!barcode">查找订单</el-button>
      </form>
      <p v-if="scanMessage" role="status">{{ scanMessage }}</p>
      <ul v-if="scanMatches.length" aria-label="匹配订单">
        <li v-for="row in scanMatches" :key="[row.linkId, row.siteId, row.platform, row.shopId, row.orderId].join('/')">
          <el-button size="small" @click="openScanned(row)">{{ row.orderId }} · {{ row.sellerName }} · {{ row.siteName }}</el-button>
        </li>
      </ul>
    </section>
    <warehouse-operations v-if="partnership && site" ref="warehouseWork" :key="partnership.id + ':' + site.id"
      :partnership="partnership" :site="site" @scan-closed="focusBarcode" />
    <el-empty v-else-if="!loading" :description="failed ? '合作卖家加载失败' : '暂无生效的合作卖家'">
      <router-link v-if="$store.getters.roles.includes('warehouse-network-manager')" :to="{ name: 'warehouseBusiness' }">查看合作申请</router-link>
    </el-empty>
  </div>
</template>

<script>
import { listWarehousePartnerships, scanWarehouseOrder } from '@/api/warehouseNetwork'
import WarehouseOperations from './warehouseOperations.vue'

export default {
  components: { WarehouseOperations },
  data: () => ({ links: [], selected: '', siteId: '', loading: false, failed: false,
    barcode: '', scanning: false, scanMatches: [], scanMessage: '' }),
  computed: {
    sites() { return [...new Map(this.links.flatMap(row => row.sites.map(site => [site.id, site]))).values()] },
    activeLinks() { return this.links.filter(row => row.sites.some(site => site.id === this.siteId)) },
    partnership() { return this.activeLinks.find(row => String(row.id) === this.selected) },
    site() { return this.partnership && this.partnership.sites.find(site => site.id === this.siteId) }
  },
  watch: {
    '$route.query.client': 'selectRoute',
    siteId() { this.selectClient(this.selected) }
  },
  created() { this.load() },
  methods: {
    focusBarcode() {
      const input = this.$refs.barcode
      if (input) { input.focus(); input.select() }
    },
    scanEnter(event) {
      event.preventDefault()
      if (!event.isComposing && event.keyCode !== 229 && !event.repeat) this.scan()
    },
    async scan() {
      if (this.scanning || !this.barcode) return
      const code = this.barcode
      this.scanMatches = []
      this.scanMessage = ''
      this.scanning = true
      try {
        const { data } = await scanWarehouseOrder(code)
        if (this.barcode !== code) return
        if (data.matches.length === 1) {
          await this.openScanned(data.matches[0])
        } else {
          this.scanMatches = data.matches
          this.scanMessage = !data.matches.length ? '没有找到可作业的订单。请核对单号和仓库权限。' :
            data.truncated ? '显示前 20 个匹配订单，请核对客户和仓库。' : '找到多个匹配订单，请选择对应客户。'
          if (!data.matches.length) this.focusBarcode()
        }
      } catch (_) { this.focusBarcode() }
      finally { this.scanning = false }
    },
    async openScanned(row) {
      const linkAvailable = () => this.links.some(link => link.id === row.linkId && link.sites.some(site => site.id === row.siteId))
      if (!linkAvailable()) await this.load()
      if (!linkAvailable()) { this.scanMessage = '该仓库或客户已不可用，请重新扫描。'; return }
      this.siteId = row.siteId
      this.selected = String(row.linkId)
      await this.$nextTick()
      const work = this.$refs.warehouseWork
      if (work && await work.openScanned(row)) {
        this.scanMatches = []
        this.scanMessage = ''
        this.barcode = ''
      } else {
        this.scanMessage = '订单当前无法打开，请重新扫描。'
        this.focusBarcode()
      }
    },
    async load() {
      this.loading = true
      this.failed = false
      try {
        const { data } = await listWarehousePartnerships()
        this.links = data.filter(row => row.state === 'ACTIVE' && Array.isArray(row.sites))
        this.selectRoute()
      }
      catch (_) { this.failed = true }
      finally { this.loading = false }
    },
    siteLabel(row) { return row.city && !row.name.includes(row.city) ? row.name + ' · ' + row.city : row.name },
    selectRoute() {
      const client = this.$route.query.client
      const preferred = this.links.find(row => String(row.id) === client)
      if (preferred && !preferred.sites.some(site => site.id === this.siteId)) {
        this.siteId = preferred.sites.length ? preferred.sites[0].id : ''
      }
      if (!this.sites.some(site => site.id === this.siteId)) this.siteId = this.sites.length ? this.sites[0].id : ''
      this.selectClient(client)
    },
    selectClient(client) {
      this.selected = this.activeLinks.some(row => String(row.id) === client) ? client :
        (this.activeLinks.length ? String(this.activeLinks[0].id) : '')
    }
  }
}
</script>

<style scoped>
.client-picker { padding: 12px 28px 0; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.client-picker h1 { font-size: 24px; margin: 0; }
.work-filter { display: flex; align-items: center; gap: 8px; }
.work-filter label { color: var(--erp-muted); font-size: 13px; }
.work-filter .el-select { width: min(175px, 51vw); }
.work-scan { margin: 12px 28px 0; padding: 12px; border: 1px solid var(--erp-line); border-radius: 10px; background: var(--erp-surface); }
.work-scan form,.work-scan ul { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.work-scan input { min-height: 40px; min-width: 128px; width: min(360px, 100%); border: 1px solid var(--erp-line); border-radius: 7px; padding: 0 10px; }
.work-scan input:focus-visible { outline: 2px solid var(--erp-primary); outline-offset: 1px; }
.work-scan p,.work-scan ul { margin-top: 8px; color: var(--erp-muted); }
@media(max-width:760px) { .client-picker { padding: 8px 12px 0; } .work-scan { margin: 10px 12px 0; } }
</style>
