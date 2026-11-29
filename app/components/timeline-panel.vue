<template>
    <section
        class="timeline-panel"
        :class="{ collapsed: !open }"
    >
        <header class="timeline-header">
            <button
                class="toggle"
                @click="open = !open"
            >
                <v-icon
                    :icon="open ? 'mdi-chevron-down' : 'mdi-chevron-right'"
                    size="16"
                />
                Timeline
            </button>
            <div
                v-if="open"
                class="legend"
            >
                <span
                    v-for="item in LEGEND"
                    :key="item.label"
                ><i
                    class="legend-swatch"
                    :class="item.cls"
                    :style="item.color ? { background: item.color } : undefined"
                />{{ item.label }}</span>
            </div>
            <v-spacer />
            <span
                v-if="open"
                class="hint"
            >wheel: zoom · drag: pan · double-click: fit</span>
            <button
                v-if="open"
                class="header-button"
                @click="fit"
            >
                Fit
            </button>
            <v-menu
                :close-on-content-click="false"
                location="bottom end"
            >
                <template #activator="{ props: activatorProps }">
                    <button
                        v-bind="activatorProps"
                        class="header-button"
                    >
                        Method stats
                    </button>
                </template>
                <v-card class="stats-card">
                    <div class="fmt-section-title">
                        Request durations (ms)
                    </div>
                    <table class="fmt-table">
                        <thead>
                            <tr>
                                <th>Method</th><th>Count</th><th>p50</th><th>p95</th><th>Max</th><th>Errors</th><th>Cancelled</th><th>Stale</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr
                                v-for="stats in timelineModel.methodStats.value"
                                :key="stats.method"
                            >
                                <td>{{ stats.method }}</td>
                                <td>{{ stats.count }}</td>
                                <td>{{ stats.p50 }}</td>
                                <td :class="{ 'severity-error': stats.p95 >= SLOW_MS }">
                                    {{ stats.p95 }}
                                </td>
                                <td>{{ stats.max }}</td>
                                <td>{{ stats.errors || '' }}</td>
                                <td>{{ stats.cancelled || '' }}</td>
                                <td>{{ stats.stale || '' }}</td>
                            </tr>
                        </tbody>
                    </table>
                    <div
                        v-if="!timelineModel.methodStats.value.length"
                        class="fmt-empty"
                    >
                        No completed requests.
                    </div>
                </v-card>
            </v-menu>
        </header>

        <template v-if="open">
            <div
                v-if="!timelineModel.visibleEvents.value.length"
                class="fmt-empty"
            >
                No messages with timestamps to show.
            </div>
            <template v-else>
                <div class="overview-row">
                    <canvas
                        ref="overviewCanvas"
                        class="overview"
                        @mousedown="onOverviewDown"
                    />
                </div>
                <div
                    ref="scrollContainer"
                    class="main-scroll"
                >
                    <canvas
                        ref="mainCanvas"
                        class="main"
                        :class="{ dragging: isDragging }"
                        @mousedown="onMainDown"
                        @mousemove="onMainMove"
                        @mouseleave="onMainLeave"
                        @wheel="onWheel"
                        @dblclick="fit"
                    />
                </div>
            </template>
        </template>

        <div
            v-show="tooltip.visible"
            class="timeline-tooltip"
            :style="{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }"
        >
            <template v-if="tooltip.event">
                <div class="tooltip-title">
                    {{ tooltip.event.method }}<template v-if="tooltip.event.request.requestId !== undefined">
                        #{{ tooltip.event.request.requestId }}
                    </template>
                </div>
                <div class="tooltip-line">
                    {{ tooltip.event.server ? `${tooltip.event.server} · ` : '' }}{{ tooltip.event.toServer ? 'client → server' : 'server → client' }}
                </div>
                <div class="tooltip-line">
                    {{ timelineModel.formatClock(tooltip.event.start) }}<template v-if="tooltip.event.kind === 'req'">
                        · {{ tooltip.event.end === null ? 'no response' : `${Math.round(tooltip.event.end - tooltip.event.start)} ms` }}
                    </template>
                </div>
                <div
                    v-if="tooltip.event.status === 'error'"
                    class="tooltip-error"
                >
                    error response
                </div>
                <div
                    v-if="tooltip.event.status === 'cancelled'"
                    class="tooltip-error"
                >
                    cancelled
                </div>
                <div
                    v-if="tooltip.event.staleChanges"
                    class="tooltip-warning"
                >
                    stale: the document changed {{ tooltip.event.staleChanges }}× while pending
                </div>
            </template>
        </div>
    </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useLocalStorage, useResizeObserver } from '@vueuse/core'
