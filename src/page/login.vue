<template>
  <account-entry-layout heading="sign-in-title">
    <h1 id="sign-in-title">登录工作台</h1>
    <p class="sign-in-help">使用你的组织账号登录。</p>

    <el-form ref="loginForm" :model="loginForm" :rules="rules" class="sign-in-form" label-position="top"
      @submit.native.prevent="submitForm">
      <el-form-item label="账号" prop="username" for="sign-in-user">
        <el-input id="sign-in-user" v-model.trim="loginForm.username" type="text" autocomplete="username"
          autocapitalize="none" spellcheck="false" maxlength="128" :disabled="submitting" />
      </el-form-item>
      <el-form-item label="密码" prop="password" for="sign-in-password">
        <el-input id="sign-in-password" v-model="loginForm.password" type="password" autocomplete="current-password"
          show-password :disabled="submitting" />
      </el-form-item>
      <p v-if="error" class="sign-in-error" role="alert">{{ error }}</p>
      <el-button type="primary" native-type="submit" class="sign-in-button" :loading="submitting">
        {{ submitting ? '正在登录' : '登录' }}
        <i v-if="!submitting" class="el-icon-right" aria-hidden="true" />
      </el-button>
    </el-form>
    <nav class="account-start-links" aria-label="账号与官网">
      <router-link v-if="onboardingEnabled" :to="{ name: 'registerSeller' }">电商卖家注册</router-link>
      <router-link :to="{ name: 'officialHome' }">返回官网</router-link>
    </nav>
  </account-entry-layout>
</template>

<script>
import AccountEntryLayout from '@/components/accountEntryLayout.vue'
import { login } from '@/api/user'
import { getOnboardingAvailability } from '@/api/onboarding'
import { warehouseLabelId, warehouseLabelRoute } from '@/utils/warehouseLabel'
import { setToken } from '@/utils/auth'

export default {
  components: { AccountEntryLayout },
  data() {
    return {
      submitting: false, error: '', onboardingEnabled: false,
      loginForm: { username: typeof this.$route.query.account === 'string' ? this.$route.query.account : '', password: '' },
      rules: {
        username: [{ required: true, message: '请输入账号', trigger: 'blur' }],
        password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
      }
    }
  },
  created() {
    getOnboardingAvailability().then(({ data }) => { this.onboardingEnabled = data.enabled }).catch(() => {})
  },
  methods: {
    submitForm() {
      if (this.submitting) return
      this.error = ''
      this.$refs.loginForm.validate(async valid => {
        if (!valid || this.submitting) return
        this.submitting = true
        try {
          const credentials = new FormData()
          credentials.append('username', this.loginForm.username)
          credentials.append('password', this.loginForm.password)
          const { data } = await login(credentials)
          const user = data.userList
          setToken('Token', user.token)
          setToken('Name', user.name)
          this.$store.commit('SET_TOKEN', user.token)
          this.$store.commit('SET_ROLES', [])
          const label = warehouseLabelId(this.$route.query.warehouseLabel)
          const destination = this.$route.query.next === 'shops' ? '/infoManage/SETTINGS/shopAuthorization' : '/infoManage'
          await this.$router.replace(label ? warehouseLabelRoute(label, this.$route.query) : { path: destination })
          this.$store.dispatch('initLeftMenu')
        } catch (error) {
          this.error = error.message || '登录失败，请重试。'
        } finally { this.submitting = false }
      })
    }
  }
}
</script>

<style scoped>
#sign-in-title { margin: 0; font-size: clamp(30px, 3.15vw, 45px); font-weight: 730; letter-spacing: -.045em; line-height: 1.16; }
.sign-in-help { margin: 12px 0 30px; color: var(--auth-muted); font-size: 14px; }
.sign-in-form ::v-deep .el-form-item { margin-bottom: 22px; }
.sign-in-form ::v-deep .el-form-item__label { padding-bottom: 7px; color: var(--auth-ink); font-size: 13px; font-weight: 650; line-height: 1.4; }
.sign-in-form ::v-deep .el-input__inner { height: 46px; border-color: var(--auth-line); border-radius: 8px; color: var(--auth-ink); }
.sign-in-form ::v-deep .el-input__inner:focus { border-color: var(--erp-primary-hover); outline: 2px solid var(--erp-accent-line); outline-offset: 1px; }
.sign-in-error { margin: 0 0 13px; color: #9d2440; font-size: 13px; }
.sign-in-button.el-button { display: block; width: 100%; min-height: 46px; border: 1px solid #182942; border-radius: 8px; background: #182942; font-weight: 650; }
.sign-in-button.el-button:is(:hover,:focus) { border-color: #294366; background: #294366; }
.sign-in-button:focus-visible { outline: 2px solid #47678f; outline-offset: 3px; }
.sign-in-button i { margin-inline-start: 6px; }
@media (prefers-reduced-motion: no-preference) {
  .sign-in-button { transition: background-color 160ms var(--erp-ease), transform 160ms var(--erp-ease); }
  .sign-in-button:active { transform: translateY(1px); }
  .sign-in-button i { transition: transform 160ms var(--erp-ease); }
  .sign-in-button:hover i { transform: translateX(3px); }
}
.account-start-links { display: flex; flex-wrap: wrap; gap: 7px 16px; margin-top: 16px; }
.account-start-links a { display: inline-flex; align-items: center; min-height: 44px; color: var(--erp-primary-hover); text-decoration: none; font-size: 13px; font-weight: 650; }
.account-start-links a:hover { text-decoration: underline; text-underline-offset: 3px; }
</style>
