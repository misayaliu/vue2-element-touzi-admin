<template>
  <section aria-labelledby="wb-points-rule">
    <div class="wb-toolbar">
      <div>
        <h2 id="wb-points-rule">积分扣减规则</h2>
        <p>适用于本仓库的全部实体仓和合作卖家。</p>
      </div>
    </div>
    <div v-loading="loading" class="wb-panel wb-rule-panel">
      <el-alert v-if="failed" type="error" title="扣减规则加载失败" :closable="false" show-icon>
        <el-button size="mini" @click="load">重试</el-button>
      </el-alert>
      <form v-else-if="saved" class="wb-rule-form" @submit.prevent="save">
        <label class="wb-rule-switch" for="wb-points-enabled">
          <input id="wb-points-enabled" v-model="enabled" type="checkbox" :disabled="saving" />
          <strong>出库时扣减积分</strong>
        </label>
        <p class="wb-note">每笔订单出库成功后扣减一次。余额不足时，待积分到账后再出库。</p>
        <label v-if="enabled" class="wb-field" for="wb-points-fee">
          每单扣减（积分）
          <input id="wb-points-fee" v-model.trim="fee" inputmode="decimal" maxlength="11" required
            :aria-invalid="invalid ? 'true' : null" aria-describedby="wb-points-hint" :disabled="saving" @blur="touched = true" />
          <span id="wb-points-hint" :class="invalid ? 'wb-rule-error' : 'wb-note'">
            {{ invalid ? '请输入大于 0 的积分，最多两位小数。' : '支持两位小数。保存后对后续出库生效。' }}
          </span>
        </label>
        <el-button type="primary" size="small" native-type="submit" :loading="saving" :disabled="!changed || !valid">保存设置</el-button>
      </form>
    </div>
  </section>
</template>

<script>
import { getWarehousePointsRule, saveWarehousePointsRule } from '@/api/warehouseNetwork'

export default {
  data() {
    return { saved: null, enabled: false, fee: '', loading: false, saving: false, failed: false, touched: false }
  },
  computed: {
    valid() { return !this.enabled || (/^\d{1,8}(\.\d{1,2})?$/.test(this.fee) && Number(this.fee) > 0) },
    invalid() { return this.touched && !this.valid },
    changed() {
      return this.enabled !== this.saved.enabled || (this.enabled && Number(this.fee) !== Number(this.saved.pointsPerOrder))
    }
  },
  created() { this.load() },
  methods: {
    fill(rule) {
      this.saved = rule
      this.enabled = rule.enabled
      this.fee = Number(rule.pointsPerOrder) > 0 ? String(rule.pointsPerOrder) : ''
      this.touched = false
    },
    async load() {
      this.failed = false
      this.loading = true
      try { this.fill((await getWarehousePointsRule()).data) }
      catch (error) { this.failed = true }
      finally { this.loading = false }
    },
    async save() {
      if (this.saving || !this.changed || !this.valid) return
      this.saving = true
      try {
        const response = await saveWarehousePointsRule({
          enabled: this.enabled, pointsPerOrder: this.enabled ? this.fee : this.saved.pointsPerOrder
        })
        this.fill(response.data)
        this.$message.success('积分扣减规则已保存')
      } catch (error) {
        // The request interceptor displays the server validation message.
      } finally { this.saving = false }
    }
  }
}
</script>

<style scoped>
.wb-rule-panel { max-width: 640px; padding: 24px; min-height: 104px; }
.wb-rule-form { display: grid; gap: 14px; justify-items: start; }
.wb-rule-form p { margin: 0; }
.wb-rule-switch { display: inline-flex; align-items: center; gap: 10px; cursor: pointer; }
.wb-rule-switch input { width: 18px; height: 18px; margin: 0; accent-color: var(--el-color-primary, #405779); }
.wb-rule-form .wb-field { width: min(100%, 280px); }
.wb-rule-error { color: #b42318; font-size: 13px; }
</style>
