<template>
  <main class="commission">
    <header class="heading">
      <div><h1>抽佣账单</h1><p>按租户核对已发货订单的服务费，确认后生成应收记录。</p></div>
      <el-select v-model="tenant" placeholder="选择租户" :disabled="busy" @change="changeTenant">
        <el-option v-for="item in tenants" :key="item.tenantId" :value="item.tenantId" :label="item.tenantName" />
      </el-select>
    </header>
    <div v-if="!tenant && !busy" class="panel"><el-empty description="选择租户后查看计费规则和账单" /></div>
    <template v-if="tenant">
      <section class="totals" aria-label="未作废应收记录">
        <div v-for="balance in balances" :key="balance.currency" class="balance">
          <span>{{ balance.currency }} 未收</span><strong>{{ balance.outstanding }}</strong>
          <small>应收 {{ balance.amount }} · 已收 {{ balance.paid }}</small>
        </div>
      </section>
      <section class="panel" v-loading="busy">
        <el-tabs v-model="tab" @tab-click="switchTab">
          <el-tab-pane label="规则与预览" name="preview">
            <el-form inline class="rule-form" @submit.native.prevent="saveRule">
              <el-form-item label="平台"><el-select v-model="platform" @change="changePlatform">
                <el-option v-for="item in platforms" :key="item.value" :value="item.value" :label="item.label" />
              </el-select></el-form-item>
              <el-form-item label="方式"><el-select v-model="draft.mode" @change="clearQuotes">
                <el-option value="OFF" label="关闭计费" /><el-option value="FIXED" label="固定服务费" />
                <el-option v-if="platform !== 'OZON'" value="PERCENT" label="按订单金额比例" />
              </el-select></el-form-item>
              <el-form-item v-if="draft.mode !== 'OFF'" :label="draft.mode === 'FIXED' ? '每单人民币' : '比例 %'">
                <el-input-number v-model="draft.rate" :min="0" :max="draft.mode === 'FIXED' ? 999999.99 : 100"
                  :precision="draft.mode === 'FIXED' ? 2 : 4" controls-position="right" @change="clearQuotes" />
              </el-form-item>
              <el-form-item><el-button native-type="submit" :disabled="!dirty" type="primary" plain>保存规则</el-button></el-form-item>
            </el-form>
            <p v-if="platform === 'OZON'">Ozon 按已发货货件计固定服务费。</p>
            <p v-else>比例计费使用订单记录中的金额和原币，按币种分开列账。</p>
            <div class="preview-actions">
              <el-date-picker v-model="dates" type="daterange" range-separator="至"
                start-placeholder="下单开始日期（北京时间）" end-placeholder="下单结束日期" @change="clearQuotes" />
              <el-button icon="el-icon-search" :disabled="!dates || dirty" @click="preview(1)">查找可计费订单</el-button>
              <el-button type="primary" :disabled="!selected.length || dirty" @click="book">确认记账（{{ selected.length }}）</el-button>
            </div>
            <el-table :data="quotes" @selection-change="selected = $event" empty-text="请选择下单日期后预览">
              <el-table-column type="selection" width="48" :selectable="row => row.amount != null" />
              <el-table-column prop="orderId" label="订单 / 货件" min-width="190" />
              <el-table-column prop="shopId" label="店铺 ID" min-width="145" />
              <el-table-column label="订单金额" min-width="132" v-slot="{ row }">{{ money(row.sourceAmount, row.sourceCurrency) }}</el-table-column>
              <el-table-column label="应收服务费" min-width="145" v-slot="{ row }">
                <strong v-if="row.amount != null">{{ money(row.amount, row.currency) }}</strong><span v-else>缺少有效金额或币种</span>
              </el-table-column>
            </el-table>
            <div v-if="previewPage > 1 || quotes.length >= 100" class="pagination">
              <el-button size="small" :disabled="previewPage === 1" @click="preview(previewPage - 1)">上一页</el-button>
              <span>第 {{ previewPage }} 页</span>
              <el-button size="small" :disabled="quotes.length < 100" @click="preview(previewPage + 1)">下一页</el-button>
            </div>
          </el-tab-pane>
          <el-tab-pane label="已记账明细" name="ledger">
            <div class="preview-actions">
              <el-button size="small" type="primary" :disabled="!receiptSelection.length" @click="openReceiptBatch">
                批量核销（{{ receiptSelection.length }}）
              </el-button>
            </div>
            <el-table :data="entries" empty-text="该租户尚无记账记录" @selection-change="receiptSelection = $event">
              <el-table-column type="selection" width="44" :selectable="row => !row.voidAt && Number(row.outstanding) > 0" />
              <el-table-column label="平台" width="112" v-slot="{ row }">{{ platformName(row.platform) }}</el-table-column>
              <el-table-column prop="orderId" label="订单 / 货件" min-width="188" />
              <el-table-column prop="shopId" label="店铺 ID" min-width="145" />
              <el-table-column label="服务费" min-width="115" v-slot="{ row }">{{ money(row.amount, row.currency) }}</el-table-column>
              <el-table-column label="已收 / 未收" min-width="130" v-slot="{ row }">
                <span>{{ money(row.paid, row.currency) }}</span><small>未收 {{ money(row.outstanding, row.currency) }}</small>
              </el-table-column>
              <el-table-column label="记账记录" min-width="185" v-slot="{ row }">
                <span>{{ row.bookedAt }}</span><small>{{ row.bookedBy }}</small>
              </el-table-column>
              <el-table-column label="状态" min-width="125" v-slot="{ row }">
                <el-tag size="mini" :type="row.voidAt ? 'info' : Number(row.outstanding) === 0 ? 'success' : 'warning'">{{ settlementStatus(row) }}</el-tag>
                <small v-if="row.voidReason">{{ row.voidReason }}</small>
              </el-table-column>
              <el-table-column label="操作" width="144" v-slot="{ row }">
                <el-button type="text" @click="openReceipts(row)">收款核销</el-button>
                <el-button v-if="!row.voidAt && !(Number(row.paid) > 0)" type="text" @click="voidRow(row)">作废</el-button>
              </el-table-column>
            </el-table>
            <div class="pagination">
              <el-button size="small" :disabled="page === 1" @click="loadLedger(page - 1)">上一页</el-button>
              <span>第 {{ page }} 页</span>
              <el-button size="small" :disabled="entries.length < 50" @click="loadLedger(page + 1)">下一页</el-button>
            </div>
          </el-tab-pane>
        </el-tabs>
      </section>
    </template>
    <el-dialog :visible.sync="receiptVisible" title="收款核销" width="820px" :close-on-click-modal="!busy"
      :close-on-press-escape="!busy" :show-close="!busy">
      <section v-if="receiptEntry" class="receipt-dialog" v-loading="busy">
        <div class="receipt-heading"><strong>{{ receiptEntry.orderId }}</strong>
          <span>应收 {{ money(receiptEntry.amount, receiptEntry.currency) }}</span>
          <span>已收 {{ money(receiptEntry.paid, receiptEntry.currency) }}</span>
          <strong>未收 {{ money(receiptEntry.outstanding, receiptEntry.currency) }}</strong>
        </div>
        <form v-if="!receiptEntry.voidAt && Number(receiptEntry.outstanding) > 0" class="receipt-form" @submit.prevent="recordReceipt">
          <label>实收金额（{{ receiptEntry.currency }}）
            <input v-model.trim="receiptDraft.amount" inputmode="decimal" maxlength="21" />
          </label>
          <label>款项到账日期
            <el-date-picker v-model="receiptDraft.receivedOn" type="date" value-format="yyyy-MM-dd" size="small" />
          </label>
          <label>收款凭据编号
            <input v-model.trim="receiptDraft.reference" maxlength="120" />
          </label>
          <el-button type="primary" native-type="submit" size="small" :disabled="!validReceipt">登记已到账款项</el-button>
        </form>
        <el-table :data="receipts" size="small" empty-text="暂无收款记录">
          <el-table-column prop="reference" label="收款凭据" min-width="140" />
          <el-table-column label="金额" width="105" v-slot="{ row }">{{ money(row.amount, receiptEntry.currency) }}</el-table-column>
          <el-table-column prop="receivedOn" label="到账日期" width="110" />
          <el-table-column label="登记记录" min-width="150" v-slot="{ row }">
            {{ row.recordedAt }}<small>{{ row.recordedBy }}</small>
          </el-table-column>
          <el-table-column label="状态" min-width="115" v-slot="{ row }">
            {{ row.reversedAt ? '已冲销' : '已登记' }}
            <small v-if="row.reversedAt">{{ row.reversalReason }} · {{ row.reversedBy }} · {{ row.reversedAt }}</small>
          </el-table-column>
          <el-table-column width="72" v-slot="{ row }">
            <el-button v-if="!row.reversedAt" type="text" @click="reverseReceipt(row)">冲销</el-button>
          </el-table-column>
        </el-table>
        <div v-if="receiptPage > 1 || receipts.length === 50" class="pagination">
          <el-button size="small" :disabled="receiptPage === 1" @click="run(() => loadReceipts(receiptPage - 1))">上一页</el-button>
          <span>第 {{ receiptPage }} 页</span>
          <el-button size="small" :disabled="receipts.length < 50" @click="run(() => loadReceipts(receiptPage + 1))">下一页</el-button>
        </div>
      </section>
    </el-dialog>
    <el-dialog :visible.sync="batchVisible" title="批量收款核销" width="850px" :close-on-click-modal="!busy"
      :close-on-press-escape="!busy" :show-close="!busy">
      <form class="receipt-dialog" v-loading="busy" @submit.prevent="recordReceiptBatch">
        <div class="receipt-form">
          <label>实收金额（{{ batchDraft.currency }}）<input v-model.trim="batchDraft.amount" inputmode="decimal" maxlength="21" /></label>
          <label>款项到账日期
            <el-date-picker v-model="batchDraft.receivedOn" type="date" value-format="yyyy-MM-dd" size="small" />
          </label>
          <label>收款凭据编号<input v-model.trim="batchDraft.reference" maxlength="120" /></label>
        </div>
        <el-table :data="batchRows" size="small" max-height="340">
          <el-table-column prop="platform" label="平台" width="100" />
          <el-table-column prop="orderId" label="订单 / 货件" min-width="150" />
          <el-table-column prop="shopId" label="店铺" min-width="115" />
          <el-table-column label="未收" min-width="115" v-slot="{ row }">{{ money(row.outstanding, row.currency) }}</el-table-column>
          <el-table-column label="本次分摊" width="165" v-slot="{ row }">
            <input v-model.trim="row.allocation" :aria-label="'分摊 ' + row.orderId" class="allocation-input" maxlength="21" inputmode="decimal" />
          </el-table-column>
        </el-table>
        <div class="preview-actions">
          <strong>分摊合计 {{ money(batchAllocationTotal, batchDraft.currency) }}</strong>
          <span v-if="batchDraft.amount && !batchAmountsMatch">分摊合计须与实收金额一致</span>
          <el-button type="primary" size="small" native-type="submit" :disabled="!validReceiptBatch">确认批量核销</el-button>
        </div>
      </form>
    </el-dialog>
  </main>
