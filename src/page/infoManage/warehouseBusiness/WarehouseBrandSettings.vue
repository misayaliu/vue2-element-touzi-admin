<template>
  <section class="wb-panel warehouse-brand-settings">
    <div>
      <h2>仓库 Logo</h2>
      <p>显示在仓库工作台和已发布的合作仓推广中。</p>
    </div>
    <div class="warehouse-brand-preview">
      <img v-if="version" :src="warehouseLogoUrl(null, version)" alt="当前仓库 Logo">
      <i v-else class="el-icon-office-building" aria-label="尚未上传 Logo" />
    </div>
    <div class="warehouse-brand-actions">
      <input ref="file" type="file" accept="image/png,image/jpeg" hidden @change="upload">
      <el-button type="primary" size="small" :loading="saving" @click="$refs.file.click()">{{ version ? '更换 Logo' : '上传 Logo' }}</el-button>
      <el-button v-if="version" size="small" :disabled="saving" @click="remove">移除</el-button>
      <p>PNG 或 JPG，最大 768 KB</p>
    </div>
  </section>
</template>

<script>
import { removeWarehouseLogo, saveWarehouseLogo, warehouseLogoUrl } from '@/api/warehouseNetwork'

export default {
  data: () => ({ saving: false }),
  computed: {
    version() { const brand = this.$store.getters.warehouseBrand; return brand && brand.logoVersion }
  },
  methods: {
    warehouseLogoUrl,
    upload(event) {
      const file = event.target.files[0]
      event.target.value = ''
      if (!file || this.saving) return
      if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 768 * 1024) {
        this.$message.warning('请选择 768 KB 以内的 PNG 或 JPG 图片')
        return
      }
      const reader = new FileReader()
      this.saving = true
      reader.onerror = () => { this.saving = false; this.$message.error('无法读取图片') }
      reader.onload = async () => {
        try {
          const { data } = await saveWarehouseLogo(reader.result)
          this.$store.commit('SET_WAREHOUSE_BRAND', data)
          this.$message.success('仓库 Logo 已更新')
        } catch (_) { /* The request interceptor displays errors. */ }
        finally { this.saving = false }
      }
      reader.readAsDataURL(file)
    },
    async remove() {
      if (this.saving) return
      this.saving = true
      try {
        const { data } = await removeWarehouseLogo()
        this.$store.commit('SET_WAREHOUSE_BRAND', data)
        this.$message.success('仓库 Logo 已移除')
      } catch (_) { /* The request interceptor displays errors. */ }
      finally { this.saving = false }
    }
  }
}
</script>

<style scoped>
.warehouse-brand-settings { display: flex; align-items: center; flex-wrap: wrap; gap: 14px 20px; margin-bottom: 16px; }
.warehouse-brand-settings h2 { margin-bottom: 5px; }
.warehouse-brand-settings p { margin: 5px 0 0; color: var(--erp-muted); font-size: 13px; }
.warehouse-brand-preview { display: grid; place-items: center; width: 68px; height: 68px; border: 1px solid var(--erp-line); border-radius: 12px; color: var(--erp-muted); background: var(--erp-surface); }
.warehouse-brand-preview img { width: 100%; height: 100%; object-fit: contain; padding: 5px; }
.warehouse-brand-preview i { font-size: 24px; }
</style>
