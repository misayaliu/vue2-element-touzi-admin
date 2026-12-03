<template>
  <el-dialog :visible.sync="visible" :title="orders.length > 1 ? '批量面单' : '订单面单'" width="min(930px, 96vw)" :show-close="!busy"
    :close-on-click-modal="!busy" :close-on-press-escape="!busy">
    <div class="label-toolbar">
      <strong>已查询 {{ completed }} / {{ orders.length }} 单</strong>
      <span>可打开 {{ ready }} 份</span>
      <span v-if="pendingRows.length" role="status">{{ pendingRows.length }} 份处理中{{ pollRound < 8 ? '，自动查询' : '，可手动重新查询' }}</span>
      <el-checkbox v-model="readyOnly" :disabled="busy">只看可打开</el-checkbox>
      <el-button size="small" icon="el-icon-refresh" :disabled="loading || busy || !orders.length" @click="refresh">重新查询</el-button>
      <el-button size="small" icon="el-icon-upload2" :loading="uploading" :disabled="loading || busy" @click="selectUpload()">{{ orders.length > 1 ? '批量上传 PDF' : '上传 PDF 面单' }}</el-button>
      <input ref="files" type="file" accept=".pdf,application/pdf" :multiple="orders.length > 1" hidden @change="uploadFiles" />
      <el-button size="small" icon="el-icon-printer" :loading="printing" :disabled="loading || busy || !printSelection.length" @click="printSelected">合并打印（{{ printSelection.length }}）</el-button>
      <el-button v-if="requestable || submitting" size="small" type="primary" :loading="submitting"
        :disabled="loading || busy || !requestSelection.length" @click="requestLabels(requestSelection)">申请勾选的面单（{{ requestSelection.length }}）</el-button>
    </div>
    <label v-if="orders.length === 1" class="upload-hint label-barcode" for="label-barcode">
      PDF 面单条码（选填）
      <el-input id="label-barcode" v-model.trim="uploadBarcode" size="small" maxlength="104" :disabled="busy"
        placeholder="输入或扫描后上传 PDF" />
    </label>
    <p v-if="orders.length > 1" class="note upload-hint">批量上传时，请按订单号或货件号命名文件，例如 <strong>{{ orders[0].orderId }}.pdf</strong>。</p>
    <el-alert v-if="uploadErrors.length" type="warning" :closable="false" show-icon class="upload-hint" title="以下文件未上传">
      <div v-for="(error, index) in uploadErrors" :key="index">{{ error }}</div>
    </el-alert>
    <el-table ref="table" v-loading="loading || submitting" :element-loading-text="submitting ? '正在申请面单' : '正在查询面单'"
      :aria-busy="String(loading || submitting)" :data="visibleRows" size="small" max-height="470" empty-text="暂无面单结果"
      @selection-change="selection = $event">
      <el-table-column type="selection" width="44" :selectable="row => (row.canRequest || printable(row)) && !busy" />
      <el-table-column label="平台" width="115" v-slot="{ row }">{{ platformLabel(row.order.platform) }}</el-table-column>
      <el-table-column label="订单 / 货件" min-width="155" v-slot="{ row }">{{ row.order.orderId }}</el-table-column>
      <el-table-column label="包裹／来源" min-width="122" v-slot="{ row }">{{ row.source === 'UPLOAD' ? '本地上传' : (row.packageId || '平台') }}</el-table-column>
      <el-table-column label="面单状态" min-width="220" v-slot="{ row }">
        <el-tag size="mini" :type="row.state === 'READY' ? 'success' : row.state === 'ERROR' ? 'danger' : 'info'">
          {{ stateLabel(row.state) }}
        </el-tag>
        <small v-if="row.note" class="note">{{ row.note }}</small>
        <small v-if="row.variants && row.variants.some(item => item.message)" class="note">{{ row.variants.filter(item => item.message).map(item => formatLabel(item.format) + '：' + item.message).join('；') }}</small>
      </el-table-column>
      <el-table-column label="操作" width="155" v-slot="{ row }">
        <div v-if="row.variants && row.variants.some(item => item.url)" class="label-links">
          <a v-for="item in row.variants.filter(item => item.url)" :key="item.format" :href="item.url" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">{{ formatLabel(item.format) }}</a>
        </div>
        <a v-else-if="row.url" :href="row.url" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">打开 PDF</a>
        <el-button v-else-if="printable(row)"
          size="mini" :loading="downloading === row" :disabled="!!downloading"
          @click="download(row)">下载面单</el-button>
        <el-button v-else-if="row.canRequest" size="mini" type="primary" :disabled="busy" @click="requestLabels([row])">申请面单</el-button>
        <div v-else-if="row.state === 'VERIFY_REQUIRED'" class="label-links">
          <el-button type="text" :disabled="busy" @click="openOrder(row)">查看平台包裹</el-button>
          <el-button type="text" :disabled="busy" @click="selectUpload(row)">上传确认后的 PDF</el-button>
        </div>
        <el-button v-else-if="row.state !== 'WAIT_TRACKING' && row.state !== 'REQUESTING' && row.state !== 'PROCESSING'"
          type="text" :disabled="busy" @click="openOrder(row)">{{ row.action || '查看平台包裹' }}</el-button>
      </el-table-column>
    </el-table>
  </el-dialog>