</template>

<script>
import { getSaasLicenses } from '@/api/saasAuthorization'
import { commissionRules, saveCommissionRule, previewCommission, bookCommission, commissionEntries, commissionTotals,
  voidCommission, commissionReceipts, recordCommissionReceipt, reverseCommissionReceipt, recordCommissionReceiptBatch } from '@/api/commission'

const platforms = [{ value: 'SHOPEE', label: 'Shopee' }, { value: 'TIKTOK', label: 'TikTok Shop' }, { value: 'OZON', label: 'Ozon' }]
const amountPattern = /^\d{1,16}(\.\d{1,4})?$/
const minorUnits = value => {
  const [whole, fraction = ''] = String(value).split('.')
  return BigInt(whole + fraction.padEnd(4, '0'))
}
export default {
  name: 'CommissionCenter',
  data() { return { tenant: '', tenants: [], balances: [], platform: 'SHOPEE', platforms, tab: 'preview', busy: false,
    rules: [], draft: { mode: 'OFF', rate: 0 }, dates: null, quotes: [], selected: [], entries: [], page: 1, previewPage: 1,
    receiptVisible: false, receiptEntry: null, receipts: [], receiptPage: 1,
    receiptDraft: { amount: '', reference: '', receivedOn: '' }, receiptSelection: [], batchRows: [], batchVisible: false,
    batchDraft: { amount: '', reference: '', receivedOn: '', currency: '' } } },
  computed: {
    rule() { return this.rules.find(rule => rule.platform === this.platform) || { mode: 'OFF', rate: 0 } },
    dirty() { return this.rule.mode !== this.draft.mode || (this.draft.mode !== 'OFF' && this.rule.rate !== this.draft.rate) },
    validReceipt() {
      const { amount, reference, receivedOn } = this.receiptDraft
      return amountPattern.test(amount) && Number(amount) > 0 && !!reference && !!receivedOn
    },
    batchAllocationTotal() {
      if (this.batchRows.some(row => !amountPattern.test(row.allocation))) return '—'
      const total = this.batchRows.reduce((sum, row) => sum + minorUnits(row.allocation), BigInt(0))
      const decimal = total.toString().padStart(5, '0')
      const fraction = decimal.slice(-4).replace(/0+$/, '')
      return decimal.slice(0, -4) + (fraction ? '.' + fraction : '')
    },
    batchAmountsMatch() {
      return amountPattern.test(this.batchDraft.amount) && this.batchAllocationTotal !== '—' &&
        minorUnits(this.batchDraft.amount) === minorUnits(this.batchAllocationTotal)
    },
    validReceiptBatch() {
      return this.batchRows.length > 0 && this.batchAmountsMatch && !!this.batchDraft.reference &&
        !!this.batchDraft.receivedOn && this.batchRows.every(row => Number(row.allocation) > 0 &&
          minorUnits(row.allocation) <= minorUnits(row.outstanding))
    }
  },
  created() {
    this.run(async () => {
      this.tenants = (await getSaasLicenses()).data || []
    })
  },
  methods: {
    async run(task) {
      if (this.busy) return
      this.busy = true
      try { await task() } catch (_) { /* API interceptor reports errors. */ } finally { this.busy = false }
    },
    changeTenant() {
      this.balances = []; this.entries = []; this.rules = []; this.page = 1; this.changePlatform()
      return this.run(async () => {
        const [rules, totals] = await Promise.all([commissionRules(this.tenant), commissionTotals(this.tenant)])
        this.rules = rules.data || []
        this.balances = totals.data || []
        this.changePlatform()
        if (this.tab === 'ledger') this.entries = (await commissionEntries(this.tenant, 1)).data || []
      })
    },
    changePlatform() { this.draft = { mode: this.rule.mode, rate: this.rule.rate }; this.clearQuotes() },
    clearQuotes() { this.quotes = []; this.selected = []; this.previewPage = 1 },
    saveRule() {
      if (this.draft.mode !== 'OFF' && !(this.draft.rate > 0)) return this.$message.warning('请输入大于 0 的费率或金额')
      return this.run(async () => {
        await saveCommissionRule(this.tenant, this.platform, this.draft)
        this.rules = (await commissionRules(this.tenant)).data || []
        this.changePlatform()
        this.$message.success('计费规则已保存')
      })
    },
    async preview(page = 1) {
      if (!this.dates || this.dirty) return
      this.clearQuotes()
      const [start, end] = this.dates
      const dayStart = (date, next = 0) =>
        Date.UTC(date.getFullYear(), date.getMonth(), date.getDate() + next, -8) / 1000
      return this.run(async () => {
        this.quotes = (await previewCommission(this.tenant, { platform: this.platform,
          from: dayStart(start), to: dayStart(end, 1) - 1, page })).data || []
        this.previewPage = page
        if (!this.quotes.length) this.$message.info('所选范围没有新的可预览订单')
      })
    },
    async book() {
      const tenant = this.tenant
      const selections = this.selected.map(({ platform, shopId, orderId, currency, mode, rate, amount }) =>
        ({ platform, shopId, orderId, currency, mode, rate, amount }))
      if (!selections.length) return
      try { await this.$confirm(`确认将 ${selections.length} 条记录计入当前租户应收账单？`, '确认记账', { type: 'warning' }) } catch (_) { return }
      let success = false
      await this.run(async () => {
        const result = (await bookCommission(tenant, selections)).data
        this.$message.success(`已记账 ${result.booked} 条，已存在 ${result.skipped} 条`)
        this.balances = (await commissionTotals(tenant)).data || []
        success = true
      })
      if (success) await this.preview()
    },
    switchTab() { if (this.tab === 'ledger') this.loadLedger(1) },
    loadLedger(page) { return this.run(async () => {
      this.entries = (await commissionEntries(this.tenant, page)).data || []
      this.page = page
    }) },
    openReceipts(row) {
      this.receiptEntry = row
      this.receipts = []
      this.receiptDraft = { amount: '', receivedOn: '', reference: '' }
      this.receiptVisible = true
      return this.run(() => this.loadReceipts(1))
    },
    openReceiptBatch() {
      const currency = this.receiptSelection[0].currency
      if (this.receiptSelection.some(row => row.currency !== currency)) {
        return this.$message.warning('一笔收款只能核销同一币种的账目')
      }
      this.batchRows = this.receiptSelection.map(row => ({ ...row, allocation: String(row.outstanding) }))
      this.batchDraft = { amount: this.batchAllocationTotal, receivedOn: '', reference: '', currency }
      this.batchVisible = true
    },
    async recordReceiptBatch() {
      if (!this.validReceiptBatch) return
      const data = { ...this.batchDraft, allocations: this.batchRows.map(({ platform, shopId, orderId, allocation }) =>
        ({ platform, shopId, orderId, amount: allocation })) }
      try {
        await this.$confirm(`确认将 ${this.money(data.amount, data.currency)} 分摊到 ${data.allocations.length} 条账目？`,
          '批量核销', { type: 'warning' })
      } catch (_) { return }
      return this.run(async () => {
        await recordCommissionReceiptBatch(this.tenant, data)
        this.batchVisible = false
        this.$message.success('批量收款已登记')
        const [entries, totals] = await Promise.all([commissionEntries(this.tenant, this.page), commissionTotals(this.tenant)])
        this.entries = entries.data || []
        this.balances = totals.data || []
      })
    },
    async loadReceipts(page) {
      this.receipts = (await commissionReceipts(this.tenant, this.receiptEntry, page)).data || []
      this.receiptPage = page
    },
    async refreshReceiptLedger() {
      const [entries, totals] = await Promise.all([commissionEntries(this.tenant, this.page), commissionTotals(this.tenant)])
      this.entries = entries.data || []
      this.balances = totals.data || []
      const previous = this.receiptEntry
      this.receiptEntry = this.entries.find(row => row.platform === previous.platform && row.shopId === previous.shopId &&
        row.orderId === previous.orderId) || previous
      await this.loadReceipts(1)
    },
    async recordReceipt() {
      if (!this.validReceipt) return
      const data = { ...this.receiptDraft, currency: this.receiptEntry.currency }
      try {
        await this.$confirm(`确认已到账 ${this.money(data.amount, data.currency)}？凭据 ${data.reference}。`,
          '登记收款', { type: 'warning' })
      } catch (_) { return }
      return this.run(async () => {
        await recordCommissionReceipt(this.tenant, this.receiptEntry, data)
        this.receiptDraft = { amount: '', receivedOn: '', reference: '' }
        this.$message.success('收款已登记')
        await this.refreshReceiptLedger()
      })
    },
    async reverseReceipt(row) {
      let reason
      try {
        reason = (await this.$prompt('填写冲销原因。账单未收金额会重新计算。', '冲销收款', {
          inputValidator: value => !!(value && value.trim() && value.trim().length <= 500) || '请填写 1 至 500 字'
        })).value
      } catch (_) { return }
      return this.run(async () => {
        await reverseCommissionReceipt(this.tenant, this.receiptEntry, row.id, reason)
        this.$message.success('收款已冲销')
        await this.refreshReceiptLedger()
      })
    },
    settlementStatus(row) {
      if (row.voidAt) return '已作废'
      if (Number(row.outstanding) === 0) return '已结清'
      return Number(row.paid) > 0 ? '部分收款' : '待收款'
    },
    async voidRow(row) {
      const tenant = this.tenant
      let reason
      try {
        reason = (await this.$prompt('填写作废原因。原始金额和操作记录会保留。', '作废账目',
          { inputValidator: value => !!(value && value.trim() && value.trim().length <= 500) || '请填写 1 至 500 字' })).value
      } catch (_) { return }
      return this.run(async () => {
        await voidCommission(tenant, row, reason)
        const [entries, totals] = await Promise.all([commissionEntries(tenant, this.page), commissionTotals(tenant)])
        this.entries = entries.data || []
        this.balances = totals.data || []
        this.$message.success('账目已作废')
      })
    },
    money(amount, currency) { return amount == null ? '—' : `${currency || ''} ${amount}`.trim() },
    platformName(value) { const item = this.platforms.find(platform => platform.value === value); return item ? item.label : value }
  }
}
</script>

