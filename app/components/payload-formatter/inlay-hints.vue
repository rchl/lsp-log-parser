<template>
    <div class="fmt">
        <div class="fmt-header">
            <span
                v-if="uri"
                class="fmt-uri"
                :title="uri"
            >{{ uri }}</span>
            <span>{{ hints.length }} {{ hints.length === 1 ? 'hint' : 'hints' }}</span>
        </div>
        <div
            v-if="!hints.length"
            class="fmt-empty"
        >
            No inlay hints.
        </div>
        <source-lines
            v-else-if="lines"
            :lines="lines"
        />
        <table
            v-else
            class="fmt-table"
        >
            <thead>
                <tr><th>Position</th><th>Label</th><th>Kind</th></tr>
            </thead>
            <tbody>
                <tr
                    v-for="(hint, index) in hints"
                    :key="index"
                >
                    <td class="fmt-mono fmt-muted">
                        {{ hint.position.line + 1 }}:{{ hint.position.character + 1 }}
                    </td>
                    <td class="fmt-mono">
                        {{ getLabel(hint) }}
                    </td>
                    <td class="fmt-muted">
                        {{ hint.kind ? KINDS[hint.kind] : '' }}
                    </td>
                </tr>
            </tbody>
        </table>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import SourceLines from './shared/source-lines.vue'
import { getDocumentTextAt, parsePayload } from '~/models/document-model'
import type { Message } from '~/models/log-model'
import { buildSourceLines } from '~/models/lsp-format'
import { useUiModel } from '~/models/ui-model'

const props = defineProps<{
    message: Message
    payload: unknown
}>()

const KINDS: Record<number, string> = { 1: 'Type', 2: 'Parameter' }

const uiModel = useUiModel()

const hints = computed(() => Array.isArray(props.payload) ? props.payload as lsp.InlayHint[] : [])
const request = computed(() => uiModel.findRequest(props.message))
const uri = computed(() => {
    const params = request.value ? parsePayload(request.value.payload) as Partial<lsp.InlayHintParams> | undefined : undefined
    return params?.textDocument?.uri
})

function getLabel(hint: lsp.InlayHint): string {
    return typeof hint.label === 'string' ? hint.label : hint.label.map(part => part.value).join('')
}

// The hints are drawn inline in the document lines they belong to.
const lines = computed(() => {
    const text = request.value && uri.value ? getDocumentTextAt(request.value, uri.value) : null
    if (text === null) {
        return null
    }
    return buildSourceLines(text, hints.value.map(hint => ({
        range: { start: hint.position, end: hint.position },
        cls: 'mark-inlay',
        insert: `${hint.paddingLeft ? ' ' : ''}${getLabel(hint)}${hint.paddingRight ? ' ' : ''}`,
    })))
})
</script>