import { useTheme } from 'vuetify'
import { useLogModel } from '~/models/log-model'
import { type TimelineCategory, type TimelineEvent, useTimelineModel } from '~/models/timeline-model'
import { useUiModel } from '~/models/ui-model'

const ROW_H = 14
const BAR_H = 10
const LANE_HEAD = 18
const GUTTER = 120
const AXIS_H = 20
const RIGHT_PAD = 8
const MIN_SPAN = 20
const SLOW_MS = 500
const STALE_COLOR = '#f97316'

const CATEGORY_COLORS: Record<TimelineCategory, string> = {
    lang: '#3b82f6',
    sync: '#9ca3af',
    diag: '#8b5cf6',
    ws: '#14b8a6',
    window: '#eab308',
    general: '#22c55e',
}

const LEGEND = [
    { label: 'language features', color: CATEGORY_COLORS.lang },
    { label: 'workspace', color: CATEGORY_COLORS.ws },
    { label: 'diagnostics', color: CATEGORY_COLORS.diag },
    { label: 'window / progress', color: CATEGORY_COLORS.window },
    { label: 'error', cls: 'legend-error' },
    { label: 'cancelled', cls: 'legend-hatch' },
    { label: 'stale', cls: 'legend-stale' },
    { label: 'no response', cls: 'legend-pending' },
]

const logModel = useLogModel()
const uiModel = useUiModel()
const timelineModel = useTimelineModel()
const theme = useTheme()

const open = useLocalStorage('lsp-log-parser:timeline-open', true)
const mainCanvas = ref<HTMLCanvasElement | null>(null)
const overviewCanvas = ref<HTMLCanvasElement | null>(null)
const scrollContainer = ref<HTMLElement | null>(null)
const view = reactive({ start: 0, end: 1 })
const hovered = ref<TimelineEvent | null>(null)
const isDragging = ref(false)
const tooltip = reactive<{ visible: boolean; x: number; y: number; event: TimelineEvent | null }>({ visible: false, x: 0, y: 0, event: null })

type Hitbox = { x: number; y: number; w: number; h: number; event: TimelineEvent }
let hitboxes: Hitbox[] = []
let frame = 0

const bounds = computed(() => {
    const { start, end } = timelineModel.timeline.value
    return { start, end: Math.max(end, start + MIN_SPAN) }
})
const selectedEvent = computed(() => uiModel.selectedMessage.value ? timelineModel.getEvent(uiModel.selectedMessage.value) : undefined)

// --- View window -------------------------------------------------------------------------------------------------

function setView(start: number, end: number) {
    const total = bounds.value.end - bounds.value.start
    const span = Math.min(Math.max(end - start, MIN_SPAN), total)
    const clampedStart = Math.min(Math.max(start, bounds.value.start), bounds.value.end - span)
    view.start = clampedStart
    view.end = clampedStart + span
}

function fit() {
    const padding = (bounds.value.end - bounds.value.start) * 0.01
    view.start = bounds.value.start - padding
    view.end = bounds.value.end + padding
}

// A new log is shown in full and the hover state of the previous one is dropped.
watch(() => logModel.parsedLines.value, () => {
    hovered.value = null
    tooltip.visible = false
    fit()
}, { immediate: true })

