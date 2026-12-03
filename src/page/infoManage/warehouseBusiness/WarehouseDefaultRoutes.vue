<template>
  <section class="default-routes" aria-labelledby="default-routes-title" v-loading="loading">
    <div class="wb-toolbar">
      <div>
        <h2 id="default-routes-title">订单默认仓库</h2>
        <p>新订单按店铺、平台、全平台的顺序匹配规则。仓库开始拣货前可在订单页改派。</p>
      </div>
      <el-button type="primary" size="small" icon="el-icon-plus" :disabled="!sites.length || loading" @click="open()">添加规则</el-button>
    </div>
    <div class="wb-panel wb-table-panel">
      <div class="wb-scroll">
        <table class="wb-table">
          <thead><tr><th scope="col">应用范围</th><th scope="col">默认仓点</th><th scope="col">状态</th><th scope="col">操作</th></tr></thead>
          <tbody>
            <tr v-for="row in rules" :key="routeKey(row)">
              <td><strong>{{ row.platform ? platforms[row.platform] : '全平台' }}</strong>
                <small v-if="row.shopId">店铺 {{ row.shopId }}</small>
                <small v-else-if="row.platform">该平台全部店铺</small>
              </td>
              <td><strong>{{ row.siteName || '仓点不可用' }}</strong><small>{{ [row.warehouseName, row.city].filter(Boolean).join(' · ') }}</small></td>
              <td><span class="wb-status" :class="available(row) ? 'wb-status-approved' : 'wb-status-pending'">{{ available(row) ? '生效中' : '待更新仓点' }}</span></td>
              <td><div class="wb-controls wb-row-actions">
                <el-button type="text" size="mini" :disabled="busy" @click="open(row)">编辑</el-button>
                <el-button type="text" size="mini" :disabled="busy" @click="remove(row)">删除</el-button>
              </div></td>
            </tr>
            <tr v-if="!rules.length"><td colspan="4" class="wb-empty-row">{{ failed ? '规则加载失败' : sites.length ? '还没有默认仓规则' : '合作生效后可设置默认仓库' }}
              <el-button v-if="failed" type="text" size="mini" @click="load()">重试</el-button>
            </td></tr>
          </tbody>
        </table>
      </div>
    </div>
    <el-dialog :title="editing ? '编辑默认仓规则' : '添加默认仓规则'" :visible.sync="visible" width="min(476px, 94vw)"
      append-to-body :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy">
      <el-form v-if="form" label-position="top" size="small" @submit.native.prevent="save">
        <el-form-item label="应用范围" required>
          <el-select v-model="form.scope" :disabled="editing || busy" @change="changeScope">
            <el-option label="全平台" value="all" /><el-option label="单个平台" value="platform" /><el-option label="指定店铺" value="shop" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="form.scope !== 'all'" label="订单平台" required>
          <el-select v-model="form.platform" placeholder="选择平台" :disabled="editing || busy" @change="changePlatform">
            <el-option v-for="(name, code) in platforms" :key="code" :label="name" :value="code" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="form.scope === 'shop'" label="平台店铺" required>
          <el-select v-model="form.shopId" filterable placeholder="选择已授权店铺" :disabled="editing || !form.platform || busy"
            :loading="shopLoading" no-data-text="当前平台暂无已授权店铺">
            <el-option v-for="shop in options" :key="shop.id" :value="shop.id"
              :label="[shop.name || ('店铺 ' + shop.id), shop.region, shop.name && shop.id].filter(Boolean).join(' · ')" />
          </el-select>
        </el-form-item>
        <el-form-item label="默认实体仓点" required>
          <el-select v-model="form.target" filterable placeholder="搜索合作方、仓点或城市" :disabled="busy"
            no-data-text="目前没有可用的合作仓点">
            <el-option-group v-for="group in groups" :key="group.id" :label="group.warehouseName">
              <el-option v-for="site in group.sites" :key="site.id" :value="site.key" :label="site.label" />
            </el-option-group>
          </el-select>
        </el-form-item>
        <div class="route-actions">
          <el-button :disabled="busy" @click="visible = false">取消</el-button>
          <el-button native-type="submit" type="primary" :disabled="!canSave || busy" :loading="busy">保存规则</el-button>
        </div>
      </el-form>
    </el-dialog>
  </section>
</template>

