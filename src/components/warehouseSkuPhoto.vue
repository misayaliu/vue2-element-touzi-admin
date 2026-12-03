<template>
  <el-image v-if="url" :key="url" class="sku-photo" :src="url" :alt="name || sku"
    :preview-src-list="preview ? [url] : []" fit="contain">
    <span slot="placeholder" class="photo-empty" aria-hidden="true"><i class="el-icon-picture-outline"></i></span>
    <span slot="error" class="photo-empty" aria-label="图片暂不可用"><i class="el-icon-picture-outline"></i></span>
  </el-image>
  <span v-else class="sku-photo photo-empty" aria-label="暂无商品图片"><i class="el-icon-picture-outline" aria-hidden="true"></i></span>
</template>

<script>
import { warehouseSkuPhotoUrl } from '@/api/warehouse'

export default {
  props: { sku: String, name: String, src: String, available: Boolean, preview: Boolean, scope: Object },
  computed: { url() { return this.src || (this.available && this.sku ? warehouseSkuPhotoUrl(this.sku, this.scope) : '') } }
}
</script>

<style scoped>
.sku-photo { flex: 0 0 auto; width: 46px; height: 46px; border: 1px solid var(--erp-line); border-radius: 8px; background: var(--erp-surface); vertical-align: middle; }
.photo-empty { display: inline-grid; place-items: center; color: var(--erp-muted); background: var(--erp-canvas); font-size: 18px; }
.sku-photo .photo-empty { width: 100%; height: 100%; }
</style>
