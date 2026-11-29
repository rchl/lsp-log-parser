<template>
    <div class="fmt">
        <div class="fmt-header">
            <span>{{ isUnregister ? 'Unregisters' : 'Registers' }} {{ registrations.length }} {{ registrations.length === 1 ? 'capability' : 'capabilities' }}</span>
        </div>
        <section
            v-for="registration in registrations"
            :key="registration.id"
            class="registration"
        >
            <div class="fmt-section-title">
                <span class="fmt-mono">{{ registration.method }}</span>
                <span class="fmt-muted fmt-mono">{{ registration.id }}</span>
            </div>
            <table
                v-if="getOptionRows(registration).length"
                class="fmt-table"
            >
                <tbody>
                    <tr
                        v-for="[key, value] in getOptionRows(registration)"
                        :key="key"
                    >
                        <td class="fmt-muted text-no-wrap">
                            {{ key }}
                        </td>
                        <td>
                            <span
                                v-if="typeof value === 'string'"
                                class="fmt-pre"
                            >{{ value }}</span>
                            <json-view
                                v-else
                                :data="value"
                                :deep="1"
                            />
                        </td>
                    </tr>
                </tbody>
            </table>
        </section>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import JsonView from './shared/json-view.vue'
import type { Message } from '~/models/log-model'
import { isObject } from '~/models/lsp-format'

const props = defineProps<{
    message: Message
    payload: unknown
}>()

const isUnregister = computed(() => props.message.name === 'client/unregisterCapability')
const registrations = computed<lsp.Registration[]>(() => {
    const params = props.payload as Partial<lsp.RegistrationParams> & { unregisterations?: lsp.Unregistration[]; unregistrations?: lsp.Unregistration[] }
    // The spec misspells it as `unregisterations`.
    return params.registrations ?? params.unregisterations ?? params.unregistrations ?? []
})

function formatFilter(filter: unknown): string {
    if (typeof filter === 'string') {
        return filter
    }
    if (!isObject(filter)) {
        return JSON.stringify(filter)
    }
    const parts = [filter.language, filter.scheme, filter.pattern, filter.notebook].filter(Boolean).map(String)
    return parts.join(' · ') || JSON.stringify(filter)
}

function formatGlob(glob: unknown): string {
    if (typeof glob === 'string') {
        return glob
    }
    if (isObject(glob)) {
        const base = isObject(glob.baseUri) ? String(glob.baseUri.uri) : String(glob.baseUri ?? '')
        return `${base}/${String(glob.pattern)}`
    }
    return JSON.stringify(glob)
}

// Common options are summarized, anything else is shown as JSON.
function getOptionRows(registration: lsp.Registration): [string, unknown][] {
    if (!isObject(registration.registerOptions)) {
        return []
    }
    return Object.entries(registration.registerOptions).map(([key, value]): [string, unknown] => {
        if (key === 'documentSelector' && Array.isArray(value)) {
            return ['documents', value.map(formatFilter).join('\n')]
        }
        if ((key === 'triggerCharacters' || key === 'retriggerCharacters' || key === 'allCommitCharacters') && Array.isArray(value)) {
            return [key, value.map(character => JSON.stringify(character)).join(' ')]
        }
        if (key === 'watchers' && Array.isArray(value)) {
            return ['watchers', value.map(watcher => isObject(watcher) ? formatGlob(watcher.globPattern) : JSON.stringify(watcher)).join('\n')]
        }
        return [key, value]
    })
}
</script>

<style lang="scss" scoped>
.registration {
  margin-bottom: 8px;
}
</style>
