<template>
    <div class="fmt">
        <div class="fmt-header">
            <span
                class="fmt-uri"
                :title="uri"
            >{{ uri }}</span>
            <span>{{ locationLabel }}</span>
        </div>
        <source-lines
            v-if="lines"
            :lines="lines"
        />
        <div
            v-else
            class="fmt-notice"
        >
            The document content is unknown because its <code>didOpen</code> notification is not in the log.
        </div>
        <table
            v-if="otherParams.length"
            class="fmt-table mt-2"
        >
            <tbody>
                <tr
                    v-for="[key, value] in otherParams"
                    :key="key"
                >
                    <td class="fmt-muted text-no-wrap">
                        {{ key }}
                    </td>
                    <td>
                        <json-view
                            :data="value"
                            :deep="2"
                        />
                    </td>
                </tr>
            </tbody>
        </table>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import JsonView from './shared/json-view.vue'
import SourceLines from './shared/source-lines.vue'
import { getDocumentTextAt } from '~/models/document-model'
import type { Message } from '~/models/log-model'
import { buildSourceLines, formatRange, isRange } from '~/models/lsp-format'

const props = defineProps<{
    message: Message
    payload: unknown
}>()

const HIDDEN_PARAMS = ['textDocument', 'position', 'range', 'workDoneToken', 'partialResultToken']

const params = computed(() => props.payload as { textDocument: lsp.TextDocumentIdentifier; position?: lsp.Position; range?: lsp.Range } & Record<string, unknown>)
const uri = computed(() => params.value.textDocument.uri)
const range = computed<lsp.Range>(() => {
    const { position, range: paramsRange } = params.value
    return isRange(paramsRange) ? paramsRange : { start: position as lsp.Position, end: position as lsp.Position }
})
const locationLabel = computed(() => params.value.position ? `Ln ${range.value.start.line + 1}, Col ${range.value.start.character + 1}` : `Range ${formatRange(range.value)}`)

const lines = computed(() => {
    const text = getDocumentTextAt(props.message, uri.value)
    if (text === null) {
        return null
    }
    // A position is shown as a caret, a range as a highlight.
    const cls = params.value.position ? 'mark-caret' : 'mark-range'
    return buildSourceLines(text, [{ range: range.value, cls }], 3)
})

const otherParams = computed(() => Object.entries(params.value).filter(([key]) => !HIDDEN_PARAMS.includes(key)))
</script>
