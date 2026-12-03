<template>
  <article class="notice" :class="{ promotion: card.kind === 'PROMOTION' }">
    <img v-if="imageUrl" class="notice-image" :src="imageUrl" alt="" width="112" height="72" loading="lazy" @error="brokenImage = imageUrl" />
    <span v-else class="notice-icon" aria-hidden="true"><i :class="card.kind === 'PROMOTION' ? 'el-icon-present' : 'el-icon-bell'"></i></span>
    <div class="notice-copy">
      <span class="notice-type">{{ card.typeLabel || (card.kind === 'PROMOTION' ? '推广' : card.source === 'WAREHOUSE' ? card.publisherName || '仓库公告' : '平台公告') }}</span>
      <h3>{{ card.title }}</h3>
      <p v-if="card.body">{{ card.body }}</p>
      <template v-if="card.linkLabel && /^https:\/\//i.test(card.linkUrl || '')">
        <span v-if="preview" class="notice-link">{{ card.linkLabel }} <i class="el-icon-top-right"></i></span>
        <a v-else class="notice-link" :href="card.linkUrl" target="_blank" rel="noopener noreferrer">{{ card.linkLabel }} <i class="el-icon-top-right" aria-hidden="true"></i></a>
      </template>
      <router-link v-if="detailTo" :to="detailTo" class="notice-link">{{ detailLabel }} <i class="el-icon-arrow-right" aria-hidden="true"></i></router-link>
    </div>
    <button v-if="dismissible" class="notice-dismiss" type="button" :aria-label="'收起' + card.title" title="收起" @click="$emit('dismiss')">
      <i class="el-icon-close" aria-hidden="true"></i>
    </button>
  </article>
</template>

<script>
import { noticeImageUrl } from '@/api/workspaceNotices'

export default {
  props: { card: { type: Object, required: true }, preview: Boolean, dismissible: Boolean, detailTo: Object,
    detailLabel: { type: String, default: '查看公告' }, previewImage: String },
  data: () => ({ brokenImage: '' }),
  computed: {
    imageUrl() {
      const source = this.preview ? this.previewImage : this.card.hasImage && noticeImageUrl(this.card.id, this.card.revision)
      return source && source !== this.brokenImage ? source : ''
    }
  }
}
</script>

<style scoped>
.notice { display: flex; gap: 12px; align-items: flex-start; min-width: 0; padding: 14px; border: 1px solid var(--erp-line); border-radius: 10px; background: var(--erp-surface); color: var(--erp-ink); }
.notice-icon { flex: 0 0 auto; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 9px; color: var(--erp-primary); background: var(--erp-soft); font-size: 18px; }
.notice-image { display: block; flex: 0 0 auto; width: clamp(62px, 18vw, 112px); height: auto; aspect-ratio: 14 / 9; object-fit: cover; border-radius: 6px; }
.notice.promotion .notice-icon { color: #78552c; background: #f7efe3; }
.notice-copy { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.notice-type { font-size: 12px; font-weight: 620; color: var(--erp-muted); }
.notice h3 { margin: 3px 0 0; color: inherit; font-size: 15px; line-height: 1.4; }
.notice p { margin: 5px 0 0; line-height: 1.55; color: var(--erp-muted); white-space: pre-wrap; }
.notice-link { display: inline-flex; align-items: center; gap: 4px; margin-top: 8px; color: var(--erp-primary-hover); font-weight: 620; text-decoration: underline; text-underline-offset: 2px; }
.notice-link + .notice-link { margin-left: 14px; }
.notice-dismiss { flex: 0 0 auto; border: 0; border-radius: 6px; background: transparent; color: inherit; height: 28px; width: 28px; cursor: pointer; }
.notice-dismiss:hover { background: var(--erp-soft); }
@media (max-width: 760px) {
  .notice-dismiss { width: 44px; height: 44px; margin: -5px -5px 0 0; }
  .notice-link { min-height: 44px; margin-top: 0; }
}
</style>
