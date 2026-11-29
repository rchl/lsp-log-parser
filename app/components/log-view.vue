<template>
    <div class="log-view">
        <timeline-panel />
        <div class="log-body">
            <div class="log-list-column">
                <v-virtual-scroll
                    ref="scroller"
                    class="log-list"
                    :items="uiModel.filteredLines.value"
                    :item-height="ROW_HEIGHT"
                    item-key="id"
                    height="100%"
                    @scroll.passive="onScroll"
                    @mouseleave="uiModel.hoveredPairKey.value = ''"
                >
                    <template #default="{ item: line }">
                        <div
                            class="log-row"
                            :class="getRowClass(line)"
                            @click="select(line)"
                            @mouseenter="uiModel.hoveredPairKey.value = line.pairKey ?? ''"
                        >
                            <span class="col-time">{{ line.time }}</span>
                            <span
                                class="col-latency"
                                :class="{ 'latency-slow': (line.timeLatency ?? 0) >= SLOW_LATENCY_MS }"
                            >{{ line.timeLatency !== undefined ? `${line.timeLatency}ms` : '' }}</span>
                            <span
                                class="col-dir"
                                :title="line.toServer ? 'Client → Server' : 'Server → Client'"
                            >{{ getDirectionGlyph(line) }}</span>
                            <span class="col-kind">{{ uiModel.getMessageKind(line) }}</span>
                            <span class="col-server">
                                <span
                                    v-if="line.serverName"
                                    class="swatch"
                                    :style="{ background: uiModel.getSessionColor(line.serverName) }"
                                />{{ line.serverName }}
                            </span>
                            <span class="col-method">
                                <span
                                    v-if="line.serverName"
                                    class="swatch swatch-inline"
                                    :style="{ background: uiModel.getSessionColor(line.serverName) }"
                                />{{ line.name }}<span
                                    v-if="line.requestId !== undefined"
                                    class="request-id"
                                >#{{ line.requestId }}</span>
                            </span>
                            <span class="col-preview">{{ getPreview(line) }}</span>
                            <button
                                v-if="line.pairKey && line.type === 'reqres'"
                                class="jump-button"
                                @click.stop="jumpToPair(line)"
                            >
                                {{ uiModel.getMessageKind(line) === 'REQ' ? 'response ↓' : 'request ↑' }}
                            </button>
                        </div>
                    </template>
                </v-virtual-scroll>

                <div class="log-footer">
                    <span>
                        {{ uiModel.filteredLines.value.length }}
                        <template v-if="uiModel.filteredLines.value.length !== logModel.parsedLines.value.length">
                            / {{ logModel.parsedLines.value.length }}
                        </template>
                        messages
                    </span>
                    <span v-if="remoteModel.connected.value">
                        Limited to the latest {{ logModel.REMOTE_MESSAGE_COUNT_LIMIT }} messages
                    </span>
                    <v-spacer />
                    <span class="keyboard-hints">
                        <kbd>↑</kbd><kbd>↓</kbd> select · <kbd>[</kbd><kbd>]</kbd> request/response · <kbd>Esc</kbd> close
                    </span>
                </div>
            </div>

            <template v-if="uiModel.selectedMessage.value">
                <div
                    class="resize-handle"
                    @pointerdown="startResize"
                />
                <message-detail
                    class="detail-pane"
                    :style="{ width: `${detailWidth}px` }"
                    :message="uiModel.selectedMessage.value"
                    @select="select"
                    @close="uiModel.selectedMessageId.value = null"
                />
            </template>
        </div>
    </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import { useEventListener, useLocalStorage } from '@vueuse/core'
import type { VVirtualScroll } from 'vuetify/components'
import { getDocumentSummary } from '~/models/document-model'
import { useLogModel, type Message } from '~/models/log-model'
import { useRemoteModel } from '~/models/remote-model'
import { useUiModel } from '~/models/ui-model'
import messageDetail from '~/components/message-detail.vue'
import timelinePanel from '~/components/timeline-panel.vue'
import { useTimelineModel } from '~/models/timeline-model'

const ROW_HEIGHT = 26
const SLOW_LATENCY_MS = 500
const PREVIEW_MAX_LENGTH = 300

const logModel = useLogModel()
const uiModel = useUiModel()
const remoteModel = useRemoteModel()
const timelineModel = useTimelineModel()

const scroller = ref<VVirtualScroll | null>(null)
const isScrolledToBottom = ref(false)
const detailWidth = useLocalStorage('lsp-log-parser:detail-width', 480)

function getScrollElement(): HTMLElement | null {
    return (scroller.value?.$el as HTMLElement | undefined) ?? null
}

function updateIsScrolledToBottom() {
    const element = getScrollElement()
    if (element) {
        isScrolledToBottom.value = element.scrollTop + element.clientHeight >= element.scrollHeight - 2
    }
}

function onScroll() {
    updateIsScrolledToBottom()
}