// New messages (remote mode): keep following the end of the log if the view was at the end.
watch(() => bounds.value.end, (end, previousEnd) => {
    if (previousEnd === undefined) {
        return
    }
    const span = view.end - view.start
    if (view.end >= previousEnd - span * 0.02) {
        view.end = end + span * 0.01
        view.start = view.end - span
    }
})

// Messages selected elsewhere (list, keyboard, links) are brought into view.
watch(selectedEvent, (event) => {
    if (!event) {
        return
    }
    const end = event.end ?? event.start
    if (event.start < view.start || end > view.end) {
        const span = Math.max(view.end - view.start, (end - event.start) * 1.5)
        setView(event.start - span * 0.3, event.start + span * 0.7)
    }
})

watch([open, () => ({ ...view })], () => {
    timelineModel.visibleRange.value = open.value ? { start: view.start, end: view.end } : null
}, { immediate: true })

onBeforeUnmount(() => {
    timelineModel.visibleRange.value = null
    cancelAnimationFrame(frame)
})

// --- Drawing -------------------------------------------------------------------------------------------------------

function themeColor(name: string, alpha = 1): string {
    const element = mainCanvas.value ?? document.documentElement
    const value = getComputedStyle(element).getPropertyValue(`--v-theme-${name}`).trim()
    // Vuetify stores theme colors as "r,g,b".
    return alpha === 1 ? `rgb(${value})` : `rgba(${value}, ${alpha})`
}

function plotWidth(width: number) {
    return width - GUTTER - RIGHT_PAD
}

function xOf(time: number, width: number) {
    return GUTTER + (time - view.start) / (view.end - view.start) * plotWidth(width)
}

function timeOf(x: number, width: number) {
    return view.start + (x - GUTTER) / plotWidth(width) * (view.end - view.start)
}

function prepareCanvas(canvas: HTMLCanvasElement, height: number) {
    const ratio = window.devicePixelRatio || 1
    canvas.style.height = `${height}px`
    canvas.width = Math.round(canvas.clientWidth * ratio)
    canvas.height = Math.round(height * ratio)
    const context = canvas.getContext('2d') as CanvasRenderingContext2D
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    return context
}

function contentHeight() {
    let height = AXIS_H
    for (const lane of timelineModel.lanes.value) {
        height += LANE_HEAD
        for (const group of lane.groups) {
            height += group.rows * ROW_H + 4
        }
    }
    return height + 4
}

function niceStep(span: number, pixels: number) {
    const target = span / Math.max(pixels / 90, 1)
    const steps = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 30000, 60000, 120000, 300000, 600000, 1800000, 3600000]
    return steps.find(step => step >= target) ?? 3600000
}

function hatchPattern(context: CanvasRenderingContext2D) {
    const tile = document.createElement('canvas')
    tile.width = 6
    tile.height = 6
    const tileContext = tile.getContext('2d') as CanvasRenderingContext2D
    tileContext.strokeStyle = themeColor('on-surface', 0.55)
    tileContext.lineWidth = 1.5
    tileContext.beginPath()
    tileContext.moveTo(0, 6)
    tileContext.lineTo(6, 0)
    tileContext.stroke()
    return context.createPattern(tile, 'repeat')
}

function isHighlighted(event: TimelineEvent) {
    return event === hovered.value
        || (event.kind === 'req' && Boolean(event.request.pairKey) && event.request.pairKey === uiModel.hoveredPairKey.value)
}

