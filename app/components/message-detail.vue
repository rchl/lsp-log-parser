<template>
    <aside class="message-detail">
        <header class="detail-header">
            <div class="detail-title">
                <span class="kind-badge">{{ kind }}</span>
                <span class="detail-method">{{ message.name || '(no method)' }}</span>
                <span
                    v-if="message.requestId !== undefined"
                    class="request-id"
                >#{{ message.requestId }}</span>
                <v-spacer />
                <v-btn
                    v-tooltip="'Close (Esc)'"
                    icon="mdi-close"
                    size="x-small"
                    variant="text"
                    @click="emit('close')"
                />
            </div>
            <div class="detail-meta">
                <span v-if="message.type !== 'info'">{{ message.toServer ? 'Client → Server' : 'Server → Client' }}</span>
                <span v-if="message.serverName">
                    <span
                        class="swatch"
                        :style="{ background: uiModel.getSessionColor(message.serverName) }"
                    />{{ message.serverName }}
                </span>
                <span v-if="message.time">{{ message.time }}</span>
                <span v-if="message.timeLatency !== undefined">{{ message.timeLatency }} ms</span>
                <a
                    v-if="pairMessage"
                    class="pair-link"
                    @click="emit('select', pairMessage)"
                >{{ kind === 'REQ' ? '↓ response' : '↑ request' }}</a>
            </div>
        </header>

        <message-payload
            :key="message.id"
            class="detail-payload"
            :message="message"
        />
    </aside>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { type Message } from '~/models/log-model'
import { useUiModel } from '~/models/ui-model'
import messagePayload from '~/components/message-payload.vue'

const props = defineProps<{
    message: Message
}>()

const emit = defineEmits<{
    close: []
    select: [message: Message]
}>()

const uiModel = useUiModel()

const kind = computed(() => uiModel.getMessageKind(props.message))
const pairMessage = computed(() => uiModel.findPairMessage(props.message))
</script>

<style lang="scss" scoped>
.message-detail {
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: rgb(var(--v-theme-surface));
}

.detail-header {
  padding: 8px 8px 6px 12px;
  border-bottom: 1px solid rgb(var(--v-theme-row-border));
}

.detail-title {
  display: flex;
  gap: 8px;
  align-items: center;
  min-width: 0;
}

.detail-method {
  overflow: hidden;
  font-size: 14px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kind-badge {
  padding: 1px 5px;
  border-radius: 3px;
  background: rgb(var(--v-theme-badge));
  color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 600;
}

.request-id {
  color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-family: var(--font-mono);
  font-size: 12px;
}

.detail-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
  margin-top: 2px;
  color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-size: 12px;
  white-space: nowrap;
}

.swatch {
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 5px;
  border-radius: 2px;
}

.pair-link {
  color: rgb(var(--v-theme-primary));
  cursor: pointer;
}

.detail-payload {
  flex: 1;
  min-height: 0;
}
</style>
