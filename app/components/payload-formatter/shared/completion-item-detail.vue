<template>
    <div class="completion-detail">
        <div
            v-if="item.detail"
            class="fmt-mono detail"
        >
            {{ item.detail }}
        </div>
        <markdown-view
            v-if="documentation"
            :markdown="documentation"
        />
        <table class="fmt-table">
            <tbody>
                <tr
                    v-for="[key, value] in fields"
                    :key="key"
                >
                    <td class="fmt-muted text-no-wrap">
                        {{ key }}
                    </td>
                    <td class="fmt-pre">
                        {{ value }}
                    </td>
                </tr>
            </tbody>
        </table>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import MarkdownView from './markdown-view.vue'
import { compactJson, formatRange, toMarkdown } from '~/models/lsp-format'

const props = defineProps<{
    item: lsp.CompletionItem
}>()

const INSERT_FORMATS: Record<number, string> = { 1: 'plain text', 2: 'snippet' }

const documentation = computed(() => toMarkdown(props.item.documentation))

const fields = computed(() => {
    const { item } = props
    const result: [string, string][] = []
    const textEdit = item.textEdit
    if (textEdit) {
        const range = 'range' in textEdit ? textEdit.range : textEdit.replace
        result.push(['textEdit', `${formatRange(range)} → ${JSON.stringify(textEdit.newText)}`])
    } else if (item.insertText !== undefined) {
        result.push(['insertText', JSON.stringify(item.insertText)])
    }
    if (item.insertTextFormat !== undefined) {
        result.push(['insertTextFormat', INSERT_FORMATS[item.insertTextFormat] ?? String(item.insertTextFormat)])
    }
    if (item.filterText !== undefined) {
        result.push(['filterText', item.filterText])
    }
    if (item.sortText !== undefined) {
        result.push(['sortText', item.sortText])
    }
    if (item.additionalTextEdits?.length) {
        result.push(['additionalTextEdits', item.additionalTextEdits.map(edit => `${formatRange(edit.range)} → ${JSON.stringify(edit.newText)}`).join('\n')])
    }
    if (item.commitCharacters?.length) {
        result.push(['commitCharacters', item.commitCharacters.join(' ')])
    }
    if (item.command) {
        result.push(['command', `${item.command.command} ${item.command.arguments ? compactJson(item.command.arguments) : ''}`])
    }
    if (item.data !== undefined) {
        result.push(['data', compactJson(item.data, 200)])
    }
    return result
})
</script>

<style lang="scss" scoped>
.completion-detail {
  padding: 6px 12px;
}

.detail {
  margin-bottom: 6px;
}

.fmt-table td:first-child {
  padding-left: 0;
}
</style>
