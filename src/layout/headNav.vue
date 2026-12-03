<template>
    <header class="head-nav rflex" id="header_container">
        <div class="right-nav" ref="rightNav">
            <button ref="menuToggle" type="button" class="sidebar-toggle" :aria-expanded="mobile ? String(menuOpen) : String(sidebar.opened)"
                :aria-label="mobile ? '打开主菜单' : '切换侧栏'" aria-controls="workspace-navigation" @click="toggleSidebar">
                <i :class="mobile ? 'el-icon-menu' : sidebar.opened ? 'el-icon-s-fold' : 'el-icon-s-unfold'" aria-hidden="true"></i>
            </button>
            <top-menu class="desktop-tabs"></top-menu>
            <span class="mobile-page-title">{{ $route.meta.title || 'Bayline Partner' }}</span>
            <div class="userinfo-right rflex">
                <div class="notify-row">
                    <announcement-bell v-if="!roles.includes('platform-workspace')" />
                    <el-tooltip content="我的未完成待办" placement="bottom">
                        <button v-if="hasFeature('TODO')" class="todo-notice" type="button" @click="goTodoList">
                            <i class="el-icon-document-checked"></i>
                            <span>待办</span>
                            <b class="todo-count">{{ todoPendingDisplay }}</b>
                        </button>
                    </el-tooltip>

                </div>
                <div class="userinfo">
                    <el-menu 
                       class="el-menu-demo" 
                       mode="horizontal" 
                       >
                        <el-submenu index="1" popper-class="langItem" aria-label="切换语言">
                            <template slot="title">
                                <img :src="langLogo" class='langAvatar' alt="">
                            </template>
                            <el-menu-item index="1-1" @click="changeLocale('zh')">
                                <img :src="chinaImg" class='langAvatar' alt="">
                                <span class="intro">中文</span>
                            </el-menu-item>
                            <el-menu-item index="1-2" @click="changeLocale('en')">
                                <img :src="americaImg" class='langAvatar' alt="">
                                <span class="intro">English</span>
                            </el-menu-item>
                        </el-submenu>

                        <el-submenu index="2"  popper-class="infoItem" :aria-label="name ? name + '的账户菜单' : '账户菜单'">
                            <template slot="title">
                                <div class='welcome'>
                                    <span class="name avatarname">{{ name }}</span>
                                </div>
                                <img :src="displayAvatar" class='avatar' alt="员工头像">
                            </template>
                            <el-menu-item index="2-1" @click="avatarDialogVisible = true">编辑头像</el-menu-item>
                            <el-menu-item index="2-appearance" @click="appearanceDialogVisible = true">外观设置</el-menu-item>
                            <el-menu-item index="2-password" @click="passwordDialogVisible = true">修改密码</el-menu-item>
                            <el-menu-item index="2-2" :disabled="loggingOut" @click="logout">{{ $t('commons.quit') }}</el-menu-item>
                        </el-submenu>
                    </el-menu>
                </div>
            </div>
        </div>
        <workspace-appearance-dialog :visible.sync="appearanceDialogVisible" />
        <el-dialog
          title="编辑头像"
          :visible.sync="avatarDialogVisible"
          width="360px"
          append-to-body
          :close-on-click-modal="false"
        >
          <div class="avatar-editor">
            <img :src="displayAvatar" alt="头像预览">
            <el-upload
              action=""
              accept="image/jpeg,image/png,image/gif,image/webp"
              :show-file-list="false"
              :http-request="uploadAvatar"
              :before-upload="beforeAvatarUpload"
            >
              <el-button type="primary" :loading="avatarUploading">选择并上传</el-button>
            </el-upload>
            <span>支持 JPG、PNG、GIF、WEBP，最大 2MB</span>
          </div>
        </el-dialog>
        <el-dialog title="修改密码" :visible.sync="passwordDialogVisible" width="min(420px, 94vw)"
          append-to-body :show-close="!passwordSaving" :close-on-press-escape="!passwordSaving"
          :close-on-click-modal="false" @closed="clearPasswords">
          <el-form label-position="top" @submit.native.prevent="savePassword">
            <el-form-item label="原密码" required><el-input v-model="passwordForm.old" type="password" show-password autocomplete="current-password" /></el-form-item>
            <el-form-item label="新密码" required><el-input v-model="passwordForm.next" type="password" show-password maxlength="72" autocomplete="new-password" /></el-form-item>
            <el-form-item label="确认新密码" required><el-input v-model="passwordForm.confirm" type="password" maxlength="72" autocomplete="new-password" /></el-form-item>
            <el-button type="primary" native-type="submit" :disabled="!passwordReady" :loading="passwordSaving">保存并重新登录</el-button>
          </el-form>
        </el-dialog>
    </header>
</template>

