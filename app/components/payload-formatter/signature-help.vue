<template>
    <div class="fmt">
        <div
            v-if="!signatures.length"
            class="fmt-empty"
        >
            No signatures.
        </div>
        <section
            v-for="(signature, index) in signatures"
            :key="index"
            class="signature"
            :class="{ 'signature-active': index === activeSignature }"
        >
            <div class="fmt-mono signature-label">
                <span
                    v-for="(part, partIndex) in splitLabel(signature, getActiveParameter(signature))"
                    :key="partIndex"
                    :class="{ 'active-parameter': part.active }"
                >{{ part.text }}</span>
            </div>
            <template v-if="index === activeSignature">
                <markdown-view
                    v-if="getParameterDocumentation(signature)"
                    class="mt-1"
                    :markdown="getParameterDocumentation(signature)"
                />
                <markdown-view
                    v-if="signature.documentation"
                    class="mt-1"
                    :markdown="toMarkdown(signature.documentation)"
                />
            </template>
        </section>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import MarkdownView from './shared/markdown-view.vue'
import type { Message } from '~/models/log-model'
import { toMarkdown } from '~/models/lsp-format'

const props = defineProps<{
    message: Message
    payload: unknown
}>()

const help = computed(() => props.payload as lsp.SignatureHelp)
const signatures = computed(() => help.value.signatures ?? [])
const activeSignature = computed(() => help.value.activeSignature ?? 0)

function getActiveParameter(signature: lsp.SignatureInformation): number | undefined {
    return signature.activeParameter ?? help.value.activeParameter ?? undefined
}

// Finds where each parameter is in the signature label (labels are either substrings or [start, end] offsets).
function getParameterOffsets(signature: lsp.SignatureInformation): [number, number][] {
    const offsets: [number, number][] = []
    let searchFrom = signature.label.indexOf('(') + 1
    for (const parameter of signature.parameters ?? []) {
        if (Array.isArray(parameter.label)) {
            offsets.push(parameter.label)
        } else {
            const start = signature.label.indexOf(parameter.label, searchFrom)
            offsets.push(start === -1 ? [0, 0] : [start, start + parameter.label.length])
            searchFrom = start === -1 ? searchFrom : start + parameter.label.length
        }
    }
    return offsets
}

function splitLabel(signature: lsp.SignatureInformation, activeParameter: number | undefined) {
    const offsets = activeParameter === undefined ? undefined : getParameterOffsets(signature)[activeParameter]
    if (!offsets || offsets[1] <= offsets[0]) {
        return [{ text: signature.label, active: false }]
    }
    return [
        { text: signature.label.slice(0, offsets[0]), active: false },
        { text: signature.label.slice(offsets[0], offsets[1]), active: true },
        { text: signature.label.slice(offsets[1]), active: false },
    ]
}

function getParameterDocumentation(signature: lsp.SignatureInformation): string {
    const index = getActiveParameter(signature)
    const parameter = index === undefined ? undefined : signature.parameters?.[index]
    return parameter?.documentation ? toMarkdown(parameter.documentation) : ''
}
</script>

<style lang="scss" scoped>
.signature {
  padding: 6px 12px;
  border-bottom: 1px solid rgb(var(--v-theme-row-border));
}

.signature-active {
  border-left: 3px solid rgb(var(--v-theme-primary));
  padding-left: 9px;
}

.signature-label {
  white-space: pre-wrap;
}

.active-parameter {
  border-radius: 2px;
  background: rgb(var(--v-theme-row-pair));
  font-weight: 700;
}
</style>
