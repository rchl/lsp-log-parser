<template>
    <div class="fmt">
        <div class="fmt-header">
            <span
                v-if="uri"
                class="fmt-uri"
                :title="uri"
            >{{ uri }}</span>
            <span>{{ tokens.length }} tokens</span>
            <span v-if="!legend">no token legend (initialize response not in the log)</span>
        </div>
        <table class="fmt-table">
            <thead>
                <tr><th>Position</th><th>Text</th><th>Type</th><th>Modifiers</th></tr>
            </thead>
            <tbody>
                <tr
                    v-for="(token, index) in visibleTokens"
                    :key="index"
                >
                    <td class="fmt-mono fmt-muted text-no-wrap">
                        {{ token.line + 1 }}:{{ token.column + 1 }}
                    </td>
                    <td class="fmt-mono token-text">
                        {{ token.text }}
                    </td>
                    <td>{{ token.type }}</td>
                    <td class="fmt-muted">
                        {{ token.modifiers }}
                    </td>
                </tr>
            </tbody>
        </table>
        <div
            v-if="tokens.length > visibleTokens.length"
            class="fmt-empty"
        >
            {{ tokens.length - visibleTokens.length }} more tokens.
            <span
                class="fmt-link"
                @click="limit += 1000"
            >Show more</span>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import { getDocumentTextAt, parsePayload } from '~/models/document-model'
import { type Message, useLogModel } from '~/models/log-model'
import { splitLines } from '~/models/text-diff'
import { useUiModel } from '~/models/ui-model'

const props = defineProps<{
    message: Message
    payload: unknown
}>()

const logModel = useLogModel()
const uiModel = useUiModel()
const limit = ref(1000)

const request = computed(() => uiModel.findRequest(props.message))
const uri = computed(() => {
    const params = request.value ? parsePayload(request.value.payload) as Partial<lsp.SemanticTokensParams> | undefined : undefined
    return params?.textDocument?.uri
})

// The legend comes from the server's initialize response (remote mode attaches it to the message already).
const legend = computed<lsp.SemanticTokensLegend | undefined>(() => {
    if (props.message.extraData) {
        return props.message.extraData as lsp.SemanticTokensLegend
    }
    const initialize = logModel.parsedLines.value.find(line => line.name === 'initialize'
        && !line.toServer && line.serverName === props.message.serverName && uiModel.getMessageKind(line) === 'RES')
    const result = initialize ? parsePayload(initialize.payload) as Partial<lsp.InitializeResult> | undefined : undefined
    return result?.capabilities?.semanticTokensProvider?.legend
})

const tokens = computed(() => {
    const data = (props.payload as Partial<lsp.SemanticTokens>).data ?? []
    const text = request.value && uri.value ? getDocumentTextAt(request.value, uri.value) : null
    const lines = text === null ? [] : splitLines(text)
    const result: { line: number; column: number; text: string; type: string; modifiers: string }[] = []
    let line = 0
    let column = 0
    // Each token is encoded as 5 integers relative to the previous token.
    for (let index = 0; index + 4 < data.length; index += 5) {
        const [deltaLine, deltaColumn, length, type, modifierBits] = data.slice(index, index + 5) as [number, number, number, number, number]
        line += deltaLine
        column = deltaLine === 0 ? column + deltaColumn : deltaColumn
        const modifiers = legend.value
            ? legend.value.tokenModifiers.filter((_, bit) => modifierBits & (1 << bit)).join(', ')
            : modifierBits ? modifierBits.toString(2) : ''
        result.push({
            line,
            column,
            text: lines[line]?.slice(column, column + length) ?? '',
            type: legend.value?.tokenTypes[type] ?? String(type),
            modifiers,
        })
    }
    return result
})

const visibleTokens = computed(() => tokens.value.slice(0, limit.value))
</script>

<style lang="scss" scoped>
.token-text {
  white-space: pre;
}
</style>
