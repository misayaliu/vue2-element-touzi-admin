<template>
  <div class="warehouse-select">
    <label class="warehouse-select-label" :for="inputId">{{ label }}</label>
    <el-select :id="inputId" :value="value" :disabled="disabled" :loading="loading" :clearable="clearable" :placeholder="placeholder"
      filterable @input="$emit('input', $event)" @change="$emit('change', $event)">
      <el-option v-for="row in options" :key="row.name" :label="row.name + (!row.active ? '（已停用）' : '')" :value="row.name" />
    </el-select>
    <span v-if="failed" class="warehouse-help">仓库加载失败 <button type="button" @click="load">重试</button></span>
    <span v-else-if="!loading && !options.length && !clearable" class="warehouse-help">
      <template v-if="assignmentOptions || receivingOptions">
        暂无生效的合作仓
        <router-link :to="{ name:'warehouseMarket' }">查看仓库合作</router-link>
      </template>
      <template v-else>
        暂无启用的仓库
        <router-link v-if="$store.getters.roles.includes('tenant-admin')" :to="{ name:'settingsCenter', hash:'#warehouse-directory' }">
          管理仓库
        </router-link>
        <template v-else>，请联系租户管理员。</template>
      </template>
    </span>
  </div>
</template>

<script>
import { getWarehouseDirectory, getWarehouseAssignmentOptions, getReceivingWarehouses } from '@/api/warehouse'

let warehouseSelectCount = 0

export default {
  props: {
    value: String, disabled: Boolean, clearable: Boolean, includeInactive: Boolean, autoSelect: Boolean, assignmentOptions: Boolean, receivingOptions: Boolean,
    label: { type: String, default: '仓库' }, placeholder: { type: String, default: '选择仓库' }
  },
  data: () => ({ rows: [], loading: true, failed: false, inputId: `warehouse-select-${++warehouseSelectCount}` }),
  computed: { options() { return this.rows.filter(row => this.includeInactive || row.active) } },
  created() { this.load() },
  methods: {
    async load() {
      this.loading = true
      this.failed = false
      try {
        this.rows = this.assignmentOptions || this.receivingOptions
          ? (await (this.receivingOptions ? getReceivingWarehouses() : getWarehouseAssignmentOptions())).data.map(name => ({ name, active: true }))
          : (await getWarehouseDirectory()).data
        this.$emit('loaded', this.rows)
        if (this.autoSelect && !this.value && this.options.length === 1) {
          this.$emit('input', this.options[0].name)
          this.$emit('change', this.options[0].name)
        }
      } catch (_) { this.failed = true }
      finally { this.loading = false }
    }
  }
}
</script>

<style scoped>
.warehouse-select .el-select { width: 100%; }
.warehouse-select-label { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.warehouse-help { display: block; margin-top: 5px; color: var(--erp-muted); font-size: 13px; line-height: 1.4; }
.warehouse-help a,.warehouse-help button { color: var(--erp-primary); text-decoration: underline; }
.warehouse-help button { padding: 2px 4px; border: 0; background: none; cursor: pointer; font: inherit; }
</style>
