<template>
    <div class="fmt">
        <div
            v-if="label"
            class="fmt-header"
        >
            <span>{{ label }}</span>
        </div>
        <workspace-edit-view
            :edit="edit"
            :message="message"
        />
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import WorkspaceEditView from './shared/workspace-edit-view.vue'
import type { Message } from '~/models/log-model'

const props = defineProps<{
    message: Message
    payload: unknown
}>()

// workspace/applyEdit wraps the edit with a label; textDocument/rename returns the edit directly.
const isApplyEdit = computed(() => props.message.name === 'workspace/applyEdit')
const edit = computed(() => (isApplyEdit.value ? (props.payload as lsp.ApplyWorkspaceEditParams).edit : props.payload) as lsp.WorkspaceEdit)
const label = computed(() => isApplyEdit.value ? (props.payload as lsp.ApplyWorkspaceEditParams).label : undefined)
</script>
