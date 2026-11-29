<template>
    <div class="fmt">
        <div class="fmt-header">
            <span>{{ rows.length }} {{ rows.length === 1 ? 'symbol' : 'symbols' }}</span>
        </div>
        <div
            v-if="!rows.length"
            class="fmt-empty"
        >
            No symbols.
        </div>
        <div
            v-for="(row, index) in rows"
            :key="index"
            class="symbol"
            :style="{ paddingLeft: `${12 + row.depth * 16}px` }"
        >
            <span class="fmt-badge kind">{{ SYMBOL_KINDS[row.symbol.kind] ?? row.symbol.kind }}</span>
            <span :class="{ deprecated: row.deprecated }">{{ row.symbol.name }}</span>
            <span
                v-if="row.detail"
                class="fmt-muted detail"
            >{{ row.detail }}</span>
            <span class="fmt-muted fmt-mono range">{{ row.lines }}</span>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import type { Message } from '~/models/log-model'
import { SYMBOL_KINDS } from '~/models/lsp-format'

const props = defineProps<{
    message: Message
    payload: unknown
}>()

type Row = {
    symbol: lsp.DocumentSymbol | lsp.SymbolInformation;
    depth: number;
    detail?: string;
    lines: string;
    deprecated: boolean;
}

function lineSpan(range: lsp.Range): string {
    return range.start.line === range.end.line ? `L${range.start.line + 1}` : `L${range.start.line + 1}–${range.end.line + 1}`
}

const rows = computed<Row[]>(() => {
    const symbols = Array.isArray(props.payload) ? props.payload as (lsp.DocumentSymbol | lsp.SymbolInformation)[] : []
    const result: Row[] = []
    const visit = (symbol: lsp.DocumentSymbol | lsp.SymbolInformation, depth: number) => {
        const deprecated = Boolean(symbol.deprecated || symbol.tags?.includes(1))
        if ('location' in symbol) {
            // Flat SymbolInformation (no hierarchy).
            result.push({ symbol, depth, detail: symbol.containerName, lines: lineSpan(symbol.location.range), deprecated })
            return
        }
        result.push({ symbol, depth, detail: symbol.detail, lines: lineSpan(symbol.range), deprecated })
        for (const child of symbol.children ?? []) {
            visit(child, depth + 1)
        }
    }
    symbols.forEach(symbol => visit(symbol, 0))
    return result
})
</script>

<style lang="scss" scoped>
.symbol {
  display: flex;
  gap: 8px;
  align-items: baseline;
  padding: 2px 12px;
  white-space: nowrap;
}

.kind {
  flex: none;
  min-width: 70px;
  text-align: center;
}

.detail {
  overflow: hidden;
  min-width: 0;
  text-overflow: ellipsis;
}

.range {
  margin-left: auto;
}

.deprecated {
  text-decoration: line-through;
}
</style>
