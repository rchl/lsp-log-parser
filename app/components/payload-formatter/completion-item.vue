<template>
    <div class="fmt">
        <div class="fmt-section-title">
            <span
                v-if="item.kind"
                class="fmt-badge"
            >{{ COMPLETION_KINDS[item.kind] ?? item.kind }}</span>
            <span>{{ item.label }}</span>
        </div>
        <completion-item-detail :item="item" />
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import CompletionItemDetail from './shared/completion-item-detail.vue'
import type { Message } from '~/models/log-model'
import { COMPLETION_KINDS } from '~/models/lsp-format'

const props = defineProps<{
    message: Message
    payload: unknown
}>()

const item = computed(() => props.payload as lsp.CompletionItem)
</script>
