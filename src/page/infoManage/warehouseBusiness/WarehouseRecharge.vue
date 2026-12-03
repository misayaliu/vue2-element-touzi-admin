<template>
  <section class="wb-recharge">
    <div class="wb-toolbar">
      <div><h2>{{ operator ? '积分充值与审核' : '仓库积分充值' }}</h2>
        <p>{{ operator ? '核对转账凭证后，确认积分入账。' : partnership.warehouseName }}</p></div>
      <el-button v-if="!operator" size="small" @click="$emit('back')">返回合作仓</el-button>
    </div>
    <div class="wb-recharge-top">
      <section v-loading="loadingCollection" class="wb-panel wb-payment">
        <div class="wb-toolbar">
          <div><h3>{{ operator ? '仓库收款码' : '扫码转账' }}</h3>
            <p>{{ operator ? '收款码仅对已合作卖家的管理员开放。' : '核对收款人后付款，并保留转账凭证。' }}</p></div>
          <el-button v-if="operator" size="small" @click="openCollectionEditor">管理收款码</el-button>
        </div>
        <el-alert v-if="collectionFailed" type="error" title="收款信息加载失败" :closable="false">
          <el-button size="mini" @click="loadCollection">重试</el-button>
        </el-alert>
        <div v-if="channelOptions.length" class="wb-methods" role="group" aria-label="选择付款方式">
          <button v-for="method in channelOptions" :key="method" type="button" class="wb-method"
            :aria-pressed="channel === method" :disabled="mutating" @click="channel = method">
            {{ channelNames[method] }}<small v-if="operator || !collections[method].active">{{ methodStatus(method) }}</small>
          </button>
        </div>
        <div v-if="collection && collection.active" v-loading="loadingQr" class="wb-qr">
          <img v-if="qrUrl" :src="qrUrl" :alt="channelNames[channel] + '收款二维码'" width="136" height="136" />
          <div><small>收款人</small><strong>{{ collection.payee }}</strong>
            <el-button v-if="qrUrl" type="text" size="small" @click="collectionOpen = true">查看大图</el-button>
            <el-button v-else-if="qrFailed" size="mini" @click="loadQr">重新加载收款码</el-button>
          </div>
        </div>
        <p v-else-if="!loadingCollection && !collectionFailed" class="wb-note">
          {{ operator || collection ? methodStatus(channel) : active ? '仓库目前未展示收款码。' : '合作已结束，仍可查看以往的积分记录。' }}
        </p>
      </section>

      <section v-if="!operator" class="wb-panel wb-payment">
        <div class="wb-toolbar"><div><h3>提交积分充值申请</h3><p>每 1 元计为 1 积分，仓库审核通过后计入积分余额。</p></div></div>
        <form v-if="active && collection" class="wb-finance-form" @submit.prevent="submit">
          <p>付款方式 <strong>{{ channelNames[channel] }}</strong></p>
          <p v-if="!collection.active" class="wb-note">扫码入口当前已关闭，已转账的卖家仍可提交凭证。</p>
          <label class="wb-field" for="wb-amount">实际转账金额（人民币）
            <input id="wb-amount" v-model.trim="amount" type="text" inputmode="decimal" maxlength="17" placeholder="0.00" required :disabled="mutating" />
          </label>
          <label class="wb-field" for="wb-reference">转账单号
            <input id="wb-reference" v-model.trim="reference" type="text" maxlength="100" placeholder="付款记录中的交易单号" required :disabled="mutating" />
          </label>
          <label class="wb-field" for="wb-proof-upload">转账截图
            <input id="wb-proof-upload" ref="proofInput" type="file" accept="image/jpeg,image/png,image/webp" :disabled="mutating" @change="readPhoto($event, 'proof')" />
          </label>
          <img v-if="draftProof" class="wb-photo-preview" :src="draftProof" alt="待提交的转账截图" width="80" height="80" />
          <el-button type="primary" size="small" native-type="submit" :loading="mutating" :disabled="!amount || !reference || !draftProof || preparing">提交审核</el-button>
        </form>
        <p v-else class="wb-note">当前无法发起新的积分充值申请。</p>
      </section>
      <div v-else class="wb-panel wb-recharge-status">
        <h3>待审核申请</h3>
        <strong>{{ pending }}</strong>
        <button v-if="pending" type="button" class="wb-link" @click="state = 'PENDING'; apply()">查看待审核 <i class="el-icon-arrow-right" aria-hidden="true" /></button>
      </div>
    </div>

    <section v-loading="loadingRecords" class="wb-panel wb-records" aria-labelledby="wb-charge-records">
      <div class="wb-toolbar">
        <div><h3 id="wb-charge-records">积分充值记录</h3>
          <p v-if="!operator && sellerTotals">积分余额 <strong>{{ money(sellerTotals.pointsBalance) }} 积分</strong> · {{ sellerTotals.pending }} 笔待审核</p>
          <p v-if="!operator && sellerTotals && Number(sellerTotals.pointsPerOrder) > 0">
            每单出库扣减 {{ money(sellerTotals.pointsPerOrder) }} 积分
          </p>
        </div>
        <div class="wb-controls">
          <el-select v-if="operator" v-model="client" clearable filterable size="small" placeholder="全部客户" aria-label="积分充值客户" @change="apply">
            <el-option v-for="row in links" :key="row.id" :value="row.id" :label="row.sellerName" />
          </el-select>
          <el-select v-model="state" clearable size="small" placeholder="全部状态" aria-label="审核状态" @change="apply">
            <el-option v-for="(text, value) in statuses" :key="value" :value="value" :label="text" />
          </el-select>
        </div>
      </div>
      <el-alert v-if="recordsFailed" type="error" title="积分记录加载失败" :closable="false"><el-button size="mini" @click="loadRecords">重试</el-button></el-alert>
      <div v-else class="wb-scroll">
        <table class="wb-table">
          <thead><tr><th v-if="operator" scope="col">客户</th><th scope="col">转账单号</th><th scope="col">付款方式</th><th scope="col">申请积分</th><th scope="col">状态</th><th scope="col">提交时间</th><th scope="col">操作</th></tr></thead>
          <tbody>
            <tr v-for="row in rows" :key="row.id">
              <td v-if="operator">{{ row.sellerName }}</td><td>{{ row.reference }}</td><td>{{ channelNames[row.channel || 'LEGACY'] }}</td><td class="wb-money">{{ money(row.points) }} 积分</td>
              <td><span class="wb-status" :class="'wb-status-' + row.state.toLowerCase()">{{ statuses[row.state] }}</span></td>
              <td>{{ dateTime(row.createdAt) }}</td>
              <td><button type="button" class="wb-link" @click="showProof(row)">{{ operator && row.state === 'PENDING' ? '审核' : '查看' }}</button></td>
            </tr>
            <tr v-if="!rows.length"><td :colspan="operator ? 7 : 6" class="wb-empty-row">暂无积分充值记录</td></tr>
          </tbody>
        </table>
      </div>
      <el-pagination v-if="total > 20" :current-page="page" :page-size="20" :total="total" layout="prev, pager, next" small @current-change="changePage" />
    </section>

    <warehouse-points-debits :operator="operator" :link-id="operator ? client || undefined : linkId" />

    <el-dialog v-if="operator" title="收款设置" :visible.sync="editCollection" width="min(480px, 92vw)"
      :close-on-click-modal="!mutating" :show-close="!mutating" :close-on-press-escape="!mutating">
      <div class="wb-methods wb-methods-edit" role="group" aria-label="选择配置渠道">
        <button v-for="method in channelOptions" :key="method" type="button" class="wb-method"
          :aria-pressed="channel === method" :disabled="mutating" @click="channel = method">
          {{ channelNames[method] }}<small>{{ methodStatus(method) }}</small>
        </button>
      </div>
      <form v-if="channel !== 'LEGACY'" class="wb-finance-form" @submit.prevent="saveCollection">
        <label class="wb-field" for="wb-payee">收款人
          <input id="wb-payee" v-model.trim="payee" type="text" maxlength="100" required :disabled="mutating" />
        </label>
        <label class="wb-field" for="wb-qr-upload">{{ collection && collection.active ? '替换收款码' : '上传收款码' }}
          <input id="wb-qr-upload" ref="qrInput" type="file" accept="image/jpeg,image/png,image/webp" :disabled="mutating" @change="readPhoto($event, 'qr')" />
        </label>
        <img v-if="draftQr" class="wb-photo-preview" :src="draftQr" alt="待保存的收款码" width="80" height="80" />
        <div class="wb-controls">
          <el-button type="primary" size="small" native-type="submit" :loading="mutating" :disabled="!payee || !draftQr || preparing">保存收款码</el-button>
          <el-button v-if="collection && collection.active" size="small" :disabled="mutating" @click="removeCollection">关闭扫码入口</el-button>
        </div>
      </form>
      <div v-else class="wb-finance-form">
        <p class="wb-note">原收款码未标注付款方式。可上传到对应渠道，再关闭原入口。</p>
        <el-button v-if="collection && collection.active" size="small" :loading="mutating" @click="removeCollection">关闭原入口</el-button>
      </div>
    </el-dialog>
    <el-dialog :title="channelNames[channel] + '收款码'" :visible.sync="collectionOpen" width="min(450px, 92vw)">
      <div v-if="collection && qrUrl" class="wb-large-qr"><img :src="qrUrl" :alt="channelNames[channel] + '收款二维码'" /><strong>{{ collection.payee }}</strong></div>
    </el-dialog>
    <el-dialog :title="proofRow && operator && proofRow.state === 'PENDING' ? '审核积分充值' : '积分充值详情'"
      :visible.sync="proofOpen" width="min(580px, 92vw)" :close-on-click-modal="!mutating" :show-close="!mutating" :close-on-press-escape="!mutating" @close="closeProof">
      <div v-if="proofRow" v-loading="loadingProof" class="wb-proof-body">
        <dl class="wb-proof-info">
          <div v-if="operator"><dt>客户</dt><dd>{{ proofRow.sellerName }}</dd></div>
          <div><dt>实际转账金额</dt><dd>¥{{ money(proofRow.amount) }}</dd></div>
          <div><dt>申请积分</dt><dd>{{ money(proofRow.points) }} 积分</dd></div>
          <div><dt>付款方式</dt><dd>{{ channelNames[proofRow.channel || 'LEGACY'] }}</dd></div>
          <div><dt>转账单号</dt><dd>{{ proofRow.reference }}</dd></div>
          <div><dt>状态</dt><dd>{{ statuses[proofRow.state] }}</dd></div>
          <div v-if="proofRow.reviewedAt"><dt>审核时间</dt><dd>{{ dateTime(proofRow.reviewedAt) }}</dd></div>
          <div v-if="proofRow.reviewNote"><dt>审核说明</dt><dd>{{ proofRow.reviewNote }}</dd></div>
        </dl>
        <a v-if="proofUrl" :href="proofUrl" target="_blank" rel="noopener" class="wb-proof-image"><img :src="proofUrl" alt="查看完整转账截图" /></a>
        <el-button v-else-if="!loadingProof" size="small" @click="loadProof">重新加载转账截图</el-button>
        <label v-if="operator && proofRow.state === 'PENDING'" class="wb-field" for="wb-review-note">审核说明（驳回必填）
          <textarea id="wb-review-note" v-model.trim="reviewNote" maxlength="250" rows="2" :disabled="mutating" />
        </label>
      </div>
      <span v-if="proofRow && operator && proofRow.state === 'PENDING'" slot="footer">
        <el-button size="small" :disabled="!reviewNote" :loading="mutating" @click="review(false)">驳回</el-button>
        <el-button size="small" type="primary" :disabled="!proofUrl" :loading="mutating" @click="review(true)">确认积分入账</el-button>
      </span>
    </el-dialog>
  </section>
