<template>
  <section id="warehouse-directory" class="warehouse-settings" aria-labelledby="warehouse-directory-title" v-loading="loading">
    <header>
      <div><h2 id="warehouse-directory-title">仓库设置</h2><p>启用的仓库可用于新建采购和入库单，也可接收销售订单。</p></div>
      <el-button type="primary" icon="el-icon-plus" @click="edit()">新增仓库</el-button>
    </header>
    <el-alert v-if="failed" title="仓库设置加载失败" type="error" :closable="false" show-icon />
    <el-button v-if="failed" @click="load">重试</el-button>
    <ul v-else-if="rows.length" class="warehouse-settings-list">
      <li v-for="row in rows" :key="row.name">
        <div><strong>{{ row.name }}</strong><small v-if="row.description">{{ row.description }}</small>
          <small v-else-if="!row.configured">从已有仓库记录识别</small></div>
        <el-tag size="small" :type="row.active ? 'success' : 'info'">{{ row.active ? '已启用' : '已停用' }}</el-tag>
        <el-button type="text" :aria-label="'编辑仓库 ' + row.name" @click="edit(row)">编辑</el-button>
      </li>
    </ul>
    <p v-else-if="!loading" class="warehouse-empty">暂无仓库。</p>
    <el-dialog :title="editing ? '编辑仓库' : '新增仓库'" :visible.sync="visible" width="min(470px, 96vw)" append-to-body
      :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving">
      <el-form label-position="top" :disabled="saving" @submit.native.prevent="save">
        <el-form-item label="仓库名称" required><el-input v-model.trim="draft.name" :readonly="editing" maxlength="80" label="仓库名称" /></el-form-item>
        <el-form-item label="仓库说明"><el-input v-model.trim="draft.description" maxlength="200" label="仓库说明" /></el-form-item>
        <el-form-item label="仓库状态">
          <el-radio-group v-model="draft.active" aria-label="仓库状态">
            <el-radio :label="true">启用</el-radio><el-radio :label="false">停用</el-radio>
          </el-radio-group>
        </el-form-item>
        <p v-if="!draft.active" class="warehouse-empty">停用后可继续处理该仓库已有的单据。</p>
        <div class="warehouse-settings-save"><el-button native-type="submit" type="primary"
          :disabled="!draft.name || saving" :loading="saving">保存仓库</el-button></div>
      </el-form>
    </el-dialog>
  </section>
</template>

<script>
import { getWarehouseDirectory, saveWarehouseDirectoryEntry } from '@/api/warehouse'

export default {
  data: () => ({ rows: [], loading: true, failed: false, saving: false, editing: false, visible: false, draft: {} }),
  created() { this.load() },
  mounted() { if (this.$route.hash === '#warehouse-directory') this.$el.scrollIntoView({ block: 'start' }) },
  methods: {
    async load() {
      this.loading = true
      this.failed = false
      try { this.rows = (await getWarehouseDirectory()).data }
      catch (_) { this.failed = true }
      finally { this.loading = false }
    },
    edit(row) {
      this.editing = !!row
      this.draft = row ? { name: row.name, description: row.description, active: row.active } : { name: '', description: '', active: true }
      this.visible = true
    },
    async save() {
      if (!this.draft.name || this.saving) return
      if (!this.editing && this.rows.some(row => row.name === this.draft.name)) return this.$message.warning('仓库名称已存在，请编辑已有仓库')
      this.saving = true
      try {
        await saveWarehouseDirectoryEntry(this.draft)
        this.visible = false
        this.$message.success('仓库设置已保存')
        await this.load()
      } catch (_) { /* The request interceptor reports errors. */ }
      finally { this.saving = false }
    }
  }
}
</script>

<style scoped>
.warehouse-settings { max-width: 980px; margin-top: 18px; padding: 20px; border: 1px solid var(--erp-line); border-radius: var(--erp-radius); background: var(--erp-surface); scroll-margin: 80px; }
.warehouse-settings header { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
.warehouse-settings h2 { margin: 0 0 6px; font-size: 18px; }
.warehouse-settings p { margin: 0; color: var(--erp-muted); font-size: 13px; }
.warehouse-settings-list { margin: 14px 0 0; padding: 0; list-style: none; }
.warehouse-settings-list li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 16px; min-height: 54px; padding-block: 6px; border-top: 1px solid var(--erp-line); }
.warehouse-settings-list strong,.warehouse-settings-list small { overflow-wrap: anywhere; }
.warehouse-settings-list small { display: block; margin-top: 4px; color: var(--erp-muted); }
.warehouse-settings .warehouse-empty,.warehouse-empty { margin-top: 14px; color: var(--erp-muted); }
.warehouse-settings-save { display: flex; justify-content: flex-end; margin-top: 14px; }
</style>
