<template>
  <section class="intro-editor" aria-label="服务介绍富文本">
    <div v-for="(block, index) in value" :key="index" class="intro-row">
      <div class="intro-toolbar">
        <el-select :value="block.type" size="small" aria-label="段落格式" @input="update(index, 'type', $event)">
          <el-option v-for="(label, key) in types" :key="key" :label="label" :value="key" />
        </el-select>
        <el-button v-if="value.length > 1" type="text" size="small" @click="remove(index)">删除段落</el-button>
      </div>
      <el-input :value="block.text" type="textarea" autosize maxlength="1000" :label="'服务介绍第 ' + (index + 1) + ' 段'"
        :placeholder="block.type === 'BULLET' ? '每行一项' : '填写服务介绍'" @input="update(index, 'text', $event)" />
      <el-input v-if="block.type === 'LINK'" :value="block.url" maxlength="1024" label="HTTPS 链接"
        placeholder="https://" @input="update(index, 'url', $event)" />
    </div>
    <div class="intro-toolbar">
      <el-button size="small" icon="el-icon-plus" :disabled="value.length >= 30" @click="add">添加段落</el-button>
      <el-button size="small" type="text" :aria-expanded="preview" @click="preview = !preview">{{ preview ? '收起预览' : '预览' }}</el-button>
    </div>
    <warehouse-intro v-if="preview" class="intro-preview" :blocks="value.filter(block => block.text.trim())" />
  </section>
</template>

<script>
import WarehouseIntro from './WarehouseIntro.vue'

const types = { PARAGRAPH: '正文', HEADING: '小标题', EMPHASIS: '加粗', BULLET: '项目列表', QUOTE: '引用', LINK: '链接' }

export default {
  components: { WarehouseIntro },
  props: { value: { type: Array, required: true } },
  data: () => ({ types, preview: false }),
  methods: {
    add() { this.$emit('input', [...this.value, { type: 'PARAGRAPH', text: '' }]) },
    remove(index) { this.$emit('input', this.value.filter((item, i) => i !== index)) },
    update(index, field, value) {
      this.$emit('input', this.value.map((item, i) => i === index ? { ...item, [field]: value } : item))
    }
  }
}
</script>

<style scoped>
.intro-editor,.intro-row { display: grid; gap: 8px; }
.intro-row,.intro-preview { border: 1px solid var(--erp-line); border-radius: 8px; padding: 10px; background: var(--erp-surface); }
.intro-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; line-height: 1.4; }
.intro-toolbar .el-select { width: 130px; }
</style>