</template>

<script>
import { downloadUploadedLabel, fulfillmentDetails, fulfillmentLabel, printLabelFiles, shopeeFulfillment, uploadedLabel, uploadLabel } from '@/api/fulfillment'
import { ozonOrder } from '@/api/ozon'

const platformNames = { shopee: 'Shopee', tiktok: 'TikTok Shop', ozon: 'Ozon' }
const states = { READY: '可打开', PROCESSING: '等待平台生成', FAILED: '生成失败', ERROR: '查询失败',
  NOT_REQUESTED: '尚未申请', NEED_QUOTE: '需要选择报价', UNAVAILABLE: '暂无平台面单', VERIFY_REQUIRED: '申请结果待核对',
  WAIT_TRACKING: '面单生成中', REQUESTING: '正在申请面单', NEED_SHIPPING: '需要补充面单资料', SHIP_VERIFY: '申请结果待核对' }
const shopeeStatuses = ['PROCESSED', 'SHIPPED', 'TO_CONFIRM_RECEIVE', 'COMPLETED']
const shopeePackage = id => `/packages/${encodeURIComponent(id)}`
const labelFormats = { BIG: '大版 PDF', SMALL: '小版 PDF', DEFAULT: '打开 PDF' }

function row(order, packageId, state, extra = {}) {
  return { order, packageId, state, url: null, note: '', variants: [], canRequest: false, ozonEligible: false, workflow: false, ...extra }
}

function shopeeProgress(state) {
  const notes = {
    WAIT_TRACKING: '平台生成后会自动更新。',
    NEED_SHIPPING: '请补充 Shopee 要求的资料。',
    SHIP_VERIFY: '请到 Shopee 核对订单状态，再重新查询。',
    VERIFY_REQUIRED: '请到 Shopee 核对面单申请结果。',
    FAILED: '请重新申请面单。'
  }
  return { state, workflow: true, canRequest: state === 'FAILED', note: notes[state] || '',
    action: state === 'NEED_SHIPPING' ? '补充资料' : undefined }
}

async function readPackage(order, id, reader) {
  try { return await reader() } catch (error) {
    return row(order, id, 'ERROR', { note: error.message })
  }
}