function drawBars(context: CanvasRenderingContext2D, events: TimelineEvent[], top: number, width: number, hatch: CanvasPattern | null) {
    const anyHighlighted = events.some(isHighlighted)
    for (const event of events) {
        const end = event.end ?? bounds.value.end
        if (end < view.start || event.start > view.end) {
            continue
        }
        const x1 = xOf(event.start, width)
        const x2 = Math.max(xOf(end, width), x1 + 2)
        const y = top + event.row * ROW_H
        const barWidth = x2 - x1
        let fill: string | CanvasGradient = event.status === 'error' ? themeColor('error') : CATEGORY_COLORS[event.category]
        if (event.status === 'pending') {
            const gradient = context.createLinearGradient(x1, 0, x2, 0)
            gradient.addColorStop(0, fill)
            gradient.addColorStop(1, 'transparent')
            fill = gradient
        }
        context.globalAlpha = anyHighlighted && !isHighlighted(event) ? 0.55 : 0.9
        context.fillStyle = fill
        context.fillRect(x1, y, barWidth, BAR_H)
        if (event.status === 'cancelled' && hatch) {
            context.fillStyle = themeColor('surface')
            context.fillRect(x1, y, barWidth, BAR_H)
            context.fillStyle = hatch
            context.fillRect(x1, y, barWidth, BAR_H)
        }
        context.globalAlpha = 1
        if (event.staleChanges) {
            context.strokeStyle = STALE_COLOR
            context.lineWidth = 1.5
            context.strokeRect(x1 + 0.75, y + 0.75, barWidth - 1.5, BAR_H - 1.5)
        }
        if (event === selectedEvent.value || isHighlighted(event)) {
            context.strokeStyle = event === selectedEvent.value ? themeColor('primary') : themeColor('on-surface')
            context.lineWidth = 2
            context.strokeRect(x1 - 1, y - 1, barWidth + 2, BAR_H + 2)
        }
        context.lineWidth = 1
        const label = `${event.method.replace(/^textDocument\//, '')} ${event.end === null ? '…' : `${Math.round(event.end - event.start)}ms`}`
        if (event.status !== 'cancelled' && barWidth > context.measureText(label).width + 8) {
            context.fillStyle = '#fff'
            context.fillText(label, Math.max(x1, GUTTER) + 4, y + BAR_H / 2 + 0.5)
        }
        hitboxes.push({ x: x1, y, w: Math.max(barWidth, 4), h: BAR_H, event })
    }
}

function drawTicks(context: CanvasRenderingContext2D, events: TimelineEvent[], top: number, width: number) {
    for (const event of events) {
        if (event.start < view.start || event.start > view.end) {
            continue
        }
        const x = Math.round(xOf(event.start, width))
        const y = top + (event.toServer ? 0 : ROW_H)
        context.fillStyle = event.method === '$/cancelRequest' || event.request.isError ? themeColor('error') : CATEGORY_COLORS[event.category]
        if (event.method === 'textDocument/publishDiagnostics') {
            context.beginPath()
            context.moveTo(x, y)
            context.lineTo(x + 5, y + BAR_H / 2)
            context.lineTo(x, y + BAR_H)
            context.lineTo(x - 5, y + BAR_H / 2)
            context.closePath()
            context.fill()
        } else {
            context.fillRect(x - 1, y, 2, BAR_H)
        }
        if (event === selectedEvent.value || event === hovered.value) {
            context.strokeStyle = event === selectedEvent.value ? themeColor('primary') : themeColor('on-surface')
            context.lineWidth = 2
            context.strokeRect(x - 4, y - 1, 8, BAR_H + 2)
            context.lineWidth = 1
        }
        hitboxes.push({ x: x - 4, y, w: 8, h: BAR_H, event })
    }
    context.fillStyle = themeColor('on-surface', 0.45)
    context.font = '10px system-ui, sans-serif'
    context.fillText('client', width - 40, top + BAR_H / 2)
    context.fillText('server', width - 40, top + ROW_H + BAR_H / 2)
    context.font = '11px system-ui, sans-serif'
}

