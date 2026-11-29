<template>
    <div class="fmt">
        <div
            v-if="isResponse && !request"
            class="fmt-notice"
        >
            The matching <code>workspace/configuration</code> request is not in the log.
        </div>
        <table class="fmt-table">
            <thead>
                <tr>
                    <th>Section</th>
                    <th>Scope</th>
                    <th v-if="isResponse">
                        Value
                    </th>
                </tr>
            </thead>
            <tbody>
                <tr
                    v-for="(row, index) in rows"
                    :key="index"
                >
                    <td class="fmt-mono text-no-wrap">
                        {{ row.section ?? '(all)' }}
                    </td>
                    <td
                        class="fmt-muted scope"
                        :title="row.scopeUri"
                    >
                        {{ row.scopeUri ? fileName(row.scopeUri) || row.scopeUri : '' }}
                    </td>
                    <td v-if="isResponse">
                        <json-view
                            :data="row.value"
                            :deep="2"
                        />
                    </td>
                </tr>
            </tbody>
        </table>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import JsonView from './shared/json-view.vue'
import { fileName, parsePayload } from '~/models/document-model'
import type { Message } from '~/models/log-model'
import { useUiModel } from '~/models/ui-model'

const props = defineProps<{
    message: Message
    payload: unknown
}>()

const uiModel = useUiModel()

// The request lists the sections; the response has the values in the same order.
const isResponse = computed(() => uiModel.getMessageKind(props.message) === 'RES')
const request = computed(() => isResponse.value ? uiModel.findRequest(props.message) : props.message)
const items = computed(() => {
    const params = request.value
        ? (request.value === props.message ? props.payload : parsePayload(request.value.payload)) as Partial<lsp.ConfigurationParams> | undefined
        : undefined
    return params?.items ?? []
})

const rows = computed(() => {
    const values = isResponse.value && Array.isArray(props.payload) ? props.payload as unknown[] : []
    const count = Math.max(items.value.length, values.length)
    return Array.from({ length: count }, (_, index) => ({
        section: items.value[index]?.section,
        scopeUri: items.value[index]?.scopeUri,
        value: values[index],
    }))
})
</script>

<style lang="scss" scoped>
.scope {
  overflow: hidden;
  max-width: 160px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