<style scoped>
.commission { min-height: calc(100vh - 138px); padding: 16px 28px 26px; color: var(--erp-ink); }
.heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 15px; margin-bottom: 18px; }
h1 { margin: 0 0 6px; font-size: clamp(24px, 2.2vw, 33px); font-weight: 750; }
p { color: var(--erp-muted); margin: 0; }
.panel,.balance { padding: 16px; border: 1px solid var(--erp-line); background: var(--erp-surface); border-radius: var(--erp-radius); }
.totals { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 12px; }
.balance { min-width: 155px; display: grid; gap: 6px; color: #576d87; }
.balance strong { font-size: 23px; color: var(--erp-primary); }
.preview-actions,.pagination { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 15px 0 10px; }
.pagination { justify-content: flex-end; }
.rule-form .el-select { width: 154px; }
small { display: block; color: #657891; }
.receipt-dialog { min-height: 130px; }
.receipt-heading,.receipt-form { display: flex; gap: 12px; flex-wrap: wrap; align-items: end; margin-bottom: 14px; }
.receipt-heading { padding: 12px; background: var(--erp-soft); border-radius: 8px; }
.receipt-heading strong:last-child { color: var(--erp-primary); }
@media (max-width: 760px) { .commission { padding-inline: 14px; } .heading { flex-wrap: wrap; } }
.receipt-form label { display: grid; gap: 5px; font-size: 12px; }
.receipt-form input:not(.el-input__inner),.allocation-input { height: 32px; width: 155px; box-sizing: border-box; border: 1px solid #dcdfe6; border-radius: 4px; padding: 0 8px; color: #26354a; }
.allocation-input { width: 130px; }
.receipt-form .el-date-editor { width: 150px; }
</style>
