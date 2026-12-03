<template>
  <main class="sign-in" :aria-labelledby="heading">
    <aside class="sign-in-intro" :aria-label="brandName">
      <div class="sign-in-brand">
        <img :src="logo" alt="" width="40" height="40" />
        <span>{{ brandChineseName }} · {{ brandName }} <small>{{ brandSubtitle }}</small></span>
      </div>
      <div v-workspace-enter class="sign-in-product">
        <p>跨境业务<br class="intro-break" />工作台</p>
        <span>订单履约 · 仓库协作 · 经营分析</span>
      </div>
    </aside>

    <section class="sign-in-content">
      <div v-workspace-enter class="sign-in-card" :class="{ expanded }">
        <slot />
      </div>
      <footer class="sign-in-footer">
        <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">粤ICP备2023043241号</a>
      </footer>
    </section>
  </main>
</template>

<script>
import { brandLogo as logo, brandChineseName, brandName, brandSubtitle } from '@/utils/brand'
import workspaceEnter from '@/utils/workspaceEnter'

export default {
  props: { heading: { type: String, required: true }, expanded: Boolean },
  directives: { workspaceEnter },
  data: () => ({ logo, brandChineseName, brandName, brandSubtitle })
}
</script>

<style scoped>
.sign-in {
  --auth-ink: #121b2b;
  --auth-muted: #536176;
  --auth-line: #d8e0eb;
  display: grid;
  grid-template-columns: minmax(320px, 1fr) minmax(420px, 1.1fr);
  min-height: 100vh;
  min-height: 100dvh;
  color: var(--auth-ink);
  background: #fff;
  font-family: var(--erp-font);
}
.sign-in-intro {
  position: relative;
  display: grid;
  align-content: space-between;
  padding: clamp(28px, 6vw, 94px);
  padding-block: clamp(28px, 4.3vw, 70px) clamp(50px, 11vh, 130px);
  overflow: hidden;
  isolation: isolate;
  color: #f8fbff;
  background: #101a2c;
}
.sign-in-intro::before {
  position: absolute;
  z-index: -1;
  inset: 0;
  content: '';
  background:
    radial-gradient(ellipse at 108% 7%, #3a5379 0%, transparent 52%),
    repeating-linear-gradient(132deg, transparent 0 76px, rgba(214, 225, 246, .075) 77px 78px);
  mask-image: linear-gradient(to bottom, #000 0 37%, transparent 82%);
}
.sign-in-brand { display: flex; align-items: center; gap: 11px; font-weight: 670; font-size: 17px; }
.sign-in-brand img { display: block; flex-shrink: 0; border-radius: 10px; object-fit: contain; box-shadow: 0 0 0 1px #ffffff26; }
.sign-in-brand small { display: block; margin-top: 3px; color: #c0cce1; font-size: 12px; font-weight: 500; }
.sign-in-product p { margin: 0 0 19px; font-size: clamp(42px, 6.1vw, 88px); font-weight: 710; letter-spacing: -.065em; line-height: 1.07; }
.sign-in-product span { font-size: clamp(13px, 1.2vw, 17px); color: #ced9ec; }
.sign-in-content { position: relative; display: grid; align-items: center; justify-items: center; min-width: 0; padding: 58px 32px 80px; }
.sign-in-card { width: min(100%, 382px); }
.sign-in-card.expanded { width: min(100%, 540px); }
.sign-in-footer { position: absolute; bottom: 22px; inset-inline: 20px; text-align: center; }
.sign-in-footer a { color: var(--auth-muted); font-size: 12px; text-underline-offset: 3px; }
@media (max-width: 760px) {
  .sign-in { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto 1fr; }
  .sign-in-intro { padding: 20px 22px 26px; gap: 24px; }
  .sign-in-product p { margin-bottom: 8px; font-size: clamp(25px, 7vw, 44px); }
  .intro-break { display: none; }
  .sign-in-content { padding: 31px 23px 72px; align-items: start; }
}
</style>