onMounted(() => {
    void nextTick(updateIsScrolledToBottom)
})

// Keep following new messages while anchored to the bottom.
watch(() => uiModel.filteredLines.value.length, async() => {
    if (!isScrolledToBottom.value) {
        return
    }
    await nextTick()
    const element = getScrollElement()
    if (element) {
        element.scrollTop = element.scrollHeight
    }
})

function getDirectionGlyph(message: Message) {
    if (message.type === 'info') {
        return ''
    }
    return message.toServer ? '→' : '←'
}

function getPreview(message: Message) {
    const documentSummary = getDocumentSummary(message)
    if (documentSummary) {
        return documentSummary
    }
    const { payload, payloadSummary } = message
    if (payloadSummary) {
        return payloadSummary
    }
    if (payload === undefined) {
        return ''
    }
    const text = typeof payload === 'string' ? payload : JSON.stringify(payload)
    return text.length > PREVIEW_MAX_LENGTH ? `${text.slice(0, PREVIEW_MAX_LENGTH)}…` : text
}

function getRowClass(message: Message) {
    const kind = uiModel.getMessageKind(message)
    return {
        'row-client': message.toServer && message.type !== 'info',
        'row-server': !message.toServer && message.type !== 'info',
        'row-error': message.isError || kind === 'ERR',
        'row-wide': !message.payload && !message.payloadSummary,
        'row-outside': isOutsideTimeline(message),
        'row-selected': message.id === uiModel.selectedMessageId.value,
        'row-pair': Boolean(message.pairKey)
            && message.pairKey === uiModel.hoveredPairKey.value
            && message.id !== uiModel.selectedMessageId.value,
    }
}

// Messages outside of the time window shown in the timeline are dimmed.
function isOutsideTimeline(message: Message) {
    const range = timelineModel.visibleRange.value
    const time = range ? timelineModel.getMessageTime(message) : undefined
    return range !== null && time !== undefined && (time < range.start || time > range.end)
}

function scrollIntoView(message: Message) {
    const element = getScrollElement()
    const index = uiModel.filteredLines.value.indexOf(message)
    if (!element || index === -1) {
        return
    }
    const top = index * ROW_HEIGHT
    if (top < element.scrollTop) {
        element.scrollTop = top
    } else if (top + ROW_HEIGHT > element.scrollTop + element.clientHeight) {
        element.scrollTop = top + ROW_HEIGHT - element.clientHeight
    }
}

// Messages can also be selected from the detail pane (links between related messages).
watch(() => uiModel.selectedMessage.value, message => {
    if (message) {
        scrollIntoView(message)
    }
})

function select(message: Message) {
    uiModel.selectedMessageId.value = message.id
    scrollIntoView(message)
}

function selectRelative(offset: number) {
    const lines = uiModel.filteredLines.value
    if (!lines.length) {
        return
    }
    const current = uiModel.selectedMessage.value
    let index: number
    if (current) {
        index = Math.min(Math.max(lines.indexOf(current) + offset, 0), lines.length - 1)
    } else {
        index = offset > 0 ? 0 : lines.length - 1
    }
    const line = lines[index]
    if (line) {
        select(line)
    }
}

function jumpToPair(message: Message) {
    const pair = uiModel.findPairMessage(message)
    if (pair) {
        select(pair)
    }
}

useEventListener(document, 'keydown', (event: KeyboardEvent) => {
    const target = event.target as HTMLElement
    if (event.metaKey || event.ctrlKey || event.altKey) {
        return
    }
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable) {
        return
    }
    if (uiModel.logDialogVisible.value || uiModel.errorDialogVisible.value) {
        return
    }

    if (event.key === 'ArrowDown' || event.key === 'j') {
        selectRelative(1)
    } else if (event.key === 'ArrowUp' || event.key === 'k') {
        selectRelative(-1)
    } else if ((event.key === '[' || event.key === ']') && uiModel.selectedMessage.value) {
        jumpToPair(uiModel.selectedMessage.value)
    } else if (event.key === 'Escape' && uiModel.selectedMessageId.value !== null) {
        uiModel.selectedMessageId.value = null
    } else {
        return
    }
    event.preventDefault()
})

function startResize(event: PointerEvent) {
    const handle = event.target as HTMLElement
    const startX = event.clientX
    const startWidth = detailWidth.value
    handle.setPointerCapture(event.pointerId)

    const onMove = (moveEvent: PointerEvent) => {
        const maxWidth = Math.max(320, window.innerWidth - 400)
        detailWidth.value = Math.round(Math.min(Math.max(startWidth + startX - moveEvent.clientX, 280), maxWidth))
    }
    const onUp = () => {
        handle.removeEventListener('pointermove', onMove)
        handle.removeEventListener('pointerup', onUp)
    }
    handle.addEventListener('pointermove', onMove)
    handle.addEventListener('pointerup', onUp)
}
</script>

