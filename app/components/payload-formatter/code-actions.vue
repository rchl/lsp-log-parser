<template>
    <div class="fmt">
        <div class="fmt-header">
            <span>{{ actions.length }} {{ actions.length === 1 ? 'action' : 'actions' }}</span>
        </div>
        <div
            v-if="!actions.length"
            class="fmt-empty"
        >
            No code actions.
        </div>
        <section
            v-for="(action, index) in actions"
            :key="index"
            class="code-action"
        >
            <div class="fmt-section-title">
                <v-icon
                    v-if="action.isPreferred"
                    v-tooltip="'Preferred'"
                    icon="mdi-star"
                    size="14"
                    color="amber"
                />
                <span>{{ action.title }}</span>
                <span
                    v-if="action.kind"
                    class="fmt-badge"
                >{{ action.kind }}</span>
                <span
                    v-if="action.isCommandOnly"
                    class="fmt-badge"
                >command</span>
            </div>
            <div class="fmt-pad action-details">
                <div
                    v-if="action.disabledReason"
                    class="severity-warning"
                >
                    Disabled: {{ action.disabledReason }}
                </div>
                <div
                    v-for="(diagnostic, diagnosticIndex) in action.diagnostics"
                    :key="diagnosticIndex"
                    class="fmt-muted"
                >
                    Fixes: {{ diagnostic.message }}
                </div>
                <div v-if="action.command">
                    <span class="fmt-muted">Command:</span>{{ " " }}
                    <span class="fmt-mono">{{ action.command.command }}</span>
                    <template v-if="action.command.arguments?.length">
                        {{ " " }}<span class="fmt-muted fmt-mono">{{ compactJson(action.command.arguments) }}</span>
                    </template>
                </div>
                <div
                    v-if="action.needsResolve"
                    class="fmt-muted"
                >
                    Edit is computed on <span class="fmt-mono">codeAction/resolve</span>.
                </div>
            </div>
            <details
                v-if="action.edit"
                class="action-edit"
                :open="actions.length === 1"
            >
                <summary class="fmt-pad fmt-link">
                    Edit
                </summary>
                <workspace-edit-view
                    :edit="action.edit"
                    :message="message"
                />
            </details>
        </section>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import WorkspaceEditView from './shared/workspace-edit-view.vue'
import type { Message } from '~/models/log-model'
import { compactJson } from '~/models/lsp-format'

const props = defineProps<{
    message: Message
    payload: unknown
}>()

type ActionView = {
    title: string;
    kind?: string;
    isPreferred?: boolean;
    isCommandOnly: boolean;
    disabledReason?: string;
    diagnostics: lsp.Diagnostic[];
    command?: lsp.Command;
    edit?: lsp.WorkspaceEdit;
    needsResolve: boolean;
}

const actions = computed<ActionView[]>(() => {
    const items = (Array.isArray(props.payload) ? props.payload : [props.payload]) as (lsp.Command | lsp.CodeAction)[]
    return items.map((item) => {
        // A bare Command has a string `command`; a CodeAction may have a Command object in it.
        if (typeof item.command === 'string') {
            const command = item as lsp.Command
            return { title: command.title, isCommandOnly: true, diagnostics: [], command, needsResolve: false }
        }
        const action = item as lsp.CodeAction
        return {
            title: action.title,
            kind: action.kind,
            isPreferred: action.isPreferred,
            isCommandOnly: false,
            disabledReason: action.disabled?.reason,
            diagnostics: action.diagnostics ?? [],
            command: action.command,
            edit: action.edit,
            needsResolve: !action.edit && !action.command && action.data !== undefined,
        }
    })
})
</script>

<style lang="scss" scoped>
.code-action {
  padding-bottom: 6px;
  border-bottom: 1px solid rgb(var(--v-theme-row-border));
}

.action-details > div {
  margin-bottom: 2px;
}

.action-edit summary {
  margin: 2px 0 4px;
  cursor: pointer;
  user-select: none;
}
</style>
