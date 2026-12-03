<template>
  <el-dialog title="外观设置" :visible="visible" @update:visible="$emit('update:visible', $event)"
    width="min(490px, 94vw)" custom-class="workspace-appearance-dialog" append-to-body @open="resetDraft">
    <form class="appearance-form" @submit.prevent="apply">
      <fieldset>
        <legend>主题颜色</legend>
        <div class="appearance-options">
          <label v-for="preset in presets" :key="preset.value" class="appearance-option" :class="{ selected: normalized === preset.value }">
            <input v-model="draft" type="radio" name="workspace-accent" :value="preset.value">
            <span class="appearance-swatch" :style="{ backgroundColor: preset.value }"></span>
            {{ preset.name }}
          </label>
        </div>
      </fieldset>

      <div class="appearance-custom">
        <label for="workspace-accent-hex">自定义颜色</label>
        <div class="appearance-inputs">
          <input class="appearance-picker" aria-label="打开颜色选择器" type="color" :value="normalized || defaultAccent"
            @input="draft = $event.target.value">
          <input id="workspace-accent-hex" v-model.trim="draft" class="appearance-hex" type="text" maxlength="7"
            autocomplete="off" spellcheck="false" placeholder="#405980" :aria-invalid="!normalized ? 'true' : null">
        </div>
        <small v-if="!normalized">输入 6 位十六进制色值，例如 #405980。</small>
        <small v-else-if="normalized !== applied">浅色会自动加深为 {{ applied }}，便于阅读。</small>
      </div>

      <div class="appearance-preview" :style="{ '--preview-accent': applied }" aria-label="主题预览">
        <span class="preview-link">当前菜单</span>
        <span class="preview-button">主按钮</span>
      </div>

      <div class="appearance-actions">
        <el-button type="text" @click="draft = defaultAccent">恢复默认</el-button>
        <div>
          <el-button @click="$emit('update:visible', false)">取消</el-button>
          <el-button type="primary" native-type="submit" :disabled="!normalized">应用配色</el-button>
        </div>
      </div>
      <p class="appearance-storage">配色按账号保存在当前浏览器。</p>
    </form>
  </el-dialog>
</template>

<script>
import { mapGetters } from 'vuex'
import { accents, DEFAULT_ACCENT, displayAccent, normalizeAccent } from '@/utils/workspaceAppearance'

export default {
  props: { visible: Boolean },
  data() { return { draft: DEFAULT_ACCENT, defaultAccent: DEFAULT_ACCENT, presets: accents } },
  computed: {
    ...mapGetters(['workspaceAccent']),
    normalized() { return normalizeAccent(this.draft) },
    applied() { return displayAccent(this.normalized) }
  },
  methods: {
    resetDraft() { this.draft = this.workspaceAccent },
    apply() {
      if (!this.normalized) return
      this.$store.dispatch('setWorkspaceAccent', this.normalized)
      this.$emit('update:visible', false)
    }
  }
}
</script>

<style scoped>
.appearance-form { display: grid; gap: 17px; color: var(--erp-ink); }
.appearance-form fieldset { margin: 0; padding: 0; border: 0; min-width: 0; }
.appearance-form legend, .appearance-custom label { margin-bottom: 8px; font-weight: 620; color: var(--erp-ink); }
.appearance-options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.appearance-option { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 10px; border: 1px solid var(--erp-line); border-radius: 8px; cursor: pointer; }
.appearance-option.selected { border-color: var(--erp-primary); background: var(--erp-soft); }
.appearance-option input { accent-color: var(--erp-primary); }
.appearance-swatch { width: 17px; height: 17px; flex: 0 0 auto; border-radius: 50%; }
.appearance-custom { display: grid; gap: 5px; }
.appearance-custom label { margin-bottom: 3px; }
.appearance-inputs { display: flex; gap: 9px; align-items: center; }
.appearance-picker, .appearance-hex { box-sizing: border-box; border: 1px solid var(--erp-line); border-radius: 7px; color: var(--erp-ink); background: var(--erp-surface); height: 44px; }
.appearance-picker { width: 44px; padding: 4px; cursor: pointer; }
.appearance-hex { padding: 0 9px; width: 125px; font-variant-numeric: tabular-nums; }
.appearance-hex:focus-visible, .appearance-picker:focus-visible, .appearance-option input:focus-visible { outline: 2px solid var(--erp-primary); outline-offset: 2px; }
.appearance-custom small, .appearance-storage { color: var(--erp-muted); font-size: 12px; }
.appearance-preview { display: flex; flex-wrap: wrap; gap: 8px; padding: 11px; border-radius: 8px; background: var(--erp-canvas); border: 1px solid var(--erp-line); }
.appearance-preview span { padding: 6px 11px; border-radius: 6px; font-size: 13px; font-weight: 620; }
.preview-link { color: var(--preview-accent); background: color-mix(in srgb, var(--preview-accent) 12%, white); }
.preview-button { background: var(--preview-accent); color: #fff; }
.appearance-actions { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; }
.appearance-storage { margin: -8px 0 0; }
@media (prefers-reduced-motion: no-preference) {
  .appearance-preview span { transition: color 180ms var(--erp-ease), background-color 180ms var(--erp-ease); }
}
</style>