async function readShopee(order) {
  const { data } = await shopeeFulfillment(order, '', 'get', undefined, false, true)
  const results = []
  for (const packet of data.packages) {
    const id = packet.id
    const open = ['READY_TO_SHIP', 'RETRY_SHIP'].includes(data.status)
    const submitted = open && packet.local.state === 'SUBMITTED'
    if (data.blocked) {
      results.push(row(order, id, 'UNAVAILABLE', { note: '订单已拦截，请先核对拦截原因' }))
      continue
    }
    if (packet.labelWorkflow && packet.labelWorkflow.state !== 'VERIFY_REQUIRED') {
      results.push(row(order, id, packet.labelWorkflow.state, shopeeProgress(packet.labelWorkflow.state)))
      continue
    }
    if (open && !submitted) {
      const checking = ['SUBMITTING', 'VERIFY_REQUIRED'].includes(packet.local.state)
      results.push(row(order, id, checking ? 'SHIP_VERIFY' : 'NOT_REQUESTED', checking ? shopeeProgress('SHIP_VERIFY') :
        { canRequest: true }))
      continue
    }
    if (!submitted && !shopeeStatuses.includes(data.status)) {
      results.push(row(order, id, 'UNAVAILABLE', { note: '当前平台状态无法申请面单', action: '核对订单状态' }))
      continue
    }
    if (submitted && !packet.labelWorkflow) {
      results.push(row(order, id, 'NOT_REQUESTED', { canRequest: true }))
      continue
    }
    results.push(await readPackage(order, id, async () => {
      const result = await shopeeFulfillment(order, shopeePackage(id) + '/label', 'get', undefined, false, true)
      if (packet.labelWorkflow && !['READY', 'PROCESSING'].includes(result.data)) {
        return row(order, id, 'VERIFY_REQUIRED', shopeeProgress('VERIFY_REQUIRED'))
      }
      return row(order, id, result.data, { canRequest: ['NOT_REQUESTED', 'FAILED'].includes(result.data) })
    }))
  }
  return results
}

async function readTiktok(order) {
  const { data } = await fulfillmentDetails(order, true)
  if (data.buyerCancellationRequested) return [row(order, '', 'UNAVAILABLE', { note: '买家已申请取消，请先核对平台订单' })]
  if (data.shippingType !== 'TIKTOK') return [row(order, '', 'UNAVAILABLE', { note: '该单使用卖家发货，请使用承运商面单' })]
  if (data.labelPurchase && ['VERIFY_REQUIRED', 'SUBMITTING'].includes(data.labelPurchase.state)) {
    return [row(order, data.labelPurchase.packageId, 'VERIFY_REQUIRED', { note: '请先在 TikTok Shop 核对包裹和费用' })]
  }
  if (data.canPurchaseLabel) return [row(order, '', 'NEED_QUOTE', { note: '填写包裹尺寸和重量，确认费用后购买', action: '查询报价' })]
  const results = []
  for (const packet of data.packages) {
    results.push(await readPackage(order, packet.id, async () => {
      const { data: label } = await fulfillmentLabel(order, packet.id, true)
      return label.url ? row(order, packet.id, 'READY', { url: label.url }) :
        row(order, packet.id, 'UNAVAILABLE', { note: '平台尚未返回面单文件' })
    }))
  }
  return results
}

async function readOzon(order) {
  const { data } = await ozonOrder(order, '', 'get', undefined, true)
  const postings = new Set([order.orderId, ...(data.splitPostings || [])])
  const results = []
  for (const id of postings) {
    const posting = { ...order, orderId: id }
    results.push(await readPackage(posting, id, async () => {
      const details = id === order.orderId ? data : (await ozonOrder(posting, '', 'get', undefined, true)).data
      if (!details.labelRequested) return details.canLabel ? row(posting, id, 'NOT_REQUESTED', { canRequest: true, ozonEligible: true }) :
        row(posting, id, 'UNAVAILABLE', details.canPack ? { note: '先完成组包，再申请面单', action: '去组包' } :
          { note: 'Ozon 当前未开放该货件的面单申请，请核对货件状态' })
      const { data: label } = await ozonOrder(posting, '/label', 'get', undefined, true)
      return row(posting, id, label.status, { url: label.url, note: label.message, variants: label.variants || [],
        ozonEligible: details.canLabel === true, canRequest: label.status === 'FAILED' && details.canLabel === true })
    }))
  }
  return results
}