function drawMain() {
    const canvas = mainCanvas.value
    if (!canvas) {
        return
    }
    const height = contentHeight()
    const context = prepareCanvas(canvas, height)
    const width = canvas.clientWidth
    const hatch = hatchPattern(context)
    hitboxes = []
    context.clearRect(0, 0, width, height)
    context.font = '11px system-ui, sans-serif'
    context.textBaseline = 'middle'

    // Time axis
    const step = niceStep(view.end - view.start, plotWidth(width))
    context.strokeStyle = themeColor('row-border')
    context.fillStyle = themeColor('on-surface', 0.6)
    for (let time = Math.ceil(view.start / step) * step; time <= view.end; time += step) {
        const x = Math.round(xOf(time, width)) + 0.5
        context.beginPath()
        context.moveTo(x, AXIS_H - 4)
        context.lineTo(x, height)
        context.stroke()
        const clock = timelineModel.formatClock(time)
        context.fillText(step >= 1000 ? clock.slice(0, 8) : step >= 100 ? clock.slice(3, 11) : clock.slice(6), x + 3, 10)
    }

    let y = AXIS_H
    for (const lane of timelineModel.lanes.value) {
        context.fillStyle = themeColor('badge')
        context.fillRect(0, y, width, LANE_HEAD)
        context.fillStyle = uiModel.getSessionColor(lane.server) ?? themeColor('on-surface', 0.5)
        context.fillRect(8, y + 5, 8, 8)
        context.fillStyle = themeColor('on-surface')
        context.font = '600 11.5px system-ui, sans-serif'
        context.fillText(lane.server || '(no server)', 22, y + LANE_HEAD / 2)
        context.font = '11px system-ui, sans-serif'
        y += LANE_HEAD

        for (const group of lane.groups) {
            const groupHeight = group.rows * ROW_H + 4
            context.fillStyle = themeColor('on-surface', 0.6)
            context.fillText(group.name, 14, y + Math.min(groupHeight, 2 * ROW_H) / 2)
            context.save()
            context.beginPath()
            context.rect(GUTTER, y, width - GUTTER, groupHeight)
            context.clip()
            if (group.type === 'bars') {
                drawBars(context, group.events, y + 2, width, hatch)
            } else {
                drawTicks(context, group.events, y + 2, width)
            }
            context.restore()
            context.strokeStyle = themeColor('row-border')
            context.beginPath()
            context.moveTo(GUTTER, y + groupHeight + 0.5)
            context.lineTo(width, y + groupHeight + 0.5)
            context.stroke()
            y += groupHeight
        }
    }

    // Document changes that made the hovered/selected request stale.
    const focus = [hovered.value, selectedEvent.value].find(event => event?.kind === 'req' && event.staleChanges)
    if (focus) {
        context.strokeStyle = STALE_COLOR
        context.setLineDash([3, 3])
        for (const time of findChangeTimes(focus)) {
            const x = Math.round(xOf(time, width)) + 0.5
            context.beginPath()
            context.moveTo(x, AXIS_H)
            context.lineTo(x, height)
            context.stroke()
        }
        context.setLineDash([])
    }
    if (selectedEvent.value) {
        context.strokeStyle = themeColor('primary', 0.6)
        for (const time of [selectedEvent.value.start, selectedEvent.value.end]) {
            if (time !== null) {
                const x = Math.round(xOf(time, width)) + 0.5
                context.beginPath()
                context.moveTo(x, AXIS_H)
                context.lineTo(x, height)
                context.stroke()
            }
        }
    }
}

// Times of the document changes that arrived while the request was pending.
function findChangeTimes(event: TimelineEvent): number[] {
    const end = event.end ?? bounds.value.end
    const times = event.documentKey ? timelineModel.timeline.value.changes.get(event.documentKey) : undefined
    return times?.filter(time => time > event.start && time < end) ?? []
}

