<template>
  <account-entry-layout heading="onboarding-title" :expanded="warehouse && !receipt">
    <router-link class="entry-back" :to="{ name: warehouse || checking ? 'officialHome' : 'login' }">
      <i class="el-icon-back" aria-hidden="true" /> {{ warehouse || checking ? '返回官网' : '返回登录' }}
    </router-link>
    <header class="onboarding-heading">
      <h1 id="onboarding-title">{{ title }}</h1>
      <p v-if="!receipt">{{ description }}</p>
    </header>
    <form v-if="checking" class="entry-form" @submit.prevent="lookup">
      <label for="application-ticket">申请查询码</label>
      <input id="application-ticket" v-model.trim="ticket" autocomplete="off" maxlength="36" required :disabled="busy" />
      <el-button type="primary" native-type="submit" class="entry-submit" :loading="busy">查询进度</el-button>
      <section v-if="result" class="entry-result" aria-live="polite">
        <strong>{{ states[result.state] }}</strong>
        <p v-if="result.state === 'APPROVED'">仓库和负责人账号已开通，可以用申请时设置的账号和密码登录。</p>
        <p v-else-if="result.state === 'PENDING'">平台正在审核，稍后可以用同一个查询码查看结果。</p>
        <p v-if="result.note">{{ result.note }}</p>
        <router-link v-if="result.state === 'APPROVED'" :to="{ name: 'login' }">去登录</router-link>
        <router-link v-if="result.state === 'REJECTED'" :to="{ name: 'applyWarehouse' }">重新申请</router-link>
      </section>
    </form>
    <section v-else-if="receipt" class="entry-result" aria-live="polite">
      <strong>{{ warehouse ? (receipt.state === 'PENDING' ? '待平台审核' : states[receipt.state]) : '卖家账号已开通' }}</strong>
      <template v-if="warehouse">
        <p>请保存查询码。审核通过后，可以用申请时设置的账号和密码登录。</p>
        <label for="issued-ticket">申请查询码</label>
        <div class="ticket-row">
          <input id="issued-ticket" ref="issuedTicket" :value="receipt.ticket" readonly @focus="$event.target.select()" />
          <el-button @click="copyTicket">{{ copied ? '已复制' : '复制' }}</el-button>
        </div>
        <router-link :to="{ name: 'warehouseApplicationStatus' }">查看申请进度</router-link>
      </template>
      <template v-else>
        <p>用账号 <strong>{{ receipt.adminCode }}</strong> 登录后，选择平台连接你的第一家店铺。</p>
        <router-link :to="{ name: 'login', query: { account: receipt.adminCode, next: 'shops' } }">登录并连接店铺</router-link>
      </template>
    </section>
    <p v-else-if="availability === null" class="entry-result" role="status">正在检查入驻状态…</p>
    <div v-else-if="availability === 'unavailable'" class="entry-result">
      <p role="alert">暂时无法读取入驻状态。</p>
      <el-button @click="checkAvailability">重试</el-button>
    </div>
    <p v-else-if="availability === false" class="entry-result">当前暂未开放入驻，请稍后再试。</p>
    <form v-else class="entry-form" @submit.prevent="submit">
      <div class="entry-field">
        <label for="entry-organization">{{ warehouse ? '仓库名称' : '卖家名称' }}</label>
        <input id="entry-organization" v-model.trim="draft.organization" autocomplete="organization" maxlength="200" required :disabled="busy" />
      </div>
      <div v-if="warehouse" class="entry-fields">
        <div class="entry-field">
          <label for="entry-region">所在城市</label>
          <input id="entry-region" v-model.trim="draft.region" maxlength="100" placeholder="例如深圳 · 龙岗" required :disabled="busy" />
        </div>
        <div class="entry-field">
          <label for="entry-contact">联系电话或邮箱</label>
          <input id="entry-contact" v-model.trim="draft.contact" maxlength="120" required :disabled="busy" />
        </div>
      </div>
      <div v-if="warehouse" class="entry-field">
        <label for="entry-summary">仓库服务说明</label>
        <textarea id="entry-summary" v-model.trim="draft.summary" rows="2" maxlength="500" placeholder="支持的平台、仓配服务等" required :disabled="busy" />
      </div>
      <div class="entry-field">
        <label for="entry-owner">{{ warehouse ? '负责人姓名' : '管理员姓名' }}</label>
        <input id="entry-owner" v-model.trim="draft.adminName" autocomplete="name" maxlength="64" required :disabled="busy" />
      </div>
      <div class="entry-fields">
        <div class="entry-field">
          <label for="entry-account">登录账号</label>
          <input id="entry-account" v-model.trim="draft.adminCode" autocomplete="username" autocapitalize="none" maxlength="32" required :disabled="busy" />
          <small>3–32 位字母、数字、下划线或连字符</small>
        </div>
        <div class="entry-field">
          <label for="entry-password">设置密码</label>
          <input id="entry-password" v-model="draft.password" type="password" autocomplete="new-password" maxlength="72" minlength="8" required :disabled="busy" />
          <small>至少 8 个字符</small>
        </div>
      </div>
      <el-button type="primary" native-type="submit" class="entry-submit" :loading="busy">{{ warehouse ? '提交入驻申请' : '创建卖家账号' }}</el-button>
    </form>
    <p v-if="error" class="entry-error" role="alert">{{ error }}</p>
    <router-link v-if="warehouse && !receipt" class="entry-status-link" :to="{ name: 'warehouseApplicationStatus' }">已有查询码？查看进度</router-link>
  </account-entry-layout>
</template>

<script>
import AccountEntryLayout from '@/components/accountEntryLayout.vue'
import { warehouseOperationId } from '@/api/warehouse'
import { registerSeller, applyWarehouse, getWarehouseApplicationStatus, getOnboardingAvailability } from '@/api/onboarding'