const readers = { shopee: readShopee, tiktok: readTiktok, ozon: readOzon }

export default {
  data() {
    return { visible: false, orders: [], slots: [], completed: 0, loading: false, generation: 0,
      readyOnly: false, downloading: null, selection: [], submitting: false, uploading: false, printing: false, uploadErrors: [],
      pollTimer: null, pollRound: 0, uploadOrder: null, uploadBarcode: '' }
  },
  computed: {
    rows() {
      const unique = new Map()
      this.slots.forEach(rows => rows.forEach(row => {
        const key = JSON.stringify([row.order.platform, row.order.shopId, row.order.orderId, row.packageId, row.source])
        if (!unique.has(key) || row.state === 'READY') unique.set(key, row)
      }))
      return Array.from(unique.values())
    },
    ready() { return this.rows.filter(row => row.state === 'READY').length },
    pendingRows() {
      return this.rows.filter(row => row.source !== 'UPLOAD' && row.packageId && ['ozon', 'shopee'].includes(row.order.platform.toLowerCase()) &&
        (this.visible || (row.workflow && row.order.platform.toLowerCase() === 'shopee')) &&
        (['PROCESSING', 'WAIT_TRACKING', 'REQUESTING'].includes(row.state) || (row.variants || []).some(item => item.status === 'PROCESSING')))
    },
    requestable() { return this.rows.some(row => row.canRequest) },
    requestSelection() { return this.selection.filter(row => row.canRequest) },
    printSelection() { return this.selection.filter(this.printable) },
    busy() { return this.submitting || this.uploading || this.printing },
    visibleRows() { return this.readyOnly ? this.rows.filter(row => row.state === 'READY') : this.rows }
  },
  watch: {
    visible(value) {
      if (value) return
      this.generation++
      this.loading = false
      this.stopPolling()
      this.schedulePoll()
    }
  },
  beforeDestroy() { this.generation++; this.stopPolling() },
  methods: {
    async open(orders, { start = false, follow = start } = {}) {
      this.orders = [...orders]
      this.reportedReady = new Set()
      this.followReady = follow
      this.uploadBarcode = ''
      this.visible = true
      this.readyOnly = false
      this.uploadErrors = []
      if (start) await this.startShopeeOrders()
      else await this.refresh()
    },
    async startShopeeOrders() {
      this.stopPolling()
      const generation = ++this.generation
      this.completed = 0
      this.pollRound = 0
      this.slots = this.orders.map(() => [])
      this.loading = false
      this.submitting = true
      let next = 0
      const worker = async () => {
        while (generation === this.generation && next < this.orders.length) {
          const index = next++
          const order = this.orders[index]
          const result = await readPackage(order, '', async () => {
            const { data } = await shopeeFulfillment(order, '/label-workflow', 'post', undefined, false, true)
            return data.length ? data.map(item => row(order, item.packageId, item.state,
              { ...shopeeProgress(item.state), ...(item.note ? { note: item.note } : {}) })) :
              [row(order, '', 'UNAVAILABLE', { note: 'Shopee 尚未返回包裹，请稍后重新申请' })]
          })
          if (generation !== this.generation) return
          this.$set(this.slots, index, Array.isArray(result) ? result : [result])
          this.completed++
        }
      }
      try {
        await Promise.all(Array.from({ length: Math.min(3, this.orders.length) }, worker))
      } finally {
        if (generation === this.generation) {
          this.submitting = false
          this.reportReady()
          this.schedulePoll()
        }
      }
      if (generation === this.generation && this.visible && this.rows.length === 1 && this.rows[0].state === 'NEED_SHIPPING') {
        this.openOrder(this.rows[0])
      }
    },
    async refresh() {
      this.stopPolling()
      this.pollRound = 0
      const generation = ++this.generation
      const orders = this.orders
      this.completed = 0
      this.slots = orders.map(() => [])
      this.loading = true
      let next = 0
      const worker = async () => {
        while (generation === this.generation && next < orders.length) {
          const index = next++
          const order = orders[index]
          const [result, local] = await Promise.all([readPackage(order, '', async () => {
            const items = await readers[order.platform.toLowerCase()](order)
            return items.length ? items : [row(order, '', 'NOT_REQUESTED', { note: '平台尚未返回包裹' })]
          }), uploadedLabel(order).catch(() => null)])
          if (generation !== this.generation) return
          const rows = Array.isArray(result) ? result : [result]
          const checked = new Set([order.orderId])
          const splitUploads = []
          for (const item of rows) {
            if (checked.has(item.order.orderId)) continue
            checked.add(item.order.orderId)
            const upload = await uploadedLabel(item.order).catch(() => null)
            if (generation !== this.generation) return
            if (upload && upload.data) splitUploads.push(row(item.order, '', 'READY', {
              source: 'UPLOAD', note: `${upload.data.filename} · ${upload.data.pages} 页`
            }))
          }
          if (local && local.data) rows.unshift(row(order, '', 'READY', { source: 'UPLOAD', note: `${local.data.filename} · ${local.data.pages} 页` }))
          this.$set(this.slots, index, [...splitUploads, ...rows])
          this.completed++
        }
      }
      await Promise.all(Array.from({ length: Math.min(3, orders.length) }, worker))
      if (generation === this.generation) {
        this.loading = false
        this.reportReady()
        this.schedulePoll()
        return true
      }
    },
    reportReady() {
      if (!this.reportedReady) this.reportedReady = new Set()
      const ready = []
      this.slots.forEach((rows, index) => {
        const order = this.orders[index]
        if (!order || this.reportedReady.has(index)) return
        const upload = rows.some(row => row.source === 'UPLOAD' && row.order.orderId === order.orderId && this.printable(row))
        const shopee = order.platform.toLowerCase() === 'shopee' && rows.length && rows.every(this.printable)
        if (upload || shopee) {
          this.reportedReady.add(index)
          ready.push(order)
        }
      })
      if (!ready.length) return
      const focus = this.visible && this.followReady && this.orders.length === 1
      if (focus) this.visible = false
      this.$emit('ready', { orders: ready, focus, requested: this.followReady })
    },
    stopPolling() { if (this.pollTimer != null) clearTimeout(this.pollTimer); this.pollTimer = null },
    schedulePoll() {
      if (this.pollTimer != null || !this.pendingRows.length || this.pollRound >= 8) return
      this.pollTimer = setTimeout(this.pollPending, this.pollRound === 0 ? 3000 : Math.min(15000, 5000 * this.pollRound))
    },
    async pollPending() {
      this.pollTimer = null
      if (!this.pendingRows.length) return
      if (this.loading || this.busy) { this.schedulePoll(); return }
      const generation = this.generation
      const rows = this.pendingRows.slice()
      this.pollRound++
      let next = 0
      const worker = async () => {
        while (this.generation === generation && next < rows.length) {
          const current = rows[next++]
          try {
            if (current.order.platform.toLowerCase() === 'ozon') {
              const { data } = await ozonOrder(current.order, '/label', 'get', undefined, true)
              if (this.generation === generation) Object.assign(current, { state: data.status, url: data.url, note: data.message,
                variants: data.variants || [], canRequest: data.status === 'FAILED' && current.ozonEligible })
            } else if (current.workflow) {
              const { data } = await shopeeFulfillment(current.order, shopeePackage(current.packageId) + '/label-workflow', 'get', undefined, false, true)
              if (this.generation === generation && data) Object.assign(current, shopeeProgress(data.state))
            } else {
              const { data } = await shopeeFulfillment(current.order, shopeePackage(current.packageId) + '/label', 'get', undefined, false, true)
              if (this.generation === generation) {
                current.state = data === 'NOT_REQUESTED' ? 'PROCESSING' : data
                current.canRequest = data === 'FAILED'
              }
            }
          } catch (_) { /* Keep the last known status during intermittent polling failures. */ }
        }
      }
      await Promise.all(Array.from({ length: Math.min(3, rows.length) }, worker))
      if (this.generation === generation) {
        this.reportReady()
        this.schedulePoll()
      }
    },
    openOrder(row) {
      this.visible = false
      this.$emit('order', row.order, row.state === 'NEED_SHIPPING' ? { labelPackage: row.packageId } : undefined)
    },
    printable(row) { return row.state === 'READY' && (row.source === 'UPLOAD' || !!row.url || row.order.platform.toLowerCase() === 'shopee') },
    selectUpload(row) {
      this.uploadOrder = row ? row.order : null
      const input = this.$refs.files
      input.multiple = !row && this.orders.length > 1
      input.click()
    },
    async uploadFiles(event) {
      const files = Array.from(event.target.files || [])
      const target = this.uploadOrder
      this.uploadOrder = null
      event.target.value = ''
      if (!files.length || this.busy) return
      this.uploadErrors = []
      if (files.length > 25) return this.$message.warning('每次最多上传 25 个 PDF')
      const jobs = []
      const used = new Set()
      for (const file of files) {
        const base = file.name.replace(/\.pdf$/i, '')
        const matches = target ? [target] : this.orders.length === 1 ? this.orders : this.orders.filter(order => order.orderId === base)
        if (!/\.pdf$/i.test(file.name) || file.size === 0 || file.size > 5 * 1024 * 1024) {
          this.uploadErrors.push(`${file.name} · 请选择不超过 5 MB 的 PDF`)
        } else if (matches.length !== 1 || used.has(matches[0])) {
          this.uploadErrors.push(`${file.name} · 找不到唯一的匹配订单，请单独上传`)
        } else {
          used.add(matches[0])
          jobs.push({ file, order: matches[0] })
        }
      }
      if (!jobs.length) return
      if (this.rows.some(item => item.source === 'UPLOAD' && jobs.some(job => ['platform', 'shopId', 'orderId']
        .every(key => job.order[key] === item.order[key])))) {
        try { await this.$confirm('已上传过的订单会以新 PDF 替换原文件。', '替换面单', { type: 'warning' }) } catch (_) { return }
      }
      if (this.busy || !this.visible) return
      this.uploading = true
      let uploaded = 0
      try {
        for (const { order, file } of jobs) {
          try { await uploadLabel(order, file, this.orders.length === 1 ? this.uploadBarcode : ''); uploaded++ }
          catch (error) { this.uploadErrors.push(`${file.name} · ${error.message}`) }
        }
        if (uploaded) {
          this.uploadBarcode = ''
          this.$message.success(`已上传 ${uploaded} 份面单`)
          await this.refresh()
        }
      } finally { this.uploading = false }
    },
    async printSelected() {
      if (!this.printSelection.length || this.busy) return
      const entries = this.printSelection.map(({ order, packageId, source, variants, url }) => {
        const variant = (variants || []).find(item => item.url === url && item.status === 'READY')
        return { platform: order.platform, shopId: order.shopId, orderId: order.orderId, packageId,
          source: source || 'PLATFORM', format: variant && variant.format }
      })
      if (entries.length > 25) return this.$message.warning('每批最多合并 25 份，请分批打印')
      const preview = window.open('', '_blank')
      if (preview) { preview.opener = null; preview.document.body.textContent = '正在合并面单…' }
      this.printing = true
      try {
        const response = await printLabelFiles(entries)
        if (!(response.data instanceof Blob) || response.data.type.split(';')[0] !== 'application/pdf') throw new Error('没有收到可打印的 PDF')
        const url = URL.createObjectURL(response.data)
        if (preview && !preview.closed) preview.location.replace(url)
        else this.downloadFile(url, '批量面单.pdf')
        setTimeout(() => URL.revokeObjectURL(url), 120000)
      } catch (error) {
        if (preview) preview.close()
        const payload = error.response && error.response.data
        let message = error.message
        if (payload instanceof Blob) {
          try { const result = JSON.parse(await payload.text()); message = result.message || result.msg || message } catch (_) { /* Keep the original error. */ }
        }
        this.$message.error(message || '无法合并面单')
      } finally { this.printing = false }
    },
    async requestLabels(rows, confirmed = false) {
      const selected = rows.filter(row => row.canRequest)
      if (!selected.length || this.busy) return
      if (!confirmed && selected.some(row => row.order.platform.toLowerCase() !== 'shopee')) {
        const text = `确认向平台申请 ${selected.length} 份面单？`
        try { await this.$confirm(text, '申请面单', { type: 'warning' }) } catch (_) { return }
      }
      if (!this.visible || this.busy || selected.some(item => !item.canRequest)) return
      this.submitting = true
      this.stopPolling()
      this.pollRound = 0
      let submitted = 0
      try {
        for (const row of selected) {
          try {
            if (row.order.platform.toLowerCase() === 'shopee') {
              const response = await shopeeFulfillment(row.order, shopeePackage(row.packageId) + '/label-workflow', 'post',
                { arrange: true }, false, true)
              Object.assign(row, shopeeProgress(response.data.state))
              if (['WAIT_TRACKING', 'PROCESSING', 'REQUESTING', 'READY'].includes(row.state)) submitted++
            } else {
              await ozonOrder(row.order, '/label', 'post', undefined, true)
              row.state = 'PROCESSING'
              row.note = ''
              row.canRequest = false
              submitted++
            }
          } catch (error) {
            row.state = error.message && error.message.includes('待核对') ? 'VERIFY_REQUIRED' : 'ERROR'
            row.note = error.message
            row.canRequest = false
          }
        }
        if (selected.length > 1) this.$message.info(`已提交 ${submitted} 份，${selected.length - submitted} 份需核对`)
      } finally {
        this.submitting = false
        this.$refs.table.clearSelection()
        this.reportReady()
        this.schedulePoll()
      }
      if (selected.length === 1 && selected[0].state === 'NEED_SHIPPING') this.openOrder(selected[0])
    },
    async download(row) {
      this.downloading = row
      try {
        const response = row.source === 'UPLOAD' ? await downloadUploadedLabel(row.order) :
          await shopeeFulfillment(row.order, shopeePackage(row.packageId) + '/label/file', 'get', undefined, true)
        const file = response.data
        const mime = (response.headers['content-type'] || file.type || '').split(';')[0].trim().toLowerCase()
        const extension = { 'application/zip': 'zip', 'application/pdf': 'pdf' }[mime]
        if (!(file instanceof Blob) || !extension) {
          this.$message.error('未收到可下载的面单文件，请重新查询')
          return
        }
        const url = URL.createObjectURL(file)
        this.downloadFile(url, `${row.order.orderId}${row.packageId ? `-${row.packageId}` : ''}.${extension}`)
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      } catch (error) {
        if (!error.notified) this.$message.error(error.message || '无法下载面单')
      }
      finally { this.downloading = null }
    },
    downloadFile(url, filename) {
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      link.click()
    },
    platformLabel(platform) { return platformNames[platform.toLowerCase()] || platform },
    formatLabel(format) { return labelFormats[format] || labelFormats.DEFAULT },
    stateLabel(state) { return states[state] || state || '未知状态' }
  }
}
</script>

<style scoped>
.label-toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 14px; margin-bottom: 12px; }
.label-toolbar span,.note { color: #617287; }
.note { display: block; margin-top: 3px; overflow-wrap: anywhere; }
.upload-hint { margin-bottom: 12px; }
.label-barcode { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; color: var(--erp-muted); }
.label-barcode .el-input { width: min(260px, 100%); }
.label-links { display: flex; gap: 7px; flex-wrap: wrap; }
a { color: #245dae; }
</style>