function drawOverview() {
    const canvas = overviewCanvas.value
    if (!canvas) {
        return
    }
    const context = prepareCanvas(canvas, 28)
    const width = canvas.clientWidth
    const total = bounds.value.end - bounds.value.start
    const bucketCount = Math.max(Math.floor(width / 3), 1)
    const buckets = new Array<number>(bucketCount).fill(0)
    const toBucket = (time: number) => Math.min(Math.floor((time - bounds.value.start) / total * bucketCount), bucketCount - 1)
    for (const event of timelineModel.visibleEvents.value) {
        buckets[toBucket(event.start)] = (buckets[toBucket(event.start)] ?? 0) + 1
    }
    const max = Math.max(...buckets, 1)
    context.fillStyle = themeColor('badge')
    context.fillRect(0, 0, width, 28)
    context.fillStyle = themeColor('on-surface', 0.4)
    buckets.forEach((count, index) => {
        const barHeight = count / max * 22
        context.fillRect(index * 3, 26 - barHeight, 2, barHeight)
    })
    context.fillStyle = themeColor('error')
    for (const event of timelineModel.visibleEvents.value) {
        if (event.status === 'error' && event.end !== null) {
            context.fillRect((event.end - bounds.value.start) / total * width - 1, 0, 2, 4)
        }
    }
    const x1 = (view.start - bounds.value.start) / total * width
    const x2 = (view.end - bounds.value.start) / total * width
    context.fillStyle = themeColor('primary', 0.15)
    context.fillRect(x1, 0, x2 - x1, 28)
    context.strokeStyle = themeColor('primary')
    context.lineWidth = 1.5
    context.strokeRect(x1 + 0.75, 0.75, Math.max(x2 - x1 - 1.5, 2), 26.5)
}

function scheduleDraw() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
        drawMain()
        drawOverview()
    })
}

watch([
    () => ({ ...view }),
    () => timelineModel.lanes.value,
    selectedEvent,
    hovered,
    () => uiModel.hoveredPairKey.value,
    () => theme.current.value.dark,
    open,
], async() => {
    await nextTick()
    scheduleDraw()
})

useResizeObserver(scrollContainer, scheduleDraw)
onMounted(scheduleDraw)

// --- Interaction ---------------------------------------------------------------------------------------------------

function hitTest(event: MouseEvent): TimelineEvent | null {
    const canvas = mainCanvas.value
    if (!canvas) {
        return null
    }
    const rect = canvas.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    for (let index = hitboxes.length - 1; index >= 0; index--) {
        const box = hitboxes[index] as Hitbox
        if (x >= box.x - 1 && x <= box.x + box.w + 1 && y >= box.y - 1 && y <= box.y + box.h + 1) {
            return box.event
        }
    }
    return null
}