const states = { PENDING: '待审核', APPROVED: '已通过', REJECTED: '未通过' }
const blank = () => ({ organization: '', adminName: '', adminCode: '', password: '', region: '', contact: '', summary: '' })

export default {
  components: { AccountEntryLayout },
  props: { mode: { type: String, required: true } },
  data: () => ({ states, draft: blank(), ticket: '', submissionTicket: '', receipt: null, result: null, busy: false, copied: false, error: '', request: 0, availability: null }),
  computed: {
    warehouse() { return this.mode === 'warehouse' },
    checking() { return this.mode === 'status' },
    title() { return this.checking ? '入驻申请进度' : this.warehouse ? '申请仓库入驻' : '注册卖家账号' },
    description() {
      if (this.checking) return '输入提交申请时获得的查询码。'
      return this.warehouse ? '提交仓库资料。平台审核通过后即可登入仓库端。' : '创建你的卖家租户和首位管理员账号。'
    }
  },
  watch: {
    'draft.adminCode'() { this.submissionTicket = '' },
    mode() {
      this.ticket = this.checking && this.receipt ? this.receipt.ticket || '' : ''
      this.request++
      this.submissionTicket = ''
      this.draft = blank()
      this.receipt = this.result = null
      this.busy = this.copied = false
      this.error = ''
      if (!this.checking) this.checkAvailability()
    }
  },
  created() { if (!this.checking) this.checkAvailability() },
  beforeDestroy() { this.request++ },
  methods: {
    async checkAvailability() {
      this.availability = null
      try { this.availability = (await getOnboardingAvailability()).data.enabled }
      catch (_) { this.availability = 'unavailable' }
    },
    async submit() {
      if (this.busy) return
      const { organization, adminName, adminCode, password, region, contact, summary } = this.draft
      if (!/^[a-z0-9][a-z0-9_-]{2,31}$/i.test(adminCode)) {
        this.error = '登录账号需以字母或数字开头，并满足长度要求。'
        return
      }
      const data = { organization, adminName, adminCode, password }
      if (this.warehouse && !this.submissionTicket) this.submissionTicket = warehouseOperationId()
      await this.send(() => this.warehouse
        ? applyWarehouse({ ...data, region, contact, summary, ticket: this.submissionTicket }) : registerSeller(data),
        receipt => { this.receipt = receipt; this.draft.password = '' })
    },
    lookup() {
      this.result = null
      return this.send(() => getWarehouseApplicationStatus(this.ticket), result => { this.result = result })
    },
    async send(action, receive) {
      if (this.busy) return
      const request = ++this.request
      this.busy = true
      this.error = ''
      try {
        const { data } = await action()
        if (request === this.request) receive(data)
      } catch (error) { if (request === this.request) this.error = error.message }
      finally { if (request === this.request) this.busy = false }
    },
    async copyTicket() {
      this.$refs.issuedTicket.select()
      if (!navigator.clipboard) return
      try {
        await navigator.clipboard.writeText(this.receipt.ticket)
        this.copied = true
      } catch (_) { /* The selected code remains available for manual copying. */ }
    }
  }
}
</script>

<style scoped>
.entry-back, .entry-status-link, .entry-result a { display: inline-flex; align-items: center; gap: 6px; min-height: 42px; color: var(--erp-primary-hover); text-decoration: none; font-size: 13px; font-weight: 650; }
.entry-back:hover, .entry-status-link:hover, .entry-result a:hover { text-decoration: underline; text-underline-offset: 3px; }
.onboarding-heading { margin: 8px 0 21px; }
.onboarding-heading h1 { margin: 0; font-size: clamp(28px, 3.1vw, 41px); line-height: 1.17; letter-spacing: -.045em; }
.onboarding-heading p, .entry-result p { margin: 10px 0 0; color: var(--auth-muted); font-size: 14px; line-height: 1.55; overflow-wrap: anywhere; }
.entry-form, .entry-field { display: grid; gap: 7px; }
.entry-form { gap: 13px; }
.entry-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; gap: 12px; }
.entry-form label, .entry-result label { font-size: 13px; font-weight: 650; color: var(--auth-ink); }
.entry-form small { min-height: 18px; color: var(--auth-muted); font-size: 12px; }
.entry-form input, .entry-form textarea, .ticket-row input {
  box-sizing: border-box; width: 100%; min-width: 0; min-height: 43px;
  padding: 8px 10px; border: 1px solid var(--auth-line); border-radius: 8px; background: white; color: var(--auth-ink); font: inherit;
}
.entry-form textarea { resize: vertical; }
.entry-form :is(input,textarea):focus-visible, .ticket-row input:focus-visible { outline: 2px solid var(--erp-primary); outline-offset: 1px; }
.entry-submit.el-button { min-height: 44px; margin-top: 3px; border: 1px solid #182942; border-radius: 8px; background: #182942; font-weight: 650; }
.entry-submit.el-button:hover { background: #294366; border-color: #294366; }
.entry-result { padding: 16px; border: 1px solid var(--auth-line); border-radius: 10px; background: #f6f8fc; }
.entry-result label { display: block; margin-top: 12px; }
.entry-error { margin: 13px 0; color: #9d2440; font-size: 13px; }
.ticket-row { display: flex; align-items: center; gap: 8px; margin: 7px 0 3px; }
.ticket-row input { font: 12px ui-monospace, monospace; }
.ticket-row .el-button { min-height: 43px; }
.entry-status-link { margin-top: 5px; }
@media (max-width: 460px) {
  .entry-fields { grid-template-columns: minmax(0, 1fr); }
}
</style>
