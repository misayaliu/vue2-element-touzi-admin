<template>
  <el-dialog :title="orders.length > 1 ? '批量追加内部备注' : '订单内部备注'" :visible.sync="visible" width="min(660px, 95vw)"
    :close-on-click-modal="false" :show-close="!saving" :close-on-press-escape="!saving">
    <p v-if="orders.length" class="target">{{ orders.length > 1 ? `已选 ${orders.length} 单 · ` : '' }}{{ orders.slice(0, 4).map(order => order.orderId).join('、') }}{{ orders.length > 4 ? '等' : '' }}</p>
    <el-form label-position="top" @submit.native.prevent="save">
      <el-form-item label="追加备注"><el-input v-model.trim="text" :disabled="saving" type="textarea" :rows="3" maxlength="500" show-word-limit placeholder="仅供当前租户查看" /></el-form-item>
      <el-button type="primary" native-type="submit" :loading="saving" :disabled="!text">保存备注</el-button>
    </el-form>
    <section v-if="orders.length === 1" class="history" v-loading="loading">
      <h3>最近备注</h3>
      <p v-if="!notes.length && !loading">暂无内部备注</p>
      <div v-for="(entry, index) in notes" :key="index" class="note-entry">
        <p>{{ entry.text }}</p><small>{{ entry.operator }} · {{ entry.createdAt }}</small>
      </div>
    </section>
  </el-dialog>
</template>

<script>
import { appendOrderNotes, getOrderNotes } from '@/api/fulfillment'
import { warehouseOperationId } from '@/api/warehouse'

export default {
  name: 'OrderNotesDialog',
  data() { return { visible: false, orders: [], text: '', requestId: '', notes: [], saving: false, loading: false, sequence: 0 } },
  methods: {
    open(orders) {
      this.orders = orders.slice()
      this.text = ''
      this.notes = []
      this.requestId = warehouseOperationId()
      this.visible = true
      this.load()
    },
    async load() {
      const current = ++this.sequence
      this.loading = this.orders.length === 1
      if (!this.loading) return
      try {
        const { data } = await getOrderNotes(this.orders[0])
        if (current === this.sequence) this.notes = data || []
      } catch (_) { /* Request errors are shown by the interceptor. */ }
      finally { if (current === this.sequence) this.loading = false }
    },
    async save() {
      if (!this.text || this.saving) return
      this.saving = true
      try {
        const { data } = await appendOrderNotes({ requestId: this.requestId, text: this.text,
          orders: this.orders.map(({ platform, shopId, orderId }) => ({ platform, shopId, orderId })) })
        this.$message.success(`已为 ${data} 个订单追加备注`)
        this.$emit('updated')
        this.text = ''
        this.requestId = warehouseOperationId()
        if (this.orders.length > 1) this.visible = false
        else await this.load()
      } catch (_) { /* Request errors are shown by the interceptor. */ }
      finally { this.saving = false }
    }
  }
}
</script>

<style scoped>
.target,.history small { color: var(--erp-muted); }
.target { margin-top: 0; }
.history { margin-top: 18px; padding-top: 12px; border-top: 1px solid var(--erp-line); max-height: 290px; overflow: auto; }
.history h3 { font-size: 14px; margin: 0 0 8px; }
.note-entry { margin-bottom: 8px; padding: 10px 12px; background: var(--erp-canvas); border-radius: 7px; }
.note-entry p { margin: 0 0 4px; white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
