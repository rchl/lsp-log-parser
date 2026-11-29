<template>
    <div class="fmt">
        <div
            v-if="result.serverInfo"
            class="fmt-header"
        >
            <span class="server-name">{{ result.serverInfo.name }}</span>
            <span v-if="result.serverInfo.version">{{ result.serverInfo.version }}</span>
        </div>
        <table class="fmt-table">
            <thead>
                <tr><th /><th>Capability</th><th>Details</th></tr>
            </thead>
            <tbody>
                <tr
                    v-for="row in rows"
                    :key="row.key"
                    :class="{ unsupported: !row.enabled }"
                >
                    <td class="check-cell">
                        <v-icon
                            :icon="row.enabled ? 'mdi-check' : 'mdi-minus'"
                            :class="row.enabled ? 'severity-info' : 'fmt-muted'"
                            size="14"
                        />
                    </td>
                    <td
                        class="text-no-wrap"
                        :title="row.key"
                    >
                        {{ row.label }}
                    </td>
                    <td class="fmt-muted">
                        {{ row.details }}
                    </td>
                </tr>
            </tbody>
        </table>
        <section
            v-for="[key, value] in otherCapabilities"
            :key="key"
            class="fmt-section mt-2"
        >
            <div class="fmt-section-title">
                {{ key }}
            </div>
            <json-view
                class="fmt-pad"
                :data="value"
                :deep="2"
            />
        </section>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import JsonView from './shared/json-view.vue'
import type { Message } from '~/models/log-model'
import { isObject, TEXT_DOCUMENT_SYNC_KINDS } from '~/models/lsp-format'

const props = defineProps<{
    message: Message
    payload: unknown
}>()

// Capability values are loosely typed (boolean | options object); these read them safely.
type Options = Record<string, unknown>
type Describe = (value: Options) => string

function list(value: unknown): unknown[] {
    return Array.isArray(value) ? value : []
}

function quoted(values: unknown[]): string {
    return values.map(character => JSON.stringify(character)).join(' ')
}

function triggers(value: Options): string {
    const characters = [...list(value.triggerCharacters), ...list(value.retriggerCharacters)]
    return characters.length ? `triggers: ${quoted(characters)}` : ''
}

function flags(value: Options, names: string[]): string {
    return names.filter(name => value[name]).join(', ')
}

function join(...parts: (string | undefined | false)[]): string {
    return parts.filter(Boolean).join(' · ')
}

function describeSync(value: Options): string {
    const parts = [TEXT_DOCUMENT_SYNC_KINDS[Number(value.change ?? 0)]]
    if (value.openClose) {
        parts.push('open/close')
    }
    if (value.save) {
        parts.push(isObject(value.save) && value.save.includeText ? 'save (with text)' : 'save')
    }
    if (value.willSave) {
        parts.push('willSave')
    }
    if (value.willSaveWaitUntil) {
        parts.push('willSaveWaitUntil')
    }
    return parts.join(', ')
}

function describeSemanticTokens(value: Options): string {
    const legend = isObject(value.legend) ? value.legend : undefined
    return join(
        Boolean(value.full) && (isObject(value.full) && value.full.delta ? 'full (delta)' : 'full'),
        Boolean(value.range) && 'range',
        legend && `${list(legend.tokenTypes).length} types, ${list(legend.tokenModifiers).length} modifiers`,
    )
}

const CAPABILITIES: [string, string, Describe?][] = [
    ['positionEncoding', 'Position encoding'],
    ['textDocumentSync', 'Document sync', describeSync],
    ['hoverProvider', 'Hover'],
    ['completionProvider', 'Completion', value => join(triggers(value), flags(value, ['resolveProvider']))],
    ['signatureHelpProvider', 'Signature help', triggers],
    ['declarationProvider', 'Go to declaration'],
    ['definitionProvider', 'Go to definition'],
    ['typeDefinitionProvider', 'Go to type definition'],
    ['implementationProvider', 'Go to implementation'],
    ['referencesProvider', 'Find references'],
    ['documentHighlightProvider', 'Document highlight'],
    ['documentSymbolProvider', 'Document symbols'],
    ['workspaceSymbolProvider', 'Workspace symbols', value => flags(value, ['resolveProvider'])],
    ['codeActionProvider', 'Code actions', value => join(list(value.codeActionKinds).join(', '), flags(value, ['resolveProvider']))],
    ['codeLensProvider', 'Code lens', value => flags(value, ['resolveProvider'])],
    ['documentLinkProvider', 'Document links', value => flags(value, ['resolveProvider'])],
    ['colorProvider', 'Document color'],
    ['documentFormattingProvider', 'Formatting'],
    ['documentRangeFormattingProvider', 'Range formatting', value => flags(value, ['rangesSupport'])],
    ['documentOnTypeFormattingProvider', 'On-type formatting', value => `triggers: ${quoted([value.firstTriggerCharacter, ...list(value.moreTriggerCharacter)])}`],
    ['renameProvider', 'Rename', value => flags(value, ['prepareProvider'])],
    ['foldingRangeProvider', 'Folding ranges'],
    ['selectionRangeProvider', 'Selection ranges'],
    ['executeCommandProvider', 'Execute command', value => `${list(value.commands).length} commands`],
    ['callHierarchyProvider', 'Call hierarchy'],
    ['typeHierarchyProvider', 'Type hierarchy'],
    ['linkedEditingRangeProvider', 'Linked editing'],
    ['semanticTokensProvider', 'Semantic tokens', describeSemanticTokens],
    ['monikerProvider', 'Monikers'],
    ['inlineValueProvider', 'Inline values'],
    ['inlayHintProvider', 'Inlay hints', value => flags(value, ['resolveProvider'])],
    ['diagnosticProvider', 'Pull diagnostics', value => join(typeof value.identifier === 'string' && value.identifier, flags(value, ['interFileDependencies', 'workspaceDiagnostics']))],
    ['inlineCompletionProvider', 'Inline completion'],
    ['workspace', 'Workspace', value => join(
        isObject(value.workspaceFolders) && Boolean(value.workspaceFolders.supported) && 'workspace folders',
        isObject(value.fileOperations) && `file operations: ${Object.keys(value.fileOperations).join(', ')}`,
    )],
]

const result = computed(() => props.payload as lsp.InitializeResult)

const rows = computed(() => {
    const capabilities = (result.value.capabilities ?? {}) as Record<string, unknown>
    return CAPABILITIES.map(([key, label, describe]) => {
        const value = capabilities[key]
        const enabled = value !== undefined && value !== false && value !== null
        let details = ''
        if (enabled) {
            // A plain value (e.g. `true`, a sync kind number or an encoding) has no options to describe.
            if (isObject(value) && describe) {
                details = describe(value)
            } else if (typeof value === 'number' && key === 'textDocumentSync') {
                details = TEXT_DOCUMENT_SYNC_KINDS[value] ?? String(value)
            } else if (typeof value === 'string') {
                details = value
            }
        }
        return { key, label, enabled, details }
    })
})

const otherCapabilities = computed(() => {
    const known = new Set(CAPABILITIES.map(([key]) => key))
    return Object.entries(result.value.capabilities ?? {}).filter(([key]) => !known.has(key))
})
</script>

<style lang="scss" scoped>
.server-name {
  color: rgb(var(--v-theme-on-surface));
  font-weight: 600;
}

.check-cell {
  width: 24px;
}

.unsupported td {
  opacity: 0.55;
}
</style>
