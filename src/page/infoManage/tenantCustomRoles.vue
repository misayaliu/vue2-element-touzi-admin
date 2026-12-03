<template>
  <el-dialog :visible="true" title="自定义角色" width="min(640px, 94vw)" :close-on-click-modal="false"
    :close-on-press-escape="!saving" :show-close="!saving" @close="$emit('close')">
    <template v-if="!draft">
      <div class="role-heading">
        <p>给成员分配角色后，成员使用角色允许且租户已开通的模块。</p>
        <el-button size="small" type="primary" icon="el-icon-plus" @click="edit()">新建角色</el-button>
      </div>
      <el-table :data="roles" row-key="id" empty-text="暂无自定义角色">
        <el-table-column prop="name" label="角色名称" min-width="156" show-overflow-tooltip />
        <el-table-column label="已配置模块" min-width="160" show-overflow-tooltip>
          <template slot-scope="{ row }">{{ row.features.map(featureLabel).join('、') || '无' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="80">
          <template slot-scope="{ row }"><el-tag :type="row.active ? 'success' : 'info'" size="mini">{{ row.active ? '已启用' : '已停用' }}</el-tag></template>
        </el-table-column>
        <el-table-column label="操作" width="65">
          <template slot-scope="{ row }"><el-button type="text" @click="edit(row)">编辑</el-button></template>
        </el-table-column>
      </el-table>
    </template>

    <el-form v-else label-position="top" @submit.native.prevent="save">
      <el-form-item label="角色名称" required>
        <el-input v-model="draft.name" maxlength="80" placeholder="例如只读库存" />
      </el-form-item>
      <el-form-item label="可用业务模块">
        <el-checkbox-group v-model="draft.features" class="feature-options" @change="updateFeatures">
          <el-checkbox v-for="feature in orderedFeatures" :key="feature" :label="feature"
            :disabled="feature === 'VIDEO' && !draft.features.includes('CHAT')">{{ featureLabel(feature) }}</el-checkbox>
        </el-checkbox-group>
      </el-form-item>
      <el-form-item v-if="draft.features.includes('INVENTORY') || draft.features.includes('PROFIT')" label="额外操作权限">
        <div class="operation-options">
          <el-checkbox v-if="draft.features.includes('INVENTORY')" v-model="draft.warehouseWrite">管理库存、出入库和采购</el-checkbox>
          <el-checkbox v-if="draft.features.includes('PROFIT')" v-model="draft.financeWrite">修改打包成本、执行财务同步</el-checkbox>
        </div>
      </el-form-item>
      <el-form-item label="角色状态">
        <el-switch v-model="draft.active" active-text="启用" />
        <small v-if="draft.id">更改权限或停用角色后，使用该角色的成员需要重新登录。</small>
      </el-form-item>
      <div class="role-actions">
        <el-button :disabled="saving" @click="draft = null">返回角色列表</el-button>
        <el-button type="primary" native-type="submit" :loading="saving" :disabled="!draft.name.trim()">保存角色</el-button>
      </div>
    </el-form>
  </el-dialog>
</template>

<script>
import { saveTenantRole } from '@/api/tenantAccounts'

const modules = {
  ORDERS: '订单认领', PACKING: '订单履约', INVENTORY: '库存与采购', TODO: '待办事项', CHAT: '智能客服',
  VIDEO: '客服视频', CUSTOMER_MARK: '客户标记', PROFIT: '利润分析', SALES: '销量统计', ANALYTICS: '商品归因',
  EXCHANGE_RATES: '汇率中心', EXCEL: 'Excel 工具', INTERNAL_PACKING: '我的待打包',
  CROSS_STOCK: '跨平台库存', VEHICLE: '车辆管理', MARKET_SALES: '汽车市场销量'
}

export default {
  props: { tenantId: String, roles: { type: Array, required: true }, features: { type: Array, required: true } },
  data() { return { draft: null, saving: false } },
  computed: {
    orderedFeatures() { return Object.keys(modules).filter(feature => this.features.includes(feature)) }
  },
  methods: {
    featureLabel(feature) { return modules[feature] || feature },
    edit(row) {
      this.draft = row
        ? { ...row, features: row.features.filter(feature => this.features.includes(feature)) }
        : { id: null, name: '', features: [], active: true, warehouseWrite: false, financeWrite: false }
      this.updateFeatures(this.draft.features)
    },
    updateFeatures(features) {
      if (!features.includes('INVENTORY')) this.draft.warehouseWrite = false
      if (!features.includes('PROFIT')) this.draft.financeWrite = false
      if (!features.includes('CHAT') && features.includes('VIDEO')) this.draft.features = features.filter(feature => feature !== 'VIDEO')
    },
    async save() {
      if (this.saving || !this.draft.name.trim()) return
      const { id, ...data } = this.draft
      this.saving = true
      try {
        await saveTenantRole(this.tenantId, id, data)
        this.$message.success('角色已保存')
        this.draft = null
        this.$emit('saved')
      } catch (_) { /* The request interceptor reports the failure. */ }
      finally { this.saving = false }
    }
  }
}
</script>

<style scoped>
.role-heading, .role-actions { display: flex; gap: 10px; justify-content: space-between; align-items: center; }
.role-heading { margin-bottom: 14px; }
.role-heading p, small { color: var(--erp-muted); }
.role-heading p { margin: 0; }
.role-actions { justify-content: flex-end; }
.feature-options, .operation-options { display: grid; grid-template-columns: repeat(auto-fit, minmax(142px, 1fr)); gap: 2px 12px; }
.operation-options { grid-template-columns: repeat(auto-fit, minmax(215px, 1fr)); }
.feature-options .el-checkbox, .operation-options .el-checkbox { margin: 0; }
.el-form-item { margin-bottom: 16px; }
small { display: block; line-height: 1.6; margin-top: 5px; }
</style>