<script>
    import { mapGetters } from "vuex";
    import * as mUtils from '@/utils/mUtils'
    import { setToken,getToken } from '@/utils/auth'
    import store from "@/store";
    import topMenu from "./topMenu";
    import AnnouncementBell from '@/components/announcementBell.vue'
    import WorkspaceAppearanceDialog from '@/components/workspaceAppearanceDialog.vue'
    import wechatImg from "@/assets/img/wechat.jpg";
    import qqImg from "@/assets/img/qq.png";
    import { brandLogo as logoImg } from "@/utils/brand";
    import chinaImg from "@/assets/img/china.svg";
    import americaImg from "@/assets/img/america.svg";
    import { github } from "@/utils/env";
    import { getMyTodoPendingCount } from '@/api/todo'
    import { updateMyAvatar, updateMyPassword } from '@/api/user'


    export default {
          name: 'head-nav',
          props: { mobile: Boolean, menuOpen: Boolean },
          data(){
            return{
                logo:logoImg,
                chinaImg:chinaImg,
                americaImg:americaImg,
                wechat:{
                    wechatImg:wechatImg,
                    isWechat:false
                },
                qq:{
                    qqImg:qqImg,
                    isQq:false,
                },
                github:github,
                menu:{
                    userBgcolor:'#f0f2f5'
                },
                todoCountTimer: null,
                avatarDialogVisible: false,
                appearanceDialogVisible: false,
                avatarUploading: false,
                passwordDialogVisible: false,
                passwordSaving: false,
                loggingOut: false,
                passwordForm: { old: '', next: '', confirm: '' }
            }
          },
          components:{
            topMenu,
            AnnouncementBell,
            WorkspaceAppearanceDialog
          },
          computed:{
            ...mapGetters(['name','avatar','sidebar','roles','hasFeature','workspaceTodoCount']),
             passwordReady() {
                const { old, next, confirm } = this.passwordForm
                return !!old.trim() && next.length >= 8 && !!next.trim() && old !== next && next === confirm
             },
             langLogo(){
                return this.$i18n.locale === 'en' ? this.americaImg : this.chinaImg
             },
             displayAvatar(){
                return this.avatar || this.logo
             },
             todoPendingDisplay(){
                return this.workspaceTodoCount > 99 ? '99+' : (this.workspaceTodoCount === null ? '–' : this.workspaceTodoCount)
            }
              
          },
          created(){
            
          },
          mounted(){
              this.loadTodoPendingCount()
              this.$root.$on('todo-count-refresh', this.loadTodoPendingCount)
              this.todoCountTimer = window.setInterval(this.loadTodoPendingCount, 30000)
          },
          beforeDestroy(){
              this.$root.$off('todo-count-refresh', this.loadTodoPendingCount)
              if (this.todoCountTimer) {
                  window.clearInterval(this.todoCountTimer)
                  this.todoCountTimer = null
              }
          },
          methods:{
              clearPasswords() { this.passwordForm = { old: '', next: '', confirm: '' } },
              async savePassword() {
                  if (!this.passwordReady || this.passwordSaving) return
                  this.passwordSaving = true
                  try {
                      await updateMyPassword(this.passwordForm.old, this.passwordForm.next)
                      this.clearPasswords()
                      this.passwordDialogVisible = false
                      this.logout()
                  } catch (_) { /* The request interceptor displays the error. */ }
                  finally { this.passwordSaving = false }
              },
              beforeAvatarUpload(file){
                  const supported = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type)
                  if (!supported) this.$message.error('头像仅支持 JPG、PNG、GIF、WEBP')
                  if (file.size > 2 * 1024 * 1024) this.$message.error('头像不能超过2MB')
                  return supported && file.size <= 2 * 1024 * 1024
              },
              async uploadAvatar(option){
                  this.avatarUploading = true
                  try {
                      const res = await updateMyAvatar(option.file)
                      this.$store.commit('SET_AVATAR', res.data || '')
                      this.avatarDialogVisible = false
                      this.$message.success('头像已更新')
                      if (option.onSuccess) option.onSuccess(res)
                  } catch (error) {
                      if (option.onError) option.onError(error)
                  } finally {
                      this.avatarUploading = false
                  }
              },
              async loadTodoPendingCount(){
                  if (!this.hasFeature('TODO')) return
                  try {
                      const res = await getMyTodoPendingCount(getToken('Name'))
                      this.$store.commit('SET_WORKSPACE_TODO_COUNT', Number(res.data || 0))
                  } catch (error) {
                      // 顶部计数是辅助信息，后台刷新失败时保留上一次结果。
                  }
              },
              goTodoList(){
                  const query = { mine: '1', status: 'unfinished' }
                  if (this.$route.name === 'todoList' &&
                      this.$route.query.mine === '1' &&
                      this.$route.query.status === 'unfinished') {
                      this.$root.$emit('todo-show-my-pending')
                      return
                  }
                  this.$router.push({ name: 'todoList', query })
              },
              showWechat(){
                  this.wechat.isWechat = true;
              },
              hideWechat(){
                 this.wechat.isWechat = false;
              },
              showQq(){
                  this.qq.isQq = true;
              },
              hideQq(){
                  this.qq.isQq = false;
              },
              toggleSidebar(){
                  if (this.mobile) {
                      this.$emit('toggle-menu')
                      return
                  }
                  this.$store.dispatch('setLeftCollapse')
                  this.$store.dispatch('handleLeftMenu')
              },
              async logout() {
                  if (this.loggingOut) return
                  this.loggingOut = true
                  try {
                      await this.$store.dispatch('LogOut')
                      window.location.replace('/login')
                  } catch (_) { this.loggingOut = false }
              },
            // 切换语言
            changeLocale(type){
                setToken('lang',type);
                this.$i18n.locale = type;
            }
          }
    }
