<template>
  <section class="wecom-settings" v-loading="busy">
    <header>
      <h2>企业微信通知</h2>
      <el-tag v-if="state" size="small" :type="state.configured ? 'success' : 'info'">
        {{ state.configured ? '已保存机器人' : state.usingLegacy ? '沿用内部配置' : '未配置' }}
      </el-tag>
    </header>
    <el-alert v-if="failed" title="企业微信设置加载失败" type="error" :closable="false" />
    <el-button v-if="failed" size="small" @click="load">重新加载</el-button>
    <template v-else-if="state">
      <p v-if="!state.canManage">请联系配置管理员修改通知设置。</p>
      <el-form label-position="top" :disabled="!state.canManage || busy">
        <el-form-item v-if="state.canManage" label="群机器人 Webhook">
          <el-input v-model.trim="draft.webhook" type="password" maxlength="220" autocomplete="off"
            :placeholder="state.configured ? '留空保留当前地址' : '粘贴企业微信群机器人地址' " />
        </el-form-item>
        <div class="channels">
          <el-checkbox v-if="state.refundAvailable" v-model="draft.refundEnabled">Shopee / TikTok 退款与售后提醒</el-checkbox>
          <el-checkbox v-if="state.riskAvailable" v-model="draft.riskEnabled">问题订单提醒</el-checkbox>
        </div>
      </el-form>
      <footer v-if="state.canManage">
        <el-button v-if="state.configured" size="small" :disabled="busy" @click="test">发送测试消息</el-button>
        <el-button v-if="state.configured || state.usingLegacy" size="small" :disabled="busy" @click="clear">停用并清除配置</el-button>
        <el-button type="primary" size="small" :disabled="busy || !dirty" @click="save">保存通知设置</el-button>
      </footer>
    </template>
  </section>
</template>

<script>
import { getWecomSettings, saveWecomSettings, testWecomSettings } from '@/api/settings'

export default {
  data() {
    return { busy: false, failed: false, state: null, draft: { webhook: '', refundEnabled: false, riskEnabled: false } }
  },
  computed: {
    dirty() {
      return this.state && (this.draft.webhook || this.draft.refundEnabled !== this.state.refundEnabled ||
        this.draft.riskEnabled !== this.state.riskEnabled)
    }
  },
  created() { this.load() },
  methods: {
    apply(state) {
      this.state = state
      this.draft = { webhook: '', refundEnabled: state.refundEnabled, riskEnabled: state.riskEnabled }
    },
    async run(action) {
      if (this.busy) return
      this.busy = true
      try { await action() } catch (_) { /* API interceptor displays the error. */ }
      finally { this.busy = false }
    },
    load() {
      return this.run(async () => {
        this.failed = false
        try { this.apply((await getWecomSettings()).data) } catch (_) { this.failed = true }
      })
    },
    save() {
      return this.run(async () => {
        this.apply((await saveWecomSettings(this.draft)).data)
        this.$message.success('通知设置已保存')
      })
    },
    async clear() {
      try { await this.$confirm('清除地址并停用当前租户的企业微信通知？', '停用通知', { type: 'warning' }) } catch (_) { return }
      return this.run(async () => {
        this.apply((await saveWecomSettings({ clearWebhook: true })).data)
        this.$message.success('已停用企业微信通知')
      })
    },
    async test() {
      try { await this.$confirm('向当前已保存的企业微信群发送一条测试消息？', '测试企业微信', { type: 'info' }) } catch (_) { return }
      return this.run(async () => {
        await testWecomSettings()
        this.$message.success('企业微信已接收测试消息')
      })
    }
  }
}
</script>

<style scoped>
.wecom-settings { max-width: 980px; margin-top: 18px; padding: 20px; background: var(--erp-surface); border: 1px solid var(--erp-line); border-radius: var(--erp-radius); }
header,.channels,footer { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
h2 { font-size: 19px; margin: 0; color: var(--erp-ink); }
header { margin-bottom: 14px; justify-content: space-between; }
p { color: #64738a; }
footer { border-top: 1px solid #e4eaf3; margin-top: 18px; padding-top: 16px; justify-content: flex-end; }
</style>
