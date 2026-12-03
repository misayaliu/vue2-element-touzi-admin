<template>
  <el-dialog title="批量导入库存" :visible.sync="visible" width="min(780px, 96vw)" :show-close="!working" :close-on-click-modal="false">
    <p class="import-hint">从 Excel 复制五列并粘贴。顺序为仓库、SKU、商品名称、库位号、入库数量。库位号可留空，数量会增加到现有库存。</p>
    <el-input v-model="input" type="textarea" :rows="6" maxlength="48000" :disabled="working" aria-label="粘贴库存表"
      placeholder="从 Excel 粘贴库存数据" @input="clearPreview" />
    <el-table v-if="rows.length" :data="rows" size="small" max-height="280" class="import-preview">
      <el-table-column prop="warehouse" label="仓库" min-width="90" />
      <el-table-column prop="sku" label="SKU" min-width="120" />
      <el-table-column prop="name" label="商品名称" min-width="120" />
      <el-table-column prop="location" label="库位号" min-width="100" />
      <el-table-column prop="quantity" label="入库数量" width="90" />
    </el-table>
    <template #footer>
      <el-button :disabled="working" @click="visible = false">关闭</el-button>
      <el-button :disabled="!input.trim() || working" @click="validate">校验预览</el-button>
      <el-button type="primary" :loading="working" :disabled="!rows.length || working" @click="commit">导入 {{ rows.length }} 条</el-button>
    </template>
  </el-dialog>
</template>

<script>
import { importWarehouseStock, warehouseOperationId } from '@/api/warehouse'

export default {
  props: { scope: Object },
  name: 'WarehouseStockImportDialog',
  data() { return { visible: false, working: false, input: '', rows: [], batchId: '' } },
  methods: {
    open() { this.input = ''; this.clearPreview(); this.visible = true },
    clearPreview() { this.rows = []; this.batchId = '' },
    readRows() {
      const rows = this.input.split(/\r?\n/).filter(line => line.trim())
      if (rows.length && rows[0].startsWith('仓库\tSKU\t')) rows.shift()
      if (!rows.length || rows.length > 100) throw new Error('每批可粘贴 1 至 100 行库存')
      return rows.map((line, index) => {
        const cells = line.split('\t').map(value => value.trim())
        const [warehouse, sku, name, location, amount] = cells
        const quantity = Number(amount)
        if (cells.length !== 5 || !/^\d+$/.test(amount) || quantity > 2147483647) throw new Error(`第 ${index + 1} 行需要五列，数量为非负整数`)
        return { warehouse, sku, name, location, quantity }
      })
    },
    async validate() {
      if (this.working) return
      this.clearPreview()
      let rows
      try { rows = this.readRows() } catch (error) { return this.$message.warning(error.message) }
      const batchId = warehouseOperationId()
      this.working = true
      try {
        await importWarehouseStock({ batchId, rows, commit: false }, this.scope)
        this.batchId = batchId
        this.rows = rows
      } catch (_) { /* API interceptor displays validation errors. */ }
      finally { this.working = false }
    },
    async commit() {
      if (this.working || !this.rows.length) return
      this.working = true
      try {
        await importWarehouseStock({ batchId: this.batchId, rows: this.rows, commit: true }, this.scope)
        this.$message.success('库存导入完成')
        this.$emit('updated')
        this.visible = false
      } catch (_) { /* API interceptor displays import errors. */ }
      finally { this.working = false }
    }
  }
}
</script>

<style scoped>
.import-hint { margin-bottom: 12px; color: var(--erp-muted); }
.import-preview { margin-top: 12px; }
</style>