<script>
import { listDefaultWarehouseRoutes, listDefaultWarehouseShops, removeDefaultWarehouseRoute, saveDefaultWarehouseRoute } from '@/api/warehouseNetwork'

const platforms = { shopee: 'Shopee', tiktok: 'TikTok Shop', ozon: 'Ozon' }
const targetKey = (linkId, siteId) => linkId + ':' + siteId

export default {
  name: 'WarehouseDefaultRoutes',
  props: { links: { type: Array, required: true } },
  data() {
    return { platforms, rules: [], loading: false, failed: false, visible: false, busy: false, editing: false,
      form: null, shops: [], shopLoading: false, shopSequence: 0 }
  },
  computed: {
    groups() {
      return this.links.filter(link => link.state === 'ACTIVE' && link.sites && link.sites.length).map(link => ({ ...link,
        sites: link.sites.map(site => ({ ...site, linkId: link.id, key: targetKey(link.id, site.id),
          label: [link.warehouseName, site.name, site.city].filter(Boolean).join(' / ') })) }))
    },
    sites() { return this.groups.reduce((sites, group) => sites.concat(group.sites), []) },
    options() {
      return this.editing && this.form && this.form.shopId ? [{ id: this.form.shopId }] : this.shops
    },
    canSave() {
      return this.form && this.sites.some(site => site.key === this.form.target) &&
        (this.form.scope === 'all' || this.form.platform) && (this.form.scope !== 'shop' || this.form.shopId)
    }
  },
  created() { this.load() },
  methods: {
    routeKey(row) { return [row.platform, row.shopId].join(':') },
    available(row) { return row.active && this.sites.some(site => site.key === targetKey(row.linkId, row.siteId)) },
    async load() {
      this.loading = true
      try {
        this.rules = (await listDefaultWarehouseRoutes()).data
        this.failed = false
      } catch (_) { this.failed = true }
      finally { this.loading = false }
    },
    open(row) {
      this.editing = !!row
      this.form = row ? { scope: row.shopId ? 'shop' : row.platform ? 'platform' : 'all',
        platform: row.platform, shopId: row.shopId, target: this.available(row) ? targetKey(row.linkId, row.siteId) : '' } :
        { scope: 'all', platform: '', shopId: '', target: '' }
      this.shops = []
      this.visible = true
    },
    changeScope() {
      this.form.shopId = ''
      if (this.form.scope === 'all') this.form.platform = ''
      this.loadShops()
    },
    changePlatform() {
      this.form.shopId = ''
      this.loadShops()
    },
    async loadShops() {
      const seq = ++this.shopSequence
      this.shops = []
      this.shopLoading = false
      if (this.form.scope !== 'shop' || !this.form.platform) return
      this.shopLoading = true
      try {
        const { data } = await listDefaultWarehouseShops(this.form.platform)
        if (seq === this.shopSequence) this.shops = data
      } catch (_) { /* Request errors are shown by the interceptor. */ }
      finally { if (seq === this.shopSequence) this.shopLoading = false }
    },
    async save() {
      if (this.busy || !this.canSave) return
      const site = this.sites.find(row => row.key === this.form.target)
      const { platform, shopId } = this.form
      if (!this.editing && this.rules.some(row => row.platform === platform && row.shopId === shopId)) {
        this.$message.warning('该范围已设置默认仓，请编辑原规则')
        return
      }
      this.busy = true
      try {
        await saveDefaultWarehouseRoute({ platform, shopId, linkId: site.linkId, siteId: site.id })
        this.visible = false
        this.$message.success('默认仓规则已保存')
        await this.load()
      } catch (_) { /* Request errors are shown by the interceptor. */ }
      finally { this.busy = false }
    },
    async remove(row) {
      if (this.busy) return
      this.busy = true
      try {
        await this.$confirm('删除后，该范围的新订单会匹配更通用的规则（如果已设置）。', '删除默认仓规则', { type: 'warning' })
        await removeDefaultWarehouseRoute({ platform: row.platform, shopId: row.shopId })
        await this.load()
      } catch (_) { /* Dismissal and request errors require no additional action. */ }
      finally { this.busy = false }
    }
  }
}
</script>

<style scoped>
.default-routes { margin-top: 28px; }
.el-form .el-select { width: 100%; }
.route-actions { display: flex; justify-content: flex-end; margin-top: 18px; }
</style>
