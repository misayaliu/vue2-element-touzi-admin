<template>
  <section v-loading="loading" class="wb-stock">
    <div class="wb-toolbar">
      <div><h2>库存库龄</h2><p>按库存流水和先进先出估算。缺少入库记录的库存计入未知库龄。</p></div>
      <div class="wb-controls">
        <el-select v-model="selected" filterable size="small" aria-label="库存客户" placeholder="选择合作客户" @change="chooseSite">
          <el-option v-for="row in activeLinks" :key="row.id" :value="row.id" :label="row.sellerName" />
        </el-select>
        <el-select v-model="siteId" filterable size="small" aria-label="库存仓库" placeholder="选择实体仓库" :disabled="!sites.length" @change="apply">
          <el-option v-for="site in sites" :key="site.id" :value="site.id" :label="site.city && !site.name.includes(site.city) ? site.name + ' · ' + site.city : site.name" />
        </el-select>
        <form class="wb-controls" role="search" @submit.prevent="apply">
          <el-input v-model.trim="query" size="small" label="搜索库存" placeholder="SKU 或商品名称" maxlength="150" />
          <el-button native-type="submit" size="small">搜索</el-button>
        </form>
      </div>
    </div>
    <el-alert v-if="failed" type="error" title="库龄加载失败" :closable="false"><el-button size="mini" @click="load">重试</el-button></el-alert>
    <el-empty v-else-if="!activeLinks.length" description="合作生效后即可查看客户库存" :image-size="80" />
    <template v-else-if="result">
      <div class="wb-metrics wb-age-metrics" aria-label="各库龄的在库件数">
        <article v-for="(label, i) in labels" :key="label" class="wb-metric" :class="{ 'wb-age-old': i === 3 && result.buckets[i] }">
          <span>{{ label }}</span><strong>{{ result.buckets[i] }}</strong><small>件</small>
        </article>
      </div>
      <div class="wb-panel">
        <div class="wb-toolbar"><div><h3>商品库龄</h3><p>{{ result.count }} 个 SKU</p></div></div>
        <div class="wb-scroll">
          <table class="wb-table">
            <thead><tr><th scope="col">SKU / 商品名称</th><th scope="col">在库</th><th v-for="label in labels" :key="label" scope="col">{{ label }}</th></tr></thead>
            <tbody>
              <tr v-for="row in result.rows" :key="row.sku">
                <td><strong>{{ row.sku }}</strong><small>{{ row.name }}</small></td><td>{{ row.quantity }}</td>
                <td v-for="(quantity, i) in row.buckets" :key="i" :class="{ 'wb-age-old': i === 3 && quantity }">{{ quantity }}</td>
              </tr>
              <tr v-if="!result.rows.length"><td colspan="7" class="wb-empty-row">没有符合条件的库存</td></tr>
            </tbody>
          </table>
        </div>
        <el-pagination v-if="result.count > 20" :current-page="page" :page-size="20" :total="result.count" layout="prev, pager, next" small
          @current-change="changePage" />
      </div>
    </template>
  </section>
</template>

<script>
import { getWarehouseStockAge } from '@/api/warehouseNetwork'

export default {
  props: { links: { type: Array, required: true } },
  data: () => ({
    selected: '', siteId: '', query: '', keyword: '', page: 1, result: null, loading: false, failed: false, sequence: 0,
    labels: ['0–30 天', '31–60 天', '61–90 天', '超过 90 天', '未知库龄']
  }),
  computed: {
    activeLinks() { return this.links.filter(row => row.state === 'ACTIVE' && row.sites && row.sites.length) },
    sites() {
      const link = this.activeLinks.find(row => row.id === this.selected)
      return link ? link.sites : []
    }
  },
  watch: {
    activeLinks: { immediate: true, handler(rows) {
      if (!rows.some(row => row.id === this.selected)) this.selected = rows.length ? rows[0].id : ''
      this.chooseSite()
    } }
  },
  beforeDestroy() { this.sequence++ },
  methods: {
    chooseSite() {
      if (!this.sites.some(site => site.id === this.siteId)) this.siteId = this.sites.length ? this.sites[0].id : ''
      this.apply()
    },
    apply() { this.keyword = this.query; this.page = 1; this.result = null; this.load() },
    changePage(page) { this.page = page; this.load() },
    async load() {
      const sequence = ++this.sequence
      this.failed = false
      this.loading = Boolean(this.selected && this.siteId)
      if (!this.loading) return
      try {
        const { data } = await getWarehouseStockAge({ linkId: this.selected, siteId: this.siteId, page: this.page, keyword: this.keyword })
        if (sequence === this.sequence) this.result = data
      } catch (_) { if (sequence === this.sequence) this.failed = true }
      finally { if (sequence === this.sequence) this.loading = false }
    }
  }
}
</script>
