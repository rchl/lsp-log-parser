<template>
    <div class="fmt">
        <div class="fmt-header">
            <span
                v-if="uri"
                class="fmt-uri"
                :title="uri"
            >{{ uri }}</span>
            <span v-if="version !== undefined">version {{ version }}</span>
            <span
                v-for="[severity, count] in severityCounts"
                :key="severity"
                :class="SEVERITIES[severity]?.cls"
            >
                {{ count }} {{ SEVERITIES[severity]?.name.toLowerCase() }}{{ count === 1 ? '' : 's' }}
            </span>
        </div>
        <div
            v-if="unchanged"
            class="fmt-empty"
        >
            Unchanged since result <span class="fmt-mono">{{ unchanged }}</span>.
        </div>
        <div
            v-else-if="!diagnostics.length"
            class="fmt-empty"
        >
            No diagnostics (clears previously reported ones).
        </div>
        <div
            v-for="(diagnostic, index) in diagnostics"
            :key="index"
            class="diagnostic"
        >
            <div class="diagnostic-head">
                <v-icon
                    :class="getSeverity(diagnostic).cls"
                    :icon="getSeverity(diagnostic).icon"
                    size="14"
                />
                <span class="fmt-mono fmt-muted position">{{ formatRange(diagnostic.range) }}</span>
                <span class="fmt-pre message">{{ diagnostic.message }}</span>
                <span
                    v-if="diagnostic.source || diagnostic.code !== undefined"
                    class="fmt-muted text-no-wrap"
                >
                    {{ diagnostic.source }}<template v-if="diagnostic.code !== undefined">({{ diagnostic.code }})</template>
                </span>
            </div>
            <source-lines
                v-if="text !== null"
                class="snippet"
                plain
                :lines="buildSourceLines(text, [{ range: diagnostic.range, cls: getSeverity(diagnostic).mark }], 0, 3)"
            />
            <div
                v-if="diagnostic.tags?.length"
                class="fmt-muted tags"
            >
                {{ diagnostic.tags.map(tag => TAGS[tag] ?? tag).join(', ') }}
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import SourceLines from './shared/source-lines.vue'
import { getDocumentTextAt, parsePayload } from '~/models/document-model'
import type { Message } from '~/models/log-model'
import { buildSourceLines, formatRange, SEVERITIES } from '~/models/lsp-format'
import { useUiModel } from '~/models/ui-model'

const props = defineProps<{
    message: Message
    payload: unknown
}>()

const TAGS: Record<number, string> = { 1: 'unnecessary', 2: 'deprecated' }
const MARKS: Record<number, string> = { 1: 'mark-error', 2: 'mark-warning', 3: 'mark-info', 4: 'mark-hint' }

const uiModel = useUiModel()

// textDocument/publishDiagnostics notification or a textDocument/diagnostic (pull) response.
const isPull = computed(() => props.message.name === 'textDocument/diagnostic')
const report = computed(() => props.payload as Partial<lsp.PublishDiagnosticsParams & lsp.DocumentDiagnosticReport & { items: lsp.Diagnostic[] }>)
const uri = computed(() => {
    if (!isPull.value) {
        return report.value.uri
    }
    const request = uiModel.findRequest(props.message)
    const params = request ? parsePayload(request.payload) as Partial<lsp.DocumentDiagnosticParams> | undefined : undefined
    return params?.textDocument?.uri
})
const version = computed(() => report.value.version)
const unchanged = computed(() => report.value.kind === 'unchanged' ? report.value.resultId : undefined)

const diagnostics = computed(() => [...(isPull.value ? report.value.items : report.value.diagnostics) ?? []]
    .sort((a, b) => a.range.start.line - b.range.start.line || a.range.start.character - b.range.start.character))

const severityCounts = computed(() => {
    const counts = new Map<number, number>()
    for (const diagnostic of diagnostics.value) {
        const severity = diagnostic.severity ?? 1
        counts.set(severity, (counts.get(severity) ?? 0) + 1)
    }
    return [...counts].sort((a, b) => a[0] - b[0])
})

const text = computed(() => uri.value ? getDocumentTextAt(props.message, uri.value) : null)

function getSeverity(diagnostic: lsp.Diagnostic) {
    const severity = diagnostic.severity ?? 1
    return { ...SEVERITIES[severity] ?? SEVERITIES[1], mark: MARKS[severity] ?? 'mark-error' }
}
</script>

<style lang="scss" scoped>
.diagnostic {
  padding: 4px 12px 6px;
  border-bottom: 1px solid rgb(var(--v-theme-row-border));
}

.diagnostic-head {
  display: flex;
  gap: 8px;
  align-items: baseline;
}

.position {
  flex: none;
}

.message {
  flex: 1;
}

.snippet {
  margin: 2px 0 0 22px;
}

.tags {
  margin-left: 22px;
}
</style>
