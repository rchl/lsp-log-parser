<template>
    <div>
        <div
            v-if="!entries.length"
            class="fmt-empty"
        >
            The edit doesn't change anything.
        </div>
        <section
            v-for="(entry, index) in entries"
            :key="index"
            class="fmt-section"
        >
            <div class="fmt-section-title">
                <template v-if="entry.kind === 'edit'">
                    <span>{{ fileName(entry.uri) }}</span>
                    <span class="fmt-muted">{{ entry.edits.length }} {{ entry.edits.length === 1 ? 'edit' : 'edits' }}</span>
                </template>
                <template v-else>
                    <span class="fmt-badge">{{ entry.kind }}</span>
                    <span>{{ fileName(entry.uri) }}</span>
                    <template v-if="entry.newUri">
                        → <span>{{ fileName(entry.newUri) }}</span>
                    </template>
                </template>
            </div>
            <div
                class="fmt-pad fmt-muted fmt-uri"
                :title="entry.uri"
            >
                {{ entry.uri }}
            </div>
            <text-edit-diff
                v-if="entry.kind === 'edit'"
                class="mt-1"
                :text="getDocumentTextAt(message, entry.uri)"
                :edits="entry.edits"
            />
        </section>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import TextEditDiff from './text-edit-diff.vue'
import { fileName, getDocumentTextAt } from '~/models/document-model'
import type { Message } from '~/models/log-model'
import { isObject } from '~/models/lsp-format'

type Entry =
    | { kind: 'edit'; uri: string; edits: lsp.TextEdit[]; newUri?: undefined }
    | { kind: 'create' | 'rename' | 'delete'; uri: string; newUri?: string }

const props = defineProps<{
    edit: lsp.WorkspaceEdit
    // The message the edit came with; documents are shown as they were at that point.
    message: Message
}>()

// Snippet edits (LSP 3.18) carry a snippet instead of plain text.
function toTextEdit(edit: unknown): lsp.TextEdit {
    const value = edit as lsp.TextEdit & { snippet?: { value: string } }
    return { range: value.range, newText: value.newText ?? value.snippet?.value ?? '' }
}

const entries = computed<Entry[]>(() => {
    const result: Entry[] = []
    for (const change of props.edit.documentChanges ?? []) {
        if ('kind' in change) {
            if (change.kind === 'rename') {
                result.push({ kind: 'rename', uri: change.oldUri, newUri: change.newUri })
            } else {
                result.push({ kind: change.kind, uri: change.uri })
            }
        } else if (isObject(change.textDocument)) {
            result.push({ kind: 'edit', uri: change.textDocument.uri, edits: change.edits.map(toTextEdit) })
        }
    }
    for (const [uri, edits] of Object.entries(props.edit.changes ?? {})) {
        result.push({ kind: 'edit', uri, edits: edits.map(toTextEdit) })
    }
    return result
})
</script>