</script>

<style scoped lang='less'>
    .right-nav{
        display: flex;
        flex: 1;
        min-width: 0;
        padding: 0 18px;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
    }
    .sidebar-toggle {
        display: grid;
        place-items: center;
        flex: 0 0 32px;
        height: 32px;
        border-radius: 6px;
        background: transparent;
        color: var(--erp-muted);
        font-size: 17px;
        cursor: pointer;
    }
    .sidebar-toggle:hover { color: var(--erp-primary); background: var(--erp-soft); }
    .mobile-page-title { display: none; }
    .head-nav {
        position: sticky;
        top: 0;
        right: 0;
        z-index: 29;
        justify-content: space-between;
        height: 60px;
        box-sizing: border-box;
        background: var(--erp-surface);
        border-bottom: 1px solid var(--erp-line);
        .logout {
            vertical-align: middle;
            cursor: pointer;
        }
    }
    .middle{
       align-items: center;
       border:1px solid;
    }
    .userinfo-right{
        flex: 0 0 auto;
        gap: 12px;
        align-items: center;
    }
    .userinfo {
        line-height: 58px;
        text-align:right;
    }
    .userinfo ::v-deep .el-submenu:focus > .el-submenu__title {
        background: var(--erp-soft);
        box-shadow: inset 0 0 0 2px var(--erp-primary);
        border-radius: 7px;
    }
    .avatar{
        width: 32px;
        height: 32px;
        border-radius: 50%;
        vertical-align: middle;
        display: inline-block;
        object-fit: cover;
    }
    .langAvatar{
        width: 24px;
        height: 24px;
        border-radius: 50%;
        vertical-align: middle;
        display: inline-block;
    }
    .welcome{
        display: inline-block;
        vertical-align: middle;
        padding: 0 5px;
        .name{
            line-height: 20px;
            text-align: center;
            font-size: 12px;
        }
        .avatarname{
            color: var(--erp-ink);
            font-weight:bolder;
            font-size: 13px;
        }
    }

    .username {
        cursor: pointer;
        margin-right: 5px;
    }
    .border{
        border:1px solid;
    }
    .notify-row{
        display: flex;
        gap: 6px;
        flex: 0 0 auto;
        align-items: center;
        justify-content: center;
        line-height:60px;
        ul{
           display: flex;
           justify-content: space-around;
        }
    }
    .avatar-editor{
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 14px;
        color: #8a949d;
        font-size: 12px;
        img{
            width: 112px;
            height: 112px;
            border-radius: 50%;
            object-fit: cover;
            border: 1px solid #e5e9ed;
        }
    }

    .todo-notice {
        position: relative;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        height: 34px;
        padding: 0 8px;
        color: var(--erp-muted);
        font-size: 12px;
        background: var(--erp-soft);
        border: 1px solid var(--erp-line);
        border-radius: 7px;
        cursor: pointer;
    }

    .todo-notice:hover {
        color: var(--erp-primary-hover);
    }

    .todo-notice i {
        font-size: 17px;
    }

    .todo-count {
        min-width: 18px;
        height: 18px;
        padding: 0 4px;
        box-sizing: border-box;
        color: var(--erp-primary-hover);
        font-size: 10px;
        font-weight: 600;
        line-height: 18px;
        text-align: center;
        background: var(--erp-soft);
        border-radius: 9px;
    }
   
    ul.top-menu > li {
        position: relative;
    }
    @media (max-width: 760px) {
        .right-nav { padding: 0 10px; gap: 7px; }
        .sidebar-toggle { flex-basis: 44px; width: 44px; height: 44px; }
        .desktop-tabs { display: none; }
        .mobile-page-title { display: block; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; font-weight: 650; }
        .welcome { display: none; }
        .userinfo-right { gap: 5px; }
        .todo-notice span { display: none; }
        .todo-notice { min-width: 44px; height: 44px; }
    }
</style>
