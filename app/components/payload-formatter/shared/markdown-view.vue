<template>
    <div class="markdown">
        <template
            v-for="(block, index) in blocks"
            :key="index"
        >
            <pre
                v-if="block.type === 'code'"
                class="md-code"
            >{{ block.text }}</pre>
            <hr
                v-else-if="block.type === 'rule'"
                class="md-rule"
            >
            <ul
                v-else-if="block.type === 'list'"
                class="md-list"
            >
                <li
                    v-for="(item, itemIndex) in block.items"
                    :key="itemIndex"
                >
                    <markdown-inlines :inlines="item" />
                </li>
            </ul>
            <div
                v-else
                :class="block.type === 'heading' ? 'md-heading' : 'md-paragraph'"
            >
                <markdown-inlines :inlines="block.inlines" />
            </div>
        </template>
    </div>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, type PropType } from 'vue'
import { type Inline, parseMarkdown } from '~/models/lsp-format'

const props = defineProps<{
    markdown: string
}>()

const blocks = computed(() => parseMarkdown(props.markdown))

// Rendered with plain elements (never v-html) so that server provided text can't inject markup.
const MarkdownInlines = defineComponent({
    props: {
        inlines: { type: Array as PropType<Inline[]>, required: true },
    },
    setup(inlineProps) {
        return () => inlineProps.inlines.map((inline) => {
            if (inline.type === 'code') {
                return h('code', { class: 'md-inline-code' }, inline.text)
            }
            if (inline.type === 'bold') {
                return h('strong', inline.text)
            }
            if (inline.type === 'italic') {
                return h('em', inline.text)
            }
            if (inline.type === 'link') {
                return inline.href
                    ? h('a', { href: inline.href, target: '_blank', rel: 'noopener noreferrer' }, inline.text)
                    : h('span', { class: 'md-link' }, inline.text)
            }
            return inline.text
        })
    },
})
</script>

<style lang="scss" scoped>
.markdown {
  font-size: 12.5px;
  line-height: 1.5;
}

.md-paragraph,
.md-heading {
  margin: 0 0 6px;
  white-space: pre-wrap;
}

.md-heading {
  font-weight: 600;
}

.md-code {
  margin: 0 0 6px;
  padding: 6px 8px;
  overflow-x: auto;
  border-radius: 4px;
  background: rgb(var(--v-theme-badge));
  font-family: var(--font-mono);
  font-size: 12px;
}

.md-rule {
  margin: 6px 0;
  border: 0;
  border-top: 1px solid rgb(var(--v-theme-row-border));
}

.md-list {
  margin: 0 0 6px;
  padding-left: 18px;
}

.markdown :deep(.md-inline-code) {
  padding: 0 3px;
  border-radius: 3px;
  background: rgb(var(--v-theme-badge));
  font-family: var(--font-mono);
  font-size: 0.95em;
}

.markdown :deep(a) {
  color: rgb(var(--v-theme-primary));
}

.markdown :deep(.md-link) {
  text-decoration: underline dotted;
}
</style>
