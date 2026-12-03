<template>
  <div class="wb-intro">
    <template v-if="blocks.length">
      <template v-for="(block, index) in blocks">
        <h4 v-if="block.type === 'HEADING'" :key="index">{{ block.text }}</h4>
        <p v-else-if="block.type === 'EMPHASIS'" :key="index"><strong>{{ block.text }}</strong></p>
        <ul v-else-if="block.type === 'BULLET'" :key="index">
          <li v-for="(line, lineIndex) in lines(block.text)" :key="lineIndex">{{ line }}</li>
        </ul>
        <blockquote v-else-if="block.type === 'QUOTE'" :key="index">{{ block.text }}</blockquote>
        <p v-else-if="block.type === 'LINK' && safeLink(block.url)" :key="index">
          <a :href="block.url" target="_blank" rel="noopener noreferrer">{{ block.text }}</a>
        </p>
        <p v-else :key="index">{{ block.text }}</p>
      </template>
    </template>
    <p v-else>{{ plain }}</p>
  </div>
</template>

<script>
export default {
  props: { blocks: { type: Array, default: () => [] }, plain: String },
  methods: {
    lines(text) { return text.split('\n').map(line => line.trim()).filter(Boolean) },
    safeLink(url) {
      try {
        const link = new URL(url)
        return link.protocol === 'https:' && !!link.hostname && !link.username && !link.password
      } catch (_) { return false }
    }
  }
}
</script>

<style scoped>
.wb-intro { font-size: 14px; color: var(--erp-ink); overflow-wrap: anywhere; }
.wb-intro p,.wb-intro h4,.wb-intro ul,.wb-intro blockquote { margin: 0 0 .65em; white-space: pre-wrap; }
.wb-intro h4 { font-size: 16px; font-weight: 700; }
.wb-intro ul { padding-inline-start: 1.4em; list-style: disc; }
.wb-intro li { list-style: disc; }
.wb-intro blockquote { border-inline-start: 3px solid var(--erp-accent-line); padding-inline-start: 10px; color: var(--erp-muted); }
.wb-intro a { color: var(--erp-primary); text-underline-offset: 3px; text-decoration: underline; }
</style>
