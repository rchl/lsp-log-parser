<template>
    <div class="fmt">
        <div class="fmt-header">
            <span class="title">{{ title || 'Progress' }}</span>
            <span>token <span class="fmt-mono">{{ JSON.stringify(token) }}</span></span>
            <span :class="finished ? '' : 'severity-warning'">{{ finished ? 'finished' : 'not finished in the log' }}</span>
        </div>
        <table class="fmt-table">
            <thead>
                <tr><th>Time</th><th>Step</th><th>Message</th><th>Progress</th></tr>
            </thead>
            <tbody>
                <tr
                    v-for="step in steps"
                    :key="step.message.id"
                    class="fmt-row-clickable"
                    :class="{ 'fmt-row-active': step.message.id === message.id }"
                    @click="uiModel.selectMessage(step.message)"
                >
                    <td class="fmt-mono fmt-muted text-no-wrap">
                        {{ step.message.time }}
                    </td>
                    <td>
                        <span class="fmt-badge">{{ step.kind }}</span>
                    </td>
                    <td>{{ step.text }}</td>
                    <td class="progress-cell">
                        <div
                            v-if="step.percentage !== undefined"
                            class="progress-bar"
                        >
                            <div
                                class="progress-fill"
                                :style="{ width: `${Math.min(step.percentage, 100)}%` }"
                            />
                        </div>
                        <span
                            v-if="step.percentage !== undefined"
                            class="fmt-muted fmt-mono"
                        >{{ step.percentage }}%</span>
                    </td>
                </tr>
            </tbody>
        </table>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import { parsePayload } from '~/models/document-model'
import { type Message, useLogModel } from '~/models/log-model'
import { isObject } from '~/models/lsp-format'
import { useUiModel } from '~/models/ui-model'

const props = defineProps<{
    message: Message
    payload: unknown
}>()

type Step = { message: Message; kind: string; text: string; percentage?: number }

const logModel = useLogModel()
const uiModel = useUiModel()

const CREATE = 'window/workDoneProgress/create'

// Both $/progress and window/workDoneProgress/create carry the token.
const token = computed(() => (props.payload as { token?: lsp.ProgressToken }).token)

const steps = computed<Step[]>(() => {
    const result: Step[] = []
    for (const line of logModel.parsedLines.value) {
        if (line.serverName !== props.message.serverName || (line.name !== '$/progress' && line.name !== CREATE)) {
            continue
        }
        const params = parsePayload(line.payload) as { token?: lsp.ProgressToken; value?: unknown } | undefined
        if (!params || params.token !== token.value) {
            continue
        }
        if (line.name === CREATE) {
            // Skip the client's response to the create request.
            if (uiModel.getMessageKind(line) === 'REQ') {
                result.push({ message: line, kind: 'create', text: '' })
            }
            continue
        }
        const value = isObject(params.value) ? params.value as { kind?: string; title?: string; message?: string; percentage?: number } : undefined
        const text = [value?.kind === 'begin' ? value.title : '', value?.message].filter(Boolean).join(': ')
        result.push({
            message: line,
            kind: value?.kind ?? 'value',
            text: text || (value ? '' : JSON.stringify(params.value)),
            percentage: value?.percentage,
        })
    }
    return result
})

const title = computed(() => steps.value.find(step => step.kind === 'begin')?.text.split(':')[0])
const finished = computed(() => steps.value.some(step => step.kind === 'end'))
</script>

<style lang="scss" scoped>
.title {
  color: rgb(var(--v-theme-on-surface));
  font-weight: 600;
}

.progress-cell {
  display: flex;
  gap: 6px;
  align-items: center;
  min-width: 110px;
}

.progress-bar {
  overflow: hidden;
  flex: 1;
  height: 5px;
  border-radius: 3px;
  background: rgb(var(--v-theme-badge));
}

.progress-fill {
  height: 100%;
  background: rgb(var(--v-theme-primary));
}
</style>