function onMainDown(event: MouseEvent) {
    const startX = event.clientX
    const startView = { ...view }
    const width = mainCanvas.value?.clientWidth ?? 1
    let moved = false
    const onMove = (moveEvent: MouseEvent) => {
        const dx = moveEvent.clientX - startX
        if (Math.abs(dx) > 3) {
            moved = true
            isDragging.value = true
            tooltip.visible = false
        }
        if (moved) {
            const perPixel = (startView.end - startView.start) / plotWidth(width)
            setView(startView.start - dx * perPixel, startView.end - dx * perPixel)
        }
    }
    const onUp = (upEvent: MouseEvent) => {
        window.removeEventListener('mousemove', onMove)
        window.removeEventListener('mouseup', onUp)
        isDragging.value = false
        if (!moved) {
            const hit = hitTest(upEvent)
            if (hit) {
                uiModel.selectMessage(hit.request)
            }
        }
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
}

function onMainMove(event: MouseEvent) {
    if (isDragging.value) {
        return
    }
    const hit = hitTest(event)
    if (hit !== hovered.value) {
        hovered.value = hit
        uiModel.hoveredPairKey.value = hit?.kind === 'req' ? hit.request.pairKey ?? '' : ''
    }
    tooltip.event = hit
    tooltip.visible = Boolean(hit)
    tooltip.x = Math.min(event.clientX + 14, window.innerWidth - 300)
    tooltip.y = event.clientY + 14
}

function onMainLeave() {
    hovered.value = null
    tooltip.visible = false
    uiModel.hoveredPairKey.value = ''
}

function onWheel(event: WheelEvent) {
    const canvas = mainCanvas.value
    if (!canvas) {
        return
    }
    event.preventDefault()
    const width = canvas.clientWidth
    const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.shiftKey
    if (horizontal) {
        const delta = event.shiftKey ? event.deltaY : event.deltaX
        const perPixel = (view.end - view.start) / plotWidth(width)
        setView(view.start + delta * perPixel, view.end + delta * perPixel)
    } else {
        const anchor = timeOf(event.clientX - canvas.getBoundingClientRect().left, width)
        const factor = Math.exp(event.deltaY * 0.002)
        setView(anchor - (anchor - view.start) * factor, anchor + (view.end - anchor) * factor)
    }
}

// Overview: dragging moves the window, clicking outside of it centers the window there.
function onOverviewDown(event: MouseEvent) {
    const canvas = overviewCanvas.value
    if (!canvas) {
        return
    }
    const rect = canvas.getBoundingClientRect()
    const total = bounds.value.end - bounds.value.start
    const at = bounds.value.start + (event.clientX - rect.left) / rect.width * total
    if (at < view.start || at > view.end) {
        const span = view.end - view.start
        setView(at - span / 2, at + span / 2)
    }
    const startX = event.clientX
    const startView = { ...view }
    const onMove = (moveEvent: MouseEvent) => {
        const delta = (moveEvent.clientX - startX) / rect.width * total
        setView(startView.start + delta, startView.end + delta)
    }
    const onUp = () => {
        window.removeEventListener('mousemove', onMove)
        window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
}
</script>

<style lang="scss" scoped>
.timeline-panel {
  flex: none;
  border-bottom: 1px solid rgb(var(--v-theme-row-border));
  background: rgb(var(--v-theme-surface));
}

.timeline-header {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
  align-items: center;
  min-height: 28px;
  padding: 2px 8px;
  color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-size: 11.5px;
}

.toggle {
  display: inline-flex;
  align-items: center;
  border: 0;
  background: transparent;
  color: rgb(var(--v-theme-on-surface));
  font-weight: 600;
  cursor: pointer;
}

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 10px;

  span {
    display: inline-flex;
    gap: 4px;
    align-items: center;
    white-space: nowrap;
  }
}

.legend-swatch {
  display: inline-block;
  width: 10px;
  height: 8px;
  border-radius: 2px;
}

.legend-error {
  background: rgb(var(--v-theme-error));
}

.legend-hatch {
  border: 1px solid rgb(var(--v-theme-on-surface), 0.55);
  background: repeating-linear-gradient(135deg, rgb(var(--v-theme-on-surface), 0.55) 0 1.5px, transparent 1.5px 4px);
}

.legend-stale {
  border: 2px solid #f97316;
}

.legend-pending {
  background: linear-gradient(90deg, #3b82f6, transparent);
}

.hint {
  white-space: nowrap;
}

@media (width <= 1200px) {
  .hint {
    display: none;
  }
}

.header-button {
  padding: 1px 8px;
  border: 1px solid rgb(var(--v-theme-row-border));
  border-radius: 5px;
  background: transparent;
  color: rgb(var(--v-theme-on-surface));
  cursor: pointer;

  &:hover {
    background: rgb(var(--v-theme-row-hover));
  }
}

.overview-row {
  padding: 0 8px 2px 120px;
}

.overview {
  display: block;
  width: 100%;
  height: 28px;
  cursor: pointer;
}

.main-scroll {
  overflow-y: auto;
  max-height: 38vh;
}

.main {
  display: block;
  width: 100%;
  cursor: grab;

  &.dragging {
    cursor: grabbing;
  }
}

.stats-card {
  overflow: auto;
  max-height: 60vh;
  padding-bottom: 6px;
  font-size: 12px;

  td:not(:first-child),
  th:not(:first-child) {
    text-align: right;
  }

  td,
  th {
    white-space: nowrap;
  }
}

.timeline-tooltip {
  position: fixed;
  z-index: 2000;
  max-width: 320px;
  padding: 6px 8px;
  border-radius: 6px;
  background: #111827;
  box-shadow: 0 4px 14px rgb(0 0 0 / 25%);
  color: #f9fafb;
  font-size: 12px;
  pointer-events: none;
}

.tooltip-title {
  font-weight: 600;
}

.tooltip-line {
  color: #cbd5e1;
}

.tooltip-error {
  color: #fca5a5;
}

.tooltip-warning {
  color: #fdba74;
}
</style>
