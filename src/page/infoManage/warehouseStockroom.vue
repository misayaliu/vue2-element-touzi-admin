<template>
  <main class="stockroom" v-loading="loading">
    <header class="stockroom-controls">
      <label>合作客户
        <el-select :value="link && link.id" filterable placeholder="选择合作客户" @change="changeClient">
          <el-option v-for="entry in links" :key="entry.id" :label="entry.sellerName" :value="entry.id" />
        </el-select>
      </label>
      <label>实体仓点
        <el-select :value="site && site.id" :disabled="!link" placeholder="选择仓点" @change="changeSite">
          <el-option v-for="entry in (link ? link.sites : [])" :key="entry.id"
            :label="[entry.name, entry.city].filter(Boolean).join(' · ')" :value="entry.id" />
        </el-select>
      </label>
    </header>
    <el-result v-if="failed" icon="error" title="合作仓加载失败">
      <el-button slot="extra" @click="load">重试</el-button>
    </el-result>
    <el-empty v-else-if="!loading && !scope" description="暂无可管理库存的合作客户" />
    <template v-if="scope">
      <el-tabs :value="tab" class="stockroom-tabs" @input="changeTab">
        <el-tab-pane label="库存管理" name="stock" />
        <el-tab-pane label="入库审核" name="inbound" />
      </el-tabs>
      <warehouse-inbound v-if="tab === 'inbound'" :key="'inbound:' + scopeKey" :scope="scope" />
      <warehouse-inventory v-else :key="'stock:' + scopeKey" :scope="scope" @inbound="changeTab('inbound')" />
    </template>
  </main>
</template>

<script>
import { listWarehousePartnerships } from '@/api/warehouseNetwork'
import WarehouseInbound from './warehouseInbound.vue'
import WarehouseInventory from './warehouseInventory.vue'

export default {
  name: 'WarehouseStockroom',
  components: { WarehouseInbound, WarehouseInventory },
  data: () => ({ links: [], loading: true, failed: false }),
  computed: {
    link() { return this.links.find(link => String(link.id) === this.$route.query.client) || this.links[0] },
    site() { return this.link && (this.link.sites.find(site => String(site.id) === this.$route.query.site) || this.link.sites[0]) },
    scope() { return this.site ? { linkId: this.link.id, siteId: this.site.id, warehouse: this.site.warehouse } : null },
    scopeKey() { return [this.scope.linkId, this.scope.siteId].join(':') },
    tab() { return this.$route.query.tab === 'inbound' ? 'inbound' : 'stock' }
  },
  created() { this.load() },
  methods: {
    async load() {
      this.loading = true
      this.failed = false
      try {
        const { data } = await listWarehousePartnerships()
        this.links = data.filter(link => link.state === 'ACTIVE' && link.sites && link.sites.length)
      } catch (_) { this.failed = true }
      finally { this.loading = false }
    },
    move(client, site, tab) {
      const query = { client: String(client), site: site ? String(site) : undefined, tab: tab === 'inbound' ? tab : undefined }
      if (this.$route.query.client === query.client && this.$route.query.site === query.site && this.$route.query.tab === query.tab) return
      return this.$router.replace({ name: 'warehouseStockroom', query })
    },
    changeClient(client) { return this.move(client, null, this.tab) },
    changeSite(site) { return this.move(this.link.id, site, this.tab) },
    changeTab(tab) { return this.move(this.link.id, this.site.id, tab) }
  }
}
</script>

<style scoped>
.stockroom { min-height: calc(100vh - 150px); }
.stockroom-controls { display: flex; gap: 12px 22px; align-items: center; flex-wrap: wrap; margin: 16px clamp(14px, 2vw, 28px) 8px; }
.stockroom-controls label { display: grid; gap: 6px; font-size: 13px; color: var(--erp-muted); }
.stockroom-controls .el-select { width: min(270px, 82vw); }
.stockroom-tabs { margin-inline: clamp(14px, 2vw, 28px); }
</style>
