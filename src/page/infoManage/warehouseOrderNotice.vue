<template>
  <section class="notice" v-loading="working">
    <button v-if="!standalone" class="notice-toggle" type="button" :aria-expanded="expanded" @click="toggle">国内仓配预报</button>
    <template v-if="expanded">
      <div v-if="failed" class="notice-actions"><el-alert title="预报加载失败" type="error" :closable="false" />
        <el-button size="small" @click="reload">重新加载</el-button></div>
      <template v-else-if="loaded">
        <div class="notice-status">
          <el-tag size="mini" :type="saved && saved.receivedAt ? 'success' : 'info'">
            {{ noticeStatus }}
          </el-tag>
          <span v-if="saved && saved.receivedAt">{{ saved.receivedAt }} · {{ saved.receivedBy }}</span>
          <span v-else-if="saved && saved.updatedAt">更新 {{ saved.updatedAt }} · {{ saved.updatedBy }}</span>
        </div>
        <form class="notice-form" @submit.prevent="save">
          <label><span>打包来源</span>
            <el-select v-model="draft.source" :disabled="locked" size="small" @change="draft.sourceNumber = ''">
              <el-option label="国内快递" value="PARCEL" /><el-option label="仓库库存" value="STOCK" />
            </el-select>
          </label>
          <label><span>国内仓库</span><el-input v-model.trim="draft.warehouse" :disabled="locked" size="small" maxlength="120" placeholder="输入国内仓库名称" /></label>
          <label><span>{{ draft.source === 'PARCEL' ? '国内快递单号' : '库存 SKU' }}</span>
            <el-input v-model.trim="draft.sourceNumber" :disabled="locked" size="small" maxlength="120" :placeholder="draft.source === 'PARCEL' ? '输入或扫描快递单号' : '输入仓库库存 SKU'" />
          </label>
          <div class="notice-actions" v-if="!locked">
            <el-button size="small" type="primary" native-type="submit" :disabled="!valid || !changed">保存预报</el-button>
            <el-button v-if="draft.source === 'STOCK'" size="small" :disabled="!saved || changed" @click="receive">确认配货</el-button>
          </div>
        </form>
        <small v-if="!locked" class="notice-hint">{{ draft.source === 'STOCK' ? '库存预报用于通知仓库配货，库存占用与扣减在「库存与出库」办理。' : '多票国内快递用 / 分隔。全部签收后自动完成收货。' }}</small>
        <el-table v-if="parcels.length" :data="parcels" class="parcel-receipt" size="small">
          <el-table-column prop="trackingNumber" label="国内快递单号" min-width="135" />
          <el-table-column label="到仓状态" min-width="125" v-slot="{ row }">
            <el-tag size="mini" :type="row.status === 'RECEIVED' ? 'success' : row.status === 'PENDING' ? 'info' : 'warning'">{{ parcelLabels[row.status] }}</el-tag>
            <small v-if="row.note" class="parcel-note">{{ row.note }}</small>
          </el-table-column>
          <el-table-column v-if="!received && !readOnly" label="操作" min-width="132" v-slot="{ row }">
            <el-button type="text" :disabled="changed || working || row.status === 'RECEIVED'" @click="mark(row, 'RECEIVED')">签收</el-button>
            <el-button type="text" :disabled="changed || working" @click="mark(row, 'MISSING')">少到</el-button>
            <el-button type="text" :disabled="changed || working" @click="mark(row, 'WRONG')">错到</el-button>
          </el-table-column>
        </el-table>
      </template>
    </template>
  </section>
</template>

<script>
import { getOrderNotice, getOrderNoticeParcels, receiveOrderNotice, saveOrderNotice, updateOrderNoticeParcel } from '@/api/warehouse'

const emptyDraft = () => ({ source: 'PARCEL', warehouse: '', sourceNumber: '' })
const parcelLabels = { PENDING: '待签收', RECEIVED: '已签收', MISSING: '少到', WRONG: '错到' }

