<template>
  <el-dialog title="货架与库位" :visible.sync="visible" width="min(760px, 96vw)" :close-on-click-modal="false" :show-close="!saving">
    <el-select v-model.trim="warehouse" filterable allow-create default-first-option placeholder="选择或输入仓库" @change="changeWarehouse">
      <el-option v-for="item in warehouses" :key="item" :value="item" />
    </el-select>
    <el-table v-loading="loading" :data="locations" size="small" empty-text="此仓库暂无自定义库位" class="location-table">
      <el-table-column prop="shelf" label="货架号" min-width="100" />
      <el-table-column prop="code" label="库位号" min-width="105" />
      <el-table-column prop="name" label="库位名称" min-width="100" />
      <el-table-column label="操作" min-width="182"><template slot-scope="{ row }">
        <el-button type="text" :disabled="saving" @click="edit(row)">编辑</el-button>
        <el-button type="text" @click="$emit('view', row); visible = false">查库存</el-button>
        <el-button type="text" @click="$emit('label', row)">二维码</el-button>
      </template></el-table-column>
    </el-table>
    <el-form class="location-form" label-position="top" size="small" @submit.native.prevent="save">
      <el-form-item label="货架号" required><el-input v-model.trim="draft.shelf" maxlength="60" placeholder="例如 A-03" /></el-form-item>
      <el-form-item label="库位号" required><el-input v-model.trim="draft.code" :disabled="editing" maxlength="40" placeholder="例如 A-03-02" /></el-form-item>
      <el-form-item label="库位名称"><el-input v-model.trim="draft.name" maxlength="80" placeholder="例如 二层左侧" /></el-form-item>
      <div class="location-actions">
        <el-button v-if="editing" size="small" @click="edit()">取消编辑</el-button>
        <el-button type="primary" size="small" native-type="submit" :disabled="!valid || loading" :loading="saving">{{ editing ? '保存库位' : '新建库位' }}</el-button>
      </div>
    </el-form>
  </el-dialog>
</template>

<script>
import { getWarehouseLocations, saveWarehouseLocation } from '@/api/warehouse'

export default {
  props: { scope: Object },
  name: 'WarehouseLocationsDialog',
  data() { return { visible: false, loading: false, saving: false, warehouse: '', warehouses: [], locations: [], draft: {}, editing: false, sequence: 0 } },
  computed: {
    valid() { return !!this.warehouse && !!this.draft.shelf && /^[a-z\d][a-z\d._-]{0,39}$/i.test(this.draft.code || '') }
  },
  methods: {
    open(warehouses, current) {
      this.warehouses = [...warehouses]
      this.warehouse = current || this.warehouses[0] || ''
      this.visible = true
      return this.changeWarehouse()
    },
    changeWarehouse() { this.edit(); return this.load() },
    edit(row) {
      this.editing = !!row
      this.draft = row ? { code: row.code, name: row.name, shelf: row.shelf } : { code: '', name: '', shelf: '' }
    },
    async load() {
      const sequence = ++this.sequence
      this.locations = []
      if (!this.warehouse) { this.loading = false; return }
      this.loading = true
      try {
        const { data } = await getWarehouseLocations(this.warehouse, this.scope)
        if (sequence === this.sequence) this.locations = data
      } catch (_) { /* The request interceptor displays the error. */ }
      finally { if (sequence === this.sequence) this.loading = false }
    },
    async save() {
      if (this.saving || !this.valid) return
      const code = this.draft.code.toUpperCase()
      if (!this.editing && this.locations.some(row => row.code === code)) return this.$message.warning('此仓库已有该库位号，请在列表编辑')
      this.saving = true
      try {
        await saveWarehouseLocation({ ...this.draft, warehouse: this.warehouse, code }, this.scope)
        if (!this.warehouses.includes(this.warehouse)) this.warehouses.push(this.warehouse)
        this.edit()
        await this.load()
        this.$emit('changed')
        this.$message.success('库位已保存')
      } catch (_) { /* The request interceptor displays the error. */ }
      finally { this.saving = false }
    }
  }
}
</script>

<style scoped>
.location-table { margin: 10px 0 14px; }
.location-form { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 8px 12px; }
.location-form ::v-deep .el-form-item { margin: 0; }
.location-actions { grid-column: 1 / -1; text-align: right; }
@media (max-width: 540px) { .location-form { grid-template-columns: 1fr; } }
</style>
