<template>
    <div class="fmt fmt-pad">
        <template v-if="request">
            <div>
                Cancels
                <span
                    class="fmt-link"
                    @click="uiModel.selectMessage(request)"
                >{{ request.name }} #{{ request.requestId }}</span>
                <span
                    v-if="request.time"
                    class="fmt-muted"
                > sent at {{ request.time }}</span>
            </div>
            <div class="mt-1">
                <template v-if="!response">
                    <span class="fmt-muted">No response in the log.</span>
                </template>
                <template v-else>
                    <span
                        class="fmt-link"
                        @click="uiModel.selectMessage(response)"
                    >Response</span>{{ " " }}
                    <span :class="response.isError ? 'severity-error' : ''">
                        {{ responseSummary }}
                    </span>
                </template>
            </div>
        </template>
        <div
            v-else
            class="fmt-muted"
        >
            Cancels request #{{ requestId }}, which is not in the log.
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { parsePayload } from '~/models/document-model'
import { type Message, useLogModel } from '~/models/log-model'
import { isObject } from '~/models/lsp-format'
import { useUiModel } from '~/models/ui-model'

const props = defineProps<{
    message: Message
    payload: unknown
}>()

const ERROR_CODES: Record<number, string> = { [-32800]: 'RequestCancelled', [-32801]: 'ContentModified', [-32802]: 'ServerCancelled' }

const logModel = useLogModel()
const uiModel = useUiModel()

const requestId = computed(() => (props.payload as { id?: number | string }).id)

// The cancelled request was sent in the same direction as the cancel notification.
const request = computed(() => {
    const lines = logModel.parsedLines.value
    for (let index = lines.indexOf(props.message) - 1; index >= 0; index--) {
        const line = lines[index]
        if (line && line.serverName === props.message.serverName && line.toServer === props.message.toServer
            && line.type === 'reqres' && String(line.requestId) === String(requestId.value) && uiModel.getMessageKind(line) === 'REQ') {
            return line
        }
    }
    return undefined
})

const response = computed(() => {
    const target = request.value
    if (!target?.pairKey) {
        return undefined
    }
    const lines = logModel.parsedLines.value
    return lines.slice(lines.indexOf(target) + 1).find(line => line.pairKey === target.pairKey && line.type === 'reqres' && uiModel.getMessageKind(line) !== 'REQ')
})

const responseSummary = computed(() => {
    const payload = response.value ? parsePayload(response.value.payload) : undefined
    if (response.value?.isError && isObject(payload)) {
        const code = typeof payload.code === 'number' ? payload.code : undefined
        return `failed with ${code !== undefined ? ERROR_CODES[code] ?? code : 'an error'}${payload.message ? `: ${String(payload.message)}` : ''}`
    }
    return 'returned a result (the cancellation was too late or ignored)'
})
</script>
