<template>
  <el-dialog title="打印二维码" :visible.sync="visible" width="min(440px, 94vw)" @closed="reset">
    <div v-if="!batchMode" v-loading="loading" class="label-preview">
      <div ref="qr" class="label-qr" aria-label="仓库二维码"></div>
      <div v-if="target" class="label-copy">
        <strong>{{ target.reference }}</strong><span>{{ target.name }}</span>
        <small>{{ target.warehouse }}<template v-if="target.shelf"> · 货架 {{ target.shelf }}</template></small>
      </div>
    </div>
    <div v-else v-loading="loading" class="label-batch">
      <p>已生成 {{ batch.length }} 份标签</p>
      <ul v-if="failed.length" class="label-failed"><li v-for="(item, index) in failed" :key="index">{{ item }} 生成失败</li></ul>
      <div v-for="(item, index) in batch" :key="index" class="label-batch-row"><img :src="item.png" alt="" /><strong>{{ item.reference }}</strong><span>{{ item.warehouse }}</span></div>
    </div>
    <div slot="footer">
      <el-button @click="visible = false">关闭</el-button>
      <el-button type="primary" icon="el-icon-printer" :disabled="loading || (!png && !batch.length)" @click="print">打印标签</el-button>
    </div>
  </el-dialog>
</template>

<script>
import QRCode from 'qrcodejs2'
import { createWarehouseLabel } from '@/api/warehouse'

export default {
  props: { scope: Object },
  name: 'WarehouseLabelDialog',
  data() { return { visible: false, loading: false, target: null, png: '', batchMode: false, batch: [], failed: [], sequence: 0 } },
  methods: {
    async open(target) {
      const sequence = ++this.sequence
      this.target = target
      this.batchMode = false
      this.batch = []
      this.visible = true
      this.loading = true
      this.png = ''
      try {
        const url = await this.labelUrl(target)
        await this.$nextTick()
        if (!this.visible || sequence !== this.sequence) return
        this.$refs.qr.textContent = ''
        this.png = this.renderQr(this.$refs.qr, url)
      } catch (error) {
        if (this.visible && sequence === this.sequence && !error.notified) this.$message.error('二维码生成失败，请重新打开标签')
      } finally { if (sequence === this.sequence) this.loading = false }
    },
    async openBatch(targets) {
      const sequence = ++this.sequence
      Object.assign(this, { batchMode: true, batch: [], failed: [], png: '', target: null, loading: true, visible: true })
      for (const target of targets) {
        if (!this.visible || sequence !== this.sequence) return
        try {
          const url = await this.labelUrl(target)
          if (this.visible && sequence === this.sequence) this.batch.push({ ...target, png: this.renderQr(document.createElement('div'), url) })
        } catch (_) { if (this.visible && sequence === this.sequence) this.failed.push(target.reference) }
      }
      if (sequence === this.sequence) this.loading = false
    },
    async labelUrl({ kind, warehouse, reference }) {
      const { data } = await createWarehouseLabel({ kind, warehouse, reference }, this.scope)
      const href = this.$router.resolve(this.scope ? { name: 'warehouseStockroom',
        query: { label: data.id, client: String(this.scope.linkId), site: String(this.scope.siteId) } } :
        { name: 'warehouseInventory', query: { label: data.id } }).href
      return new URL(href, window.location.origin).href
    },
    renderQr(container, text) {
      new QRCode(container, { text, width: 240, height: 240, correctLevel: QRCode.CorrectLevel.M })
      return container.querySelector('canvas').toDataURL('image/png')
    },
    reset() {
      this.sequence++
      this.target = null
      this.png = ''
      this.batch = []
      if (this.$refs.qr) this.$refs.qr.textContent = ''
    },
    async print() {
      const items = this.batchMode ? this.batch : this.png && this.target ? [{ ...this.target, png: this.png }] : []
      if (!items.length) return
      const preview = window.open('', '_blank')
      if (!preview) return this.$message.warning('请允许打开标签打印窗口')
      preview.opener = null
      const doc = preview.document
      doc.title = '仓库标签'
      const style = doc.createElement('style')
      style.textContent = '@page{size:50mm 35mm;margin:0}body{margin:0;font:9pt sans-serif}main{display:grid;grid-template-columns:24mm 1fr;align-items:center;gap:2mm;width:46mm;height:31mm;padding:2mm}main+main{break-before:page}img{display:block;width:20mm;height:20mm;margin:2mm}strong,small{display:block;overflow-wrap:anywhere}small{font-size:7pt;margin-top:2mm}'
      doc.head.appendChild(style)
      await Promise.all(items.map(item => this.printPage(doc, item)))
      preview.focus(); preview.print()
    },
    printPage(doc, { reference, name, shelf, warehouse, png }) {
      const page = doc.createElement('main')
      const image = doc.createElement('img')
      image.alt = '仓库二维码'
      const ready = new Promise(resolve => { image.onload = resolve; image.onerror = resolve })
      image.src = png
      const copy = doc.createElement('div')
      for (const [tag, value] of [['strong', reference], ['small', name], ['small', [warehouse, shelf].filter(Boolean).join(' · ')]]) {
        const line = doc.createElement(tag)
        line.textContent = value
        copy.appendChild(line)
      }
      page.append(image, copy)
      doc.body.appendChild(page)
      return ready
    }
  }
}
</script>

<style scoped>
.label-preview { display: grid; grid-template-columns: 120px minmax(0,1fr); gap: 14px; align-items: center; min-height: 136px; }
.label-qr { padding: 8px; background: #fff; }
.label-qr ::v-deep canvas,.label-qr ::v-deep img { width: 104px; height: 104px; }
.label-copy { display: grid; gap: 5px; overflow-wrap: anywhere; }
.label-copy strong { font-size: 17px; }
.label-copy small { color: var(--erp-muted); }
.label-batch { min-height: 90px; max-height: 360px; overflow: auto; }
.label-batch-row { display: flex; align-items: center; gap: 10px; margin-top: 8px; }
.label-batch-row img { width: 32px; height: 32px; }
.label-failed { color: #a03631; margin: 6px 0; }
</style>