<style lang="scss" scoped>
.log-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.log-body {
  display: flex;
  flex: 1;
  min-height: 0;
}

.log-list-column {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.log-list {
  flex: 1;
  min-height: 0;
  container-type: inline-size;
  background: rgb(var(--v-theme-surface));
}

.log-row {
  position: relative;
  display: grid;
  grid-template-columns: 84px 48px 14px 32px 110px clamp(160px, 30cqw, 340px) minmax(0, 1fr);
  column-gap: 8px;
  align-items: center;
  height: 26px;
  padding: 0 10px 0 8px;
  border-bottom: 1px solid rgb(var(--v-theme-row-border));
  border-left: 3px solid transparent;
  cursor: default;
  white-space: nowrap;

  &:hover {
    background: rgb(var(--v-theme-row-hover));
  }

  &.row-client {
    border-left-color: rgb(var(--v-theme-client));
  }

  &.row-server {
    border-left-color: rgb(var(--v-theme-server));
  }

  &.row-error {
    border-left-color: rgb(var(--v-theme-error));
    background: rgb(var(--v-theme-row-error));
  }

  &.row-pair {
    background: rgb(var(--v-theme-row-pair));
  }

  &.row-outside {
    opacity: 0.45;
  }

  &.row-selected,
  &.row-selected:hover {
    background: rgb(var(--v-theme-row-selected));
  }

  &:hover .jump-button {
    visibility: visible;
  }
}

.col-time,
.col-latency,
.col-kind,
.col-preview,
.request-id {
  font-family: var(--font-mono);
}

.col-time,
.col-latency {
  color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-size: 11px;
}

.col-latency {
  text-align: right;

  &.latency-slow {
    color: rgb(var(--v-theme-error));
    font-weight: 600;
  }
}

.col-dir {
  font-weight: 700;
  text-align: center;

  .row-client & {
    color: rgb(var(--v-theme-client));
  }

  .row-server & {
    color: rgb(var(--v-theme-server));
  }
}

.col-kind {
  padding: 1px 0;
  border-radius: 3px;
  background: rgb(var(--v-theme-badge));
  color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-size: 9.5px;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-align: center;

  .row-error & {
    color: rgb(var(--v-theme-error));
  }
}

.col-server {
  overflow: hidden;
  color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-size: 11.5px;
  text-overflow: ellipsis;
}

.col-method {
  overflow: hidden;
  min-width: 0;
  font-weight: 500;
  text-overflow: ellipsis;

  .row-error & {
    color: rgb(var(--v-theme-error));
  }

  .row-wide & {
    grid-column: 6 / -1;
    font-weight: 400;
  }
}

.request-id {
  margin-left: 4px;
  color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-size: 11px;
  font-weight: 400;
}

.col-preview {
  overflow: hidden;
  min-width: 0;
  color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-size: 11.5px;
  text-overflow: ellipsis;

  .row-wide & {
    display: none;
  }
}

.swatch {
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 5px;
  border-radius: 2px;

  &.swatch-inline {
    display: none;
  }
}

.jump-button {
  border: 0;
  position: absolute;
  top: 50%;
  right: 8px;
  padding: 1px 6px;
  border-radius: 4px;
  background: rgb(var(--v-theme-surface));
  box-shadow: 0 0 0 1px rgb(var(--v-theme-row-border));
  color: rgb(var(--v-theme-primary));
  font-size: 11px;
  transform: translateY(-50%);
  visibility: hidden;
}

@container (max-width: 560px) {
  .log-row {
    grid-template-columns: 84px 48px 14px 32px minmax(0, 1fr);
  }

  .col-server,
  .col-preview {
    display: none;
  }

  .swatch.swatch-inline {
    display: inline-block;
  }

  .row-wide .col-method {
    grid-column: 5 / -1;
  }
}

.log-footer {
  display: flex;
  gap: 14px;
  align-items: center;
  height: 24px;
  padding: 0 10px;
  border-top: 1px solid rgb(var(--v-theme-row-border));
  background: rgb(var(--v-theme-surface));
  color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-size: 11.5px;
  white-space: nowrap;
}

.keyboard-hints {
  overflow: hidden;
  text-overflow: ellipsis;
}

kbd {
  padding: 0 3px;
  margin: 0 1px;
  border: 1px solid rgb(var(--v-theme-row-border));
  border-radius: 3px;
  font-family: var(--font-mono);
  font-size: 10px;
}

.resize-handle {
  flex: none;
  width: 5px;
  margin-right: -3px;
  margin-left: -2px;
  z-index: 1;
  border-left: 1px solid rgb(var(--v-theme-row-border));
  cursor: col-resize;

  &:hover {
    border-left: 2px solid rgb(var(--v-theme-primary));
  }
}

.detail-pane {
  flex: none;
  min-width: 280px;
  max-width: calc(100% - 300px);
}
</style>
