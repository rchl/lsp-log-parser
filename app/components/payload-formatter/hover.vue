<template>
    <div class="fmt">
        <div
            v-if="hover.range"
            class="fmt-header"
        >
            <span>Range {{ formatRange(hover.range) }}</span>
        </div>
        <markdown-view
            v-if="markdown"
            class="fmt-pad"
            :markdown="markdown"
        />
        <div
            v-else
            class="fmt-empty"
        >
            Empty hover.
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import MarkdownView from './shared/markdown-view.vue'
import type { Message } from '~/models/log-model'
import { formatRange, toMarkdown } from '~/models/lsp-format'

const props = defineProps<{
    message: Message
    payload: unknown
}>()

const hover = computed(() => props.payload as lsp.Hover)
const markdown = computed(() => toMarkdown(hover.value.contents).trim())
</script>
