<template>
    <div class="fmt">
        <div class="fmt-header">
            <span>{{ items.length }} {{ items.length === 1 ? 'result' : 'results' }}</span>
            <span v-if="groups.length > 1">in {{ groups.length }} files</span>
        </div>
        <div
            v-if="!items.length"
            class="fmt-empty"
        >
            No results.
        </div>
        <section
            v-for="group in groups"
            :key="group.uri"
            class="fmt-section"
        >
            <div
                class="fmt-section-title"
                :title="group.uri"
            >
                <span>{{ fileName(group.uri) }}</span>
                <span class="fmt-muted fmt-uri">{{ group.uri }}</span>
            </div>
            <div
                v-for="(item, index) in group.items"
                :key="index"
                class="location"
            >
                <span class="fmt-mono fmt-muted position">{{ item.range ? formatRange(item.range) : '' }}</span>
                <span
                    v-if="item.label"
                    class="label"
                >{{ item.label }}</span>
                <span
                    v-if="item.detail"
                    class="fmt-muted"
                >{{ item.detail }}</span>
                <source-lines
                    v-if="item.snippet"
                    class="snippet"
                    plain
                    :lines="item.snippet"
                />
            </div>
        </section>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import SourceLines from './shared/source-lines.vue'
import { fileName, getDocumentTextAt, parsePayload } from '~/models/document-model'
import type { Message } from '~/models/log-model'
import { buildSourceLines, formatRange, HIGHLIGHT_KINDS, isObject, type SourceLine, SYMBOL_KINDS } from '~/models/lsp-format'
import { useUiModel } from '~/models/ui-model'

const props = defineProps<{
    message: Message
    payload: unknown
}>()

type Item = {
    uri: string;
    range?: lsp.Range;
    label?: string;
    detail?: string;
    cls: string;
    snippet?: SourceLine[];
}

const uiModel = useUiModel()

const requestUri = computed(() => {
    const request = uiModel.findRequest(props.message)
    const params = request ? parsePayload(request.payload) as Partial<lsp.TextDocumentPositionParams> | undefined : undefined
    return params?.textDocument?.uri
})

function toItems(): Omit<Item, 'snippet'>[] {
    const results = (Array.isArray(props.payload) ? props.payload : [props.payload]).filter(isObject)
    const method = props.message.name
    if (method === 'textDocument/documentHighlight') {
        const uri = requestUri.value ?? ''
        return (results as lsp.DocumentHighlight[]).map(highlight => ({
            uri,
            range: highlight.range,
            detail: HIGHLIGHT_KINDS[highlight.kind ?? 1],
            cls: highlight.kind === 3 ? 'mark-write' : 'mark-range',
        }))
    }
    if (method === 'workspace/symbol') {
        return (results as (lsp.SymbolInformation | lsp.WorkspaceSymbol)[]).map(symbol => ({
            uri: symbol.location.uri,
            range: 'range' in symbol.location ? symbol.location.range : undefined,
            label: symbol.name,
            detail: [SYMBOL_KINDS[symbol.kind], symbol.containerName].filter(Boolean).join(' · '),
            cls: 'mark-range',
        }))
    }
    // Location | Location[] | LocationLink[]
    return (results as (lsp.Location | lsp.LocationLink)[]).map(location => 'targetUri' in location
        ? { uri: location.targetUri, range: location.targetSelectionRange, cls: 'mark-range' }
        : { uri: location.uri, range: location.range, cls: 'mark-range' })
}

// Leading indentation is dropped from snippets to keep them compact.
function trimIndent(lines: SourceLine[]): SourceLine[] {
    return lines.map((line, index) => {
        if (index > 0 || !line.segments.length) {
            return line
        }
        const [first, ...rest] = line.segments
        return { ...line, segments: [{ ...first, text: first?.text.trimStart() ?? '' }, ...rest] }
    })
}

const items = computed<Item[]>(() => {
    const texts = new Map<string, string | null>()
    return toItems().map((item) => {
        if (!texts.has(item.uri)) {
            texts.set(item.uri, getDocumentTextAt(props.message, item.uri))
        }
        const text = texts.get(item.uri)
        if (text === null || text === undefined || !item.range) {
            return item
        }
        const firstLine: lsp.Range = item.range.start.line === item.range.end.line
            ? item.range
            : { start: item.range.start, end: { line: item.range.start.line, character: Number.MAX_SAFE_INTEGER } }
        return { ...item, snippet: trimIndent(buildSourceLines(text, [{ range: firstLine, cls: item.cls }], 0, 1)) }
    })
})

const groups = computed(() => {
    const byUri = new Map<string, Item[]>()
    for (const item of items.value) {
        byUri.set(item.uri, [...byUri.get(item.uri) ?? [], item])
    }
    return [...byUri].map(([uri, groupItems]) => ({ uri, items: groupItems }))
})
</script>

<style lang="scss" scoped>
.location {
  display: flex;
  flex-wrap: wrap;
  gap: 0 10px;
  align-items: baseline;
  padding: 2px 12px 2px 24px;
}

.position {
  flex: none;
  min-width: 64px;
}

.label {
  font-weight: 500;
}

.snippet {
  flex: 1 1 200px;
  min-width: 0;
}
</style>
