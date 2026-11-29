<template>
    <div class="fmt">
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
        <section
            v-if="params.initializationOptions !== undefined"
            class="fmt-section mt-2"
        >
            <div class="fmt-section-title">
                Initialization options
            </div>
            <json-view
                class="fmt-pad"
                :data="params.initializationOptions"
                :deep="3"
            />
        </section>
        <section class="fmt-section">
            <div class="fmt-section-title">
                Client capabilities
            </div>
            <json-view
                class="fmt-pad"
                :data="params.capabilities"
                :deep="1"
            />
        </section>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import JsonView from './shared/json-view.vue'
import type { Message } from '~/models/log-model'

const props = defineProps<{
    message: Message
    payload: unknown
}>()

const params = computed(() => props.payload as lsp.InitializeParams)

const fields = computed(() => {
    const { clientInfo, processId, rootUri, rootPath, workspaceFolders, locale, trace } = params.value
    const result: [string, string][] = []
    if (clientInfo) {
        result.push(['Client', `${clientInfo.name}${clientInfo.version ? ` ${clientInfo.version}` : ''}`])
    }
    if (processId !== undefined) {
        result.push(['Process ID', String(processId)])
    }
    if (rootUri) {
        result.push(['Root URI', rootUri])
    } else if (rootPath) {
        result.push(['Root path', rootPath])
    }
    if (workspaceFolders?.length) {
        result.push(['Workspace folders', workspaceFolders.map(folder => `${folder.name}: ${folder.uri}`).join('\n')])
    }
    if (locale) {
        result.push(['Locale', locale])
    }
    if (trace) {
        result.push(['Trace', trace])
    }
    return result
})
</script>
