<template>
    <div class="fmt">
        <div class="fmt-header">
            <span
                v-if="uri"
                class="fmt-uri"
                :title="uri"
            >{{ uri }}</span>
            <span>{{ edits.length }} {{ edits.length === 1 ? 'edit' : 'edits' }}</span>
        </div>
        <div
            v-if="!edits.length"
            class="fmt-empty"
        >
            No changes.
        </div>
        <text-edit-diff
            v-else
            :text="text"
            :edits="edits"
        />
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import TextEditDiff from './shared/text-edit-diff.vue'
import { getDocumentTextAt, parsePayload } from '~/models/document-model'
import type { Message } from '~/models/log-model'
import { useUiModel } from '~/models/ui-model'

const props = defineProps<{
    message: Message
    payload: unknown
}>()

const uiModel = useUiModel()

const edits = computed(() => Array.isArray(props.payload) ? props.payload as lsp.TextEdit[] : [])
const request = computed(() => uiModel.findRequest(props.message))
const uri = computed(() => {
    const params = request.value ? parsePayload(request.value.payload) as Partial<lsp.DocumentFormattingParams> | undefined : undefined
    return params?.textDocument?.uri
})
// The edits apply to the document as it was when formatting was requested.
const text = computed(() => request.value && uri.value ? getDocumentTextAt(request.value, uri.value) : null)
</script>
