<template>
    <diff-lines
        v-if="diff"
        :lines="diff"
    />
    <template v-else>
        <div class="fmt-notice">
            The document content is unknown (no <code>didOpen</code> in the log), so the edits are listed as they are.
        </div>
        <table class="fmt-table">
            <thead>
                <tr><th>Range</th><th>New text</th></tr>
            </thead>
            <tbody>
                <tr
                    v-for="(edit, index) in edits"
                    :key="index"
                >
                    <td class="fmt-mono text-no-wrap">
                        {{ formatRange(edit.range) }}
                    </td>
                    <td class="fmt-pre">
                        {{ JSON.stringify(edit.newText) }}
                    </td>
                </tr>
            </tbody>
        </table>
    </template>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import { TextDocument } from 'vscode-languageserver-textdocument'
import DiffLines from './diff-lines.vue'
import { formatRange } from '~/models/lsp-format'
import { buildEditDiff } from '~/models/text-diff'

const props = defineProps<{
    // Document content the edits apply to (null when unknown).
    text: string | null
    edits: lsp.TextEdit[]
}>()

const diff = computed(() => {
    if (props.text === null) {
        return null
    }
    const document = TextDocument.create('', '', 0, props.text)
    return buildEditDiff(props.text, props.edits.map(edit => ({
        start: document.offsetAt(edit.range.start),
        end: document.offsetAt(edit.range.end),
        text: edit.newText,
    }))).lines
})
</script>
