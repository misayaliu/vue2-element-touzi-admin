<template>
  <el-dialog title="批量仓配预报" :visible.sync="visible" width="min(920px, 96vw)" :close-on-click-modal="false" :show-close="!working" :close-on-press-escape="!working">
    <el-tabs v-model="mode" @tab-click="clearResults">
      <el-tab-pane label="选中订单" name="selected" :disabled="!orders.length || working">
        <p class="hint">为已选 {{ orders.length }} 单填写同一仓库与来源。已有不同预报的订单请单独核对。</p>
        <el-form inline label-position="top" class="source-form" :disabled="working" @submit.native.prevent="previewSelection">
          <el-form-item label="打包来源"><el-select v-model="draft.source" size="small" @change="resetSource">
            <el-option label="国内快递" value="PARCEL" /><el-option label="仓库库存" value="STOCK" />
          </el-select></el-form-item>
          <el-form-item label="国内仓库"><el-input v-model.trim="draft.warehouse" size="small" maxlength="120" @input="clearResults" /></el-form-item>
          <el-form-item :label="draft.source === 'PARCEL' ? '国内快递单号' : '库存 SKU'"><el-input v-model.trim="draft.sourceNumber" size="small" maxlength="120" @input="clearResults" /></el-form-item>
          <el-form-item><el-button size="small" type="primary" native-type="submit" :disabled="!draft.warehouse || !draft.sourceNumber">校验并预览</el-button></el-form-item>
        </el-form>
      </el-tab-pane>
      <el-tab-pane label="Excel 导入" name="file" :disabled="working">
        <p class="hint">支持 Shopee、TikTok Shop、Ozon 混合导入。店铺与长单号请保存为文本，最多 100 行。旧 Ozon 模板仍可使用。</p>
        <div class="file-actions">
          <el-button size="small" icon="el-icon-download" :disabled="working" @click="downloadTemplate">下载 Excel 模板</el-button>
          <el-button size="small" icon="el-icon-upload2" type="primary" :disabled="working" @click="$refs.workbook.click()">上传并预览</el-button>
          <input ref="workbook" type="file" accept=".xlsx" hidden @change="previewFile" />
        </div>
      </el-tab-pane>
    </el-tabs>
    <section v-loading="working" class="results" v-if="results.length || working">
      <div v-if="results.length" class="summary">可提交 {{ ready.length }} 条 · 已保存 {{ count('SAVED') }} 条 · 已存在 {{ count('UNCHANGED') }} 条 · 需处理 {{ count('ERROR') }} 条</div>
      <el-table :data="results" size="small" max-height="380">
        <el-table-column prop="row.line" label="行" width="48" />
        <el-table-column label="订单 / 店铺" min-width="145"><template slot-scope="{ row }">{{ row.row.orderId }}<small class="hint">{{ platformLabel(row.row.platform) }} · 店铺 {{ row.row.shopId }}</small></template></el-table-column>
        <el-table-column prop="row.warehouse" label="仓库" min-width="103" />
        <el-table-column label="来源" min-width="150"><template slot-scope="{ row }">{{ sourceLabel(row.row.source) }}<small class="hint">{{ row.row.sourceNumber }}</small></template></el-table-column>
        <el-table-column label="结果" min-width="195"><template slot-scope="{ row }">
          <el-tag size="mini" :type="row.status === 'ERROR' ? 'danger' : row.status === 'SAVED' ? 'success' : 'info'">{{ labels[row.status] }}</el-tag>
          <small v-if="row.message" class="hint">{{ row.message }}</small>
        </template></el-table-column>
      </el-table>
    </section>
    <template #footer>
      <el-button :disabled="working" @click="visible = false">关闭</el-button>
      <el-button type="primary" :loading="working" :disabled="!ready.length || working" @click="commit">提交 {{ ready.length }} 条新预报</el-button>
    </template>
  </el-dialog>
</template>

<script>
import { batchOrderNotices, commitWarehouseNoticeFile, getWarehouseNoticeTemplate, previewWarehouseNoticeFile } from '@/api/warehouse'

const labels = { READY: '可提交', SAVED: '已保存', UNCHANGED: '已存在', ERROR: '需处理' }

export default {
  name: 'WarehouseNoticeBatchDialog',
  data() { return { visible: false, orders: [], mode: 'file', draft: {}, working: false, results: [], labels } },
  computed: { ready() { return this.results.filter(item => item.status === 'READY') } },
  methods: {
    open(orders) {
      this.orders = orders
      this.mode = this.orders.length ? 'selected' : 'file'
      this.draft = { source: 'PARCEL', warehouse: '', sourceNumber: '' }
      this.results = []
      this.visible = true
    },
    sourceLabel(source) { return { PARCEL: '国内快递', STOCK: '仓库库存' }[source] || source },
    platformLabel(value) { return { shopee: 'Shopee', tiktok: 'TikTok Shop', ozon: 'Ozon' }[value || 'ozon'] },
    count(status) { return this.results.filter(item => item.status === status).length },
    clearResults() { if (!this.working) this.results = [] },
    resetSource() { this.draft.sourceNumber = ''; this.clearResults() },
    async downloadTemplate() {
      try {
        const { data } = await getWarehouseNoticeTemplate()
        if (!(data instanceof Blob) || !data.type.includes('spreadsheetml')) throw new Error('未收到 Excel 模板')
        const url = URL.createObjectURL(data)
        const link = document.createElement('a')
        link.href = url
        link.download = '仓配预报.xlsx'
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      } catch (error) { this.$message.error(error.message || '下载失败') }
    },
    previewSelection() {
      return this.runPreview(() => this.selectedNotices(this.orders, false))
    },
    async selectedNotices(orders, commit) {
      const refs = orders.map(({ platform, shopId, orderId }) => ({ platform, shopId: String(shopId), orderId }))
      const { data } = await batchOrderNotices({ ...this.draft, orders: refs }, commit)
      return { data: data.map((item, index) => ({ ...item, row: { ...this.draft, ...refs[index], line: orders[index].line || index + 1 } })) }
    },
    previewFile(event) {
      const file = event.target.files[0]
      event.target.value = ''
      if (file) return this.runPreview(() => previewWarehouseNoticeFile(file))
    },
    async runPreview(action) {
      if (this.working) return
      this.results = []
      this.working = true
      try { this.results = (await action()).data }
      catch (_) { /* Request errors are shown by the interceptor. */ }
      finally { this.working = false }
    },
    async commit() {
      if (this.working || !this.ready.length) return
      this.working = true
      try {
        const rows = this.ready.map(item => item.row)
        const { data } = await (this.mode === 'selected' ? this.selectedNotices(rows, true) : commitWarehouseNoticeFile(rows))
        const byLine = new Map(data.map(item => [item.row.line, item]))
        this.results = this.results.map(item => item.status === 'READY' ? byLine.get(item.row.line) || item : item)
        if (data.some(item => item.status === 'SAVED')) this.$emit('updated')
      } catch (_) { /* Request errors are shown by the interceptor. */ }
      finally { this.working = false }
    }
  }
}
</script>

<style scoped>
.hint { color: var(--erp-muted); }
small.hint { display: block; overflow-wrap: anywhere; }
.source-form,.file-actions { display: flex; align-items: flex-end; flex-wrap: wrap; gap: 8px 12px; }
.source-form ::v-deep .el-form-item,.file-actions .el-button { margin: 0; }
.source-form .el-select { width: 145px; }
.results { margin-top: 14px; min-height: 60px; }
.summary { margin-bottom: 10px; font-size: 13px; color: var(--erp-muted); }
</style>