export default {
  props: { order: { type: Object, required: true }, standalone: Boolean, readOnly: Boolean },
  data() {
    return { expanded: this.standalone, loaded: false, failed: false, working: false, saved: null, draft: emptyDraft(), parcels: [], parcelLabels }
  },
  computed: {
    noticeStatus() {
      if (!this.saved) return '未预报'
      if (this.saved.source === 'STOCK') return this.received ? '已配货' : '已预报 · 待配货'
      return this.received ? '已确认收货' : '已预报 · 待收货'
    },
    received() { return !!(this.saved && this.saved.receivedAt) },
    locked() { return this.received || this.readOnly || this.parcels.some(row => row.status !== 'PENDING') },
    valid() { return !!this.draft.warehouse && !!this.draft.sourceNumber &&
      (this.draft.source !== 'PARCEL' || /^[A-Za-z0-9][A-Za-z0-9._/-]{0,119}$/.test(this.draft.sourceNumber)) },
    changed() { return !this.saved || Object.keys(this.draft).some(key => this.draft[key] !== this.saved[key]) }
  },
  mounted() { if (this.expanded) this.reload() },
  methods: {
    async run(action) {
      if (this.working) return
      this.working = true
      try { await action() } catch (_) { /* API interceptor displays request errors. */ }
      finally { this.working = false }
    },
    apply(saved) {
      this.saved = saved
      this.draft = saved ? { source: saved.source, warehouse: saved.warehouse, sourceNumber: saved.sourceNumber } : emptyDraft()
      this.loaded = true
      this.failed = false
    },
    reload() {
      return this.run(async () => {
        try { await this.readSaved() } catch (_) { this.failed = true }
      })
    },
    async readSaved(saved) {
      if (saved === undefined) saved = (await getOrderNotice(this.order)).data
      this.parcels = saved && saved.source === 'PARCEL' ? (await getOrderNoticeParcels(this.order)).data || [] : []
      this.apply(saved)
    },
    toggle() {
      if (this.working) return
      this.expanded = !this.expanded
      if (!this.expanded) return
      return this.reload()
    },
    save() {
      if (!this.valid || !this.changed || this.locked) return
      return this.run(async () => {
        await this.readSaved((await saveOrderNotice(this.order, this.draft)).data)
        this.$emit('updated')
        this.$message.success('国内仓配预报已保存')
      })
    },
    async receive() {
      if (!this.saved || this.changed || this.locked || this.draft.source !== 'STOCK') return
      try { await this.$confirm('确认国内仓库已配齐该订单的货物？', '确认配货', { type: 'warning' }) } catch (_) { return }
      return this.run(async () => {
        this.apply((await receiveOrderNotice(this.order, this.draft)).data)
        this.$emit('updated')
        this.$message.success('已确认配货')
      })
    },
    async mark(row, status) {
      if (this.changed || this.received || this.readOnly || this.working) return
      let note = ''
      if (status !== 'RECEIVED') {
        try {
          const result = await this.$prompt('填写到仓异常说明', parcelLabels[status], { inputValidator: value =>
            !!value && !!value.trim() && value.trim().length <= 300 || '请输入 1 至 300 个字符' })
          note = result.value.trim()
        } catch (_) { return }
      }
      return this.run(async () => {
        const { data } = await updateOrderNoticeParcel(this.order, { trackingNumber: row.trackingNumber, status, note })
        this.parcels = data.parcels
        this.apply(data.notice)
        this.$emit('updated')
        this.$message.success(this.received ? '全部快递已签收' : '已记录包裹状态')
      })
    }
  }
}
</script>

<style scoped>
.notice { margin-top: 14px; border: 1px solid #dfe7f2; border-radius: 8px; background: #f8faff; padding: 12px; }
.notice-toggle { padding: 0; border: 0; background: transparent; color: #245dae; cursor: pointer; font-weight: 600; }
.notice-status,.notice-form,.notice-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.notice-status,.notice-form,.notice .el-alert { margin-top: 10px; }
.notice-form label { display: grid; gap: 4px; flex: 1 0 145px; font-size: 12px; }
.notice-actions { flex-basis: 100%; }
.notice-hint { display: block; color: var(--erp-muted); margin-top: 10px; }
.parcel-receipt { margin-top: 10px; }
.parcel-note { display: block; overflow-wrap: anywhere; }
</style>
