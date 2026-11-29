<template>
    <div class="fmt">
        <div class="log-message fmt-pad">
            <v-icon
                :class="severity?.cls ?? 'severity-hint'"
                :icon="severity?.icon ?? 'mdi-console-line'"
                size="16"
            />
            <div>
                <div class="fmt-muted">
                    {{ severity?.name ?? 'Log' }}
                </div>
                <div class="fmt-pre">
                    {{ text }}
                </div>
                <div
                    v-if="actions.length"
                    class="actions"
                >
                    <span
                        v-for="action in actions"
                        :key="action"
                        class="fmt-badge"
                    >{{ action }}</span>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import type { Message } from '~/models/log-model'
import { SEVERITIES } from '~/models/lsp-format'

const props = defineProps<{
    message: Message
    payload: unknown
}>()

const params = computed(() => props.payload as Partial<lsp.ShowMessageRequestParams> | string)
const text = computed(() => typeof params.value === 'string' ? params.value : params.value.message ?? '')
// MessageType uses the same numbering as DiagnosticSeverity except for 4 (Log).
const severity = computed(() => {
    const type = typeof params.value === 'string' ? undefined : params.value.type
    return type !== undefined && type < 4 ? SEVERITIES[type] : undefined
})
const actions = computed(() => typeof params.value === 'string' ? [] : (params.value.actions ?? []).map(action => action.title))
</script>

<style lang="scss" scoped>
.log-message {
  display: flex;
  gap: 8px;
}

.actions {
  display: flex;
  gap: 4px;
  margin-top: 6px;
}
</style>