</template>

<script>
import {
  getWarehouseCollections, getWarehouseCollectionImage, saveWarehouseCollection, removeWarehouseCollection,
  getWarehouseRechargeTotals, getWarehouseRechargeRecords, submitWarehouseRecharge,
  reviewWarehouseRecharge, getWarehouseRechargeProof
} from '@/api/warehouseNetwork'
import { warehouseOperationId } from '@/api/warehouse'
import { prepareWarehouseFinancePhoto } from '@/utils/inboundPhoto'
import { money, dateTime } from './display'
import WarehousePointsDebits from './WarehousePointsDebits.vue'

const channelNames = { WECHAT: '微信支付', ALIPAY: '支付宝', LEGACY: '原收款码' }
const statuses = { PENDING: '待审核', APPROVED: '积分已入账', REJECTED: '已驳回' }

export default {
  components: { WarehousePointsDebits },
  props: { operator: Boolean, partnership: Object, links: { type: Array, default: () => [] }, initialClient: Number },
  data() {
    return {
      statuses, channelNames, collections: {}, channel: 'WECHAT', payee: '', qrUrl: '', draftQr: '', draftProof: '', preparing: false,
      amount: '', reference: '', requestKey: '', collectionOpen: false, editCollection: false,
      rows: [], total: 0, summaries: [], client: this.initialClient || '', state: '', page: 1,
      proofOpen: false, proofRow: null, proofUrl: '', reviewNote: '', mutating: false,
      loadingCollection: false, loadingQr: false, qrFailed: false, loadingRecords: false, loadingProof: false, collectionFailed: false, recordsFailed: false,
      collectionSequence: 0, qrSequence: 0, recordsSequence: 0, proofSequence: 0, photoSequence: 0, disposed: false
    }
  },
  computed: {
    linkId() { return this.operator ? undefined : this.partnership.id },
    active() { return !this.operator && this.partnership.state === 'ACTIVE' },
    pending() { return this.summaries.reduce((sum, row) => sum + row.pending, 0) },
    sellerTotals() { return this.summaries[0] },
    collection() { return this.collections[this.channel] },
    channelOptions() {
      return Object.keys(channelNames).filter(method => this.collections[method] || (this.operator && method !== 'LEGACY'))
    }
  },
  watch: {
    amount() { this.requestKey = '' },
    reference() { this.requestKey = '' },
    channel() {
      this.requestKey = ''
      this.resetQrDraft()
      this.loadQr()
    }
  },
  created() { this.load() },
  beforeDestroy() {
    this.disposed = true
    this.collectionSequence++
    this.qrSequence++
    this.recordsSequence++
    this.proofSequence++
    this.photoSequence++
    this.clearImage('qrUrl')
    this.clearImage('proofUrl')
  },
  methods: {
    money, dateTime,
    load() {
      if (this.operator || this.active) this.loadCollection()
      this.loadTotals()
      this.loadRecords()
    },
    clearImage(key) {
      if (this[key]) URL.revokeObjectURL(this[key])
      this[key] = ''
    },
    methodStatus(method) {
      const item = this.collections[method]
      if (!item) return '尚未上传收款码'
      return item.active ? '已开启' : '已关闭'
    },
    resetQrDraft() {
      if (!this.operator) return
      this.photoSequence++
      this.preparing = false
      this.draftQr = ''
      this.payee = (this.collection && this.collection.payee) || ''
      if (this.$refs.qrInput) this.$refs.qrInput.value = ''
    },
    openCollectionEditor() {
      this.resetQrDraft()
      this.editCollection = true
    },
    async loadCollection() {
      const sequence = ++this.collectionSequence
      this.loadingCollection = true
      this.collectionFailed = false
      try {
        const { data } = await getWarehouseCollections(this.linkId)
        if (sequence !== this.collectionSequence) return
        this.collections = Object.fromEntries(data.map(row => [row.channel, row]))
        if (!this.operator && (!this.collection || !this.collection.active) && this.channelOptions.length) {
          const selected = this.channelOptions.find(method => this.collections[method].active) || this.channelOptions[0]
          if (selected !== this.channel) { this.channel = selected; return }
        }
        this.loadQr()
      } catch (_) { if (sequence === this.collectionSequence) this.collectionFailed = true }
      finally { if (sequence === this.collectionSequence) this.loadingCollection = false }
    },
    async loadQr() {
      const sequence = ++this.qrSequence
      this.clearImage('qrUrl')
      this.qrFailed = false
      this.loadingQr = Boolean(this.collection && this.collection.active)
      if (!this.loadingQr) return
      try {
        const blob = await getWarehouseCollectionImage(this.linkId, this.channel)
        if (sequence === this.qrSequence) this.qrUrl = URL.createObjectURL(blob)
      } catch (_) { if (sequence === this.qrSequence) this.qrFailed = true }
      finally { if (sequence === this.qrSequence) this.loadingQr = false }
    },
    async loadTotals() {
      try {
        const { data } = await getWarehouseRechargeTotals(this.linkId)
        if (!this.disposed) this.summaries = data
      } catch (_) { /* Other requests continue to render. */ }
    },
    async loadRecords() {
      const sequence = ++this.recordsSequence
      this.loadingRecords = true
      this.recordsFailed = false
      try {
        const { data } = await getWarehouseRechargeRecords({
          linkId: this.operator ? this.client || undefined : this.linkId,
          state: this.state || undefined, page: this.page
        })
        if (sequence === this.recordsSequence) {
          this.rows = data.rows
          this.total = data.total
        }
      } catch (_) { if (sequence === this.recordsSequence) this.recordsFailed = true }
      finally { if (sequence === this.recordsSequence) this.loadingRecords = false }
    },
    apply() { this.page = 1; this.loadRecords() },
    changePage(page) { this.page = page; this.loadRecords() },
    async readPhoto(event, purpose) {
      const sequence = ++this.photoSequence
      const key = purpose === 'qr' ? 'draftQr' : 'draftProof'
      this[key] = ''
      const file = event.target.files[0]
      this.preparing = Boolean(file)
      if (!file) return
      try {
        const image = await prepareWarehouseFinancePhoto(file)
        if (sequence === this.photoSequence) this[key] = image
      } catch (error) {
        if (sequence === this.photoSequence) {
          this.$message.warning(error.message)
          event.target.value = ''
        }
      } finally { if (sequence === this.photoSequence) this.preparing = false }
    },
    async saveCollection() {
      if (this.mutating || this.preparing || !this.payee || !this.draftQr) return
      this.mutating = true
      try {
        await saveWarehouseCollection(this.channel, { payee: this.payee, image: this.draftQr })
        if (this.disposed) return
        this.draftQr = ''
        if (this.$refs.qrInput) this.$refs.qrInput.value = ''
        this.editCollection = false
        this.$message.success('收款码已保存')
        this.loadCollection()
      } catch (_) { /* The request interceptor reports errors. */ }
      finally { this.mutating = false }
    },
    async removeCollection() {
      const channel = this.channel
      try { await this.$confirm('关闭后，卖家仍可提交已转账的凭证。', '关闭' + this.channelNames[channel] + '入口', { type: 'warning' }) }
      catch (_) { return }
      if (this.disposed || this.mutating) return
      this.mutating = true
      try {
        await removeWarehouseCollection(channel)
        if (this.disposed) return
        this.editCollection = false
        this.$message.success('扫码入口已关闭')
        this.loadCollection()
      } catch (_) { /* The request interceptor reports errors. */ }
      finally { this.mutating = false }
    },
    async submit() {
      if (this.mutating || this.preparing || !this.draftProof || !this.collection || !this.active) return
      if (!/^\d{1,14}(\.\d{1,2})?$/.test(this.amount) || Number(this.amount) <= 0) {
        this.$message.warning('金额须大于零，最多两位小数')
        return
      }
      if (!/^[a-z0-9-]{6,100}$/i.test(this.reference)) {
        this.$message.warning('请填写 6–100 位的转账单号')
        return
      }
      if (!this.requestKey) this.requestKey = warehouseOperationId()
      this.mutating = true
      try {
        await submitWarehouseRecharge(this.linkId, { requestKey: this.requestKey, amount: this.amount, reference: this.reference, image: this.draftProof, channel: this.channel })
        if (this.disposed) return
        this.amount = this.reference = this.draftProof = this.requestKey = ''
        if (this.$refs.proofInput) this.$refs.proofInput.value = ''
        this.state = ''
        this.$message.success('积分充值申请已提交')
        this.apply()
        this.loadTotals()
      } catch (_) { /* Preserve the application key and form on failed requests. */ }
      finally { this.mutating = false }
    },
    showProof(row) {
      this.proofRow = row
      this.reviewNote = ''
      this.proofOpen = true
      this.loadProof()
    },
    async loadProof() {
      const sequence = ++this.proofSequence
      this.clearImage('proofUrl')
      this.loadingProof = true
      try {
        const blob = await getWarehouseRechargeProof(this.proofRow.id, this.linkId)
        if (sequence === this.proofSequence) this.proofUrl = URL.createObjectURL(blob)
      } catch (_) { /* The request interceptor reports errors. */ }
      finally { if (sequence === this.proofSequence) this.loadingProof = false }
    },
    closeProof() { this.proofSequence++; this.clearImage('proofUrl'); this.loadingProof = false },
    async review(approved) {
      if (this.mutating || (approved && !this.proofUrl) || (!approved && !this.reviewNote)) return
      if (approved) {
        try { await this.$confirm('请核对实际收到 ¥' + money(this.proofRow.amount) + '，确认计入 ' + money(this.proofRow.points) + ' 积分。', '确认积分入账', { type: 'warning' }) }
        catch (_) { return }
      }
      if (this.disposed || !this.proofOpen || this.mutating) return
      this.mutating = true
      try {
        await reviewWarehouseRecharge(this.proofRow.id, { approved, note: this.reviewNote })
        if (this.disposed) return
        this.$message.success(approved ? '积分已入账' : '已驳回申请')
        this.proofOpen = false
        this.apply()
        this.loadTotals()
        this.$emit('reviewed')
      } catch (_) { /* The request interceptor reports errors. */ }
      finally { this.mutating = false }
    }
  }
}
</script>
