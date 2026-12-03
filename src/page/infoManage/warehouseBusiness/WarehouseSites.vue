<template>
  <section v-loading="loading" class="wb-sites">
    <div class="wb-toolbar">
      <div><h2>实体仓库</h2><p>已有合作的卖家可以按站点分配订单。请在成员管理给员工授权可作业的仓库。</p></div>
      <el-button type="primary" icon="el-icon-plus" :disabled="failed" @click="open">新增仓库</el-button>
    </div>
    <el-alert v-if="failed" type="error" title="仓库列表加载失败" :closable="false">
      <el-button size="mini" @click="load">重试</el-button>
    </el-alert>
    <div v-else class="wb-panel wb-scroll">
      <table class="wb-table">
        <thead><tr><th scope="col">仓库名称</th><th scope="col">所在城市</th></tr></thead>
        <tbody>
          <tr v-for="site in sites" :key="site.id">
            <td><strong>{{ site.name }}</strong></td>
            <td>
              <label class="warehouse-city-label" :for="'site-city-' + site.id">{{ site.name }}所在城市</label>
              <warehouse-city-select :value="site.city" :input-id="'site-city-' + site.id" size="small"
                :disabled="!!savingCities[site.id]" @input="changeCity(site, $event)" />
            </td>
          </tr>
          <tr v-if="!loading && !sites.length"><td colspan="2" class="wb-empty-row">还没有仓库，请先添加实体站点。</td></tr>
        </tbody>
      </table>
    </div>
    <el-dialog title="新增实体仓库" width="min(440px, 92vw)" :visible.sync="visible"
      :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving">
      <el-form label-position="top" @submit.native.prevent="save">
        <el-form-item label="仓库名称" for="site-name" required>
          <el-input id="site-name" v-model.trim="draft.name" maxlength="50" placeholder="例如 义乌仓" :disabled="saving" />
        </el-form-item>
        <el-form-item label="所在城市" for="site-city" required>
          <warehouse-city-select v-model="draft.city" input-id="site-city" :disabled="saving" />
        </el-form-item>
        <div class="wb-controls">
          <el-button :disabled="saving" @click="visible = false">取消</el-button>
          <el-button type="primary" native-type="submit" :disabled="!draft.name || !draft.city" :loading="saving">保存仓库</el-button>
        </div>
      </el-form>
    </el-dialog>
  </section>
</template>

<script>
import { createWarehouseSite, listWarehouseSites, updateWarehouseSiteCity } from '@/api/warehouseNetwork'
import WarehouseCitySelect from '@/components/warehouseCitySelect.vue'

const newSite = () => ({ name: '', city: '' })

export default {
  components: { WarehouseCitySelect },
  data: () => ({ sites: [], draft: newSite(), visible: false, loading: false, failed: false, saving: false, savingCities: {} }),
  created() { this.load() },
  methods: {
    async load() {
      this.loading = true
      this.failed = false
      try { this.sites = (await listWarehouseSites()).data }
      catch (_) { this.failed = true }
      finally { this.loading = false }
    },
    open() { this.draft = newSite(); this.visible = true },
    async changeCity(site, city) {
      if (this.savingCities[site.id] || site.city === city) return
      const previous = site.city
      this.$set(this.savingCities, site.id, true)
      site.city = city
      try {
        const { data } = await updateWarehouseSiteCity(site.id, city)
        site.city = data.city
        this.$message.success('所在城市已更新')
        this.$emit('changed')
      } catch (_) {
        site.city = previous
      } finally { this.$delete(this.savingCities, site.id) }
    },
    async save() {
      if (this.saving || !this.draft.name || !this.draft.city) return
      this.saving = true
      try {
        await createWarehouseSite(this.draft)
        this.visible = false
        this.$message.success('仓库已添加')
        this.$emit('changed')
        await this.load()
      } catch (_) { /* The request interceptor reports save failures. */ }
      finally { this.saving = false }
    }
  }
}
</script>

<style scoped>
.warehouse-city-label { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
