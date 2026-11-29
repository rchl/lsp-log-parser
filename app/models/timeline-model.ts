import { computed, ref, toRaw } from 'vue'
import { parsePayload } from '~/models/document-model'
import { type Message, useLogModel } from '~/models/log-model'
import { useUiModel } from '~/models/ui-model'

// Turns the log into timed events for the timeline: one event per request (from the request to its response) and
// one per notification. Times are in milliseconds; for logs that only have a time of day it's milliseconds since
// midnight (continuing past 24h if the log crosses midnight), for remote logs it's the epoch timestamp.

export type TimelineCategory = 'lang' | 'sync' | 'diag' | 'ws' | 'window' | 'general'

export type TimelineEvent = {
    id: number;
    server: string;
    method: string;
    // Direction of the request / notification itself.
    toServer: boolean;
    kind: 'req' | 'not';
    start: number;
    end: number | null;
    status: 'ok' | 'error' | 'cancelled' | 'pending';
    // How many times the document the request is about changed while it was pending.
    staleChanges: number;
    // Server and URI of the document the request is about (key of `changes`).
    documentKey?: string;
    category: TimelineCategory;
    request: Message;
    response?: Message;
    row: number;
}

export type MethodStats = {
    method: string;
    count: number;
    p50: number;
    p95: number;
    max: number;
    errors: number;
    cancelled: number;
    stale: number;
}

const DAY = 24 * 60 * 60 * 1000
const CLOCK_PATTERN = /^(\d{1,2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?\s*(AM|PM)?$/i

const logModel = useLogModel()
const uiModel = useUiModel()

const uriCache = new WeakMap<Message, string | null>()
const cancelIdCache = new WeakMap<Message, string | null>()

function parseClock(text: string): number | undefined {
    const match = CLOCK_PATTERN.exec(text.trim())
    if (!match) {
        return undefined
    }
    let hours = Number(match[1])
    const meridiem = match[5]?.toUpperCase()
    if (meridiem === 'PM' && hours < 12) {
        hours += 12
    } else if (meridiem === 'AM' && hours === 12) {
        hours = 0
    }
    const millis = match[4] ? Number(match[4].padEnd(3, '0')) : 0
    return ((hours * 60 + Number(match[2])) * 60 + Number(match[3])) * 1000 + millis
}

function getCategory(method: string): TimelineCategory {
    if (method.startsWith('textDocument/did') || method.startsWith('textDocument/will')) {
        return 'sync'
    }
    if (method.toLowerCase().includes('diagnostic')) {
        return 'diag'
    }
    if (method.startsWith('workspace/') || method.startsWith('client/')) {
        return 'ws'
    }
    if (method.startsWith('window/') || method.startsWith('$/') || method === 'telemetry/event') {
        return 'window'
    }
    if (['initialize', 'initialized', 'shutdown', 'exit'].includes(method)) {
        return 'general'
    }
    return 'lang'
}

function getDocumentUri(message: Message): string | null {
    const raw = toRaw(message)
    let uri = uriCache.get(raw)
    if (uri === undefined) {
        const params = parsePayload(raw.payload) as { textDocument?: { uri?: unknown } } | undefined
        uri = typeof params?.textDocument?.uri === 'string' ? params.textDocument.uri : null
        uriCache.set(raw, uri)
    }
    return uri
}

function getCancelledId(message: Message): string | null {
    const raw = toRaw(message)
    let id = cancelIdCache.get(raw)
    if (id === undefined) {
        const params = parsePayload(raw.payload) as { id?: unknown } | undefined
        id = typeof params?.id === 'string' || typeof params?.id === 'number' ? String(params.id) : null
        cancelIdCache.set(raw, id)
    }
    return id
}

// Packs requests into rows so that overlapping ones don't cover each other.
function pack(events: TimelineEvent[], lastTime: number, maxRows: number) {
    const rowEnds: number[] = []
    for (const event of events) {
        let row = rowEnds.findIndex(end => end <= event.start)
        if (row === -1) {
            row = rowEnds.length < maxRows ? rowEnds.length : rowEnds.indexOf(Math.min(...rowEnds))
        }
        rowEnds[row] = event.end ?? lastTime
        event.row = row
    }
}

const timeline = computed(() => {
    const times = new Map<number, number>()
    const events: TimelineEvent[] = []
    const byMessageId = new Map<number, TimelineEvent>()
    const open = new Map<string, TimelineEvent>()
    const changes = new Map<string, number[]>()
    let previous: number | undefined
    let dayOffset = 0

    for (const message of logModel.parsedLines.value) {
        let time = message.timestamp
        if (time === undefined && message.time) {
            const clock = parseClock(message.time)
            if (clock !== undefined) {
                // A time of day going back by more than half a day means the log crossed midnight.
                if (previous !== undefined && clock + dayOffset < previous - DAY / 2) {
                    dayOffset += DAY
                }
                time = clock + dayOffset
            }
        }
        if (time === undefined || !message.name) {
            continue
        }
        times.set(message.id, time)
        previous = time

        const kind = uiModel.getMessageKind(message)
        const server = message.serverName ?? ''
        if (kind === 'REQ') {
            const event: TimelineEvent = {
                id: message.id,
                server,
                method: message.name,
                toServer: message.toServer,
                kind: 'req',
                start: time,
                end: null,
                status: 'pending',
                staleChanges: 0,
                category: getCategory(message.name),
                request: message,
                row: 0,
            }
            events.push(event)
            byMessageId.set(message.id, event)
            if (message.pairKey) {
                open.set(message.pairKey, event)
            }
        } else if (kind === 'RES' || kind === 'ERR') {
            const event = message.pairKey ? open.get(message.pairKey) : undefined
            if (event) {
                open.delete(message.pairKey as string)
                event.response = message
                event.end = Math.max(time, event.start)
                if (event.status !== 'cancelled') {
                    event.status = kind === 'ERR' ? 'error' : 'ok'
                }
                byMessageId.set(message.id, event)
            }
        } else if (kind === 'NOT' || kind === 'LOG') {
            const event: TimelineEvent = {
                id: message.id,
                server,
                method: message.name,
                toServer: message.toServer,
                kind: 'not',
                start: time,
                end: null,
                status: 'ok',
                staleChanges: 0,
                category: getCategory(message.name),
                request: message,
                row: 0,
            }
            events.push(event)
            byMessageId.set(message.id, event)

            if (message.name === '$/cancelRequest') {
                const id = getCancelledId(message)
                const cancelled = [...open.values()].find(item => item.server === server
                    && item.toServer === message.toServer && String(item.request.requestId) === id)
                if (cancelled) {
                    cancelled.status = 'cancelled'
                }
            } else if (message.name === 'textDocument/didChange') {
                const uri = getDocumentUri(message)
                if (uri) {
                    const key = `${server}\n${uri}`
                    const list = changes.get(key)
                    if (list) {
                        list.push(time)
                    } else {
                        changes.set(key, [time])
                    }
                }
            }
        }
    }

    const lastTime = Math.max(previous ?? 0, ...events.map(event => event.end ?? 0))
    // A request is stale when the document it's about changed before the response arrived.
    for (const event of events) {
        if (event.kind !== 'req' || event.status === 'cancelled') {
            continue
        }
        const uri = getDocumentUri(event.request)
        event.documentKey = uri ? `${event.server}\n${uri}` : undefined
        const documentChanges = event.documentKey ? changes.get(event.documentKey) : undefined
        if (documentChanges) {
            const end = event.end ?? lastTime
            event.staleChanges = documentChanges.filter(time => time > event.start && time < end).length
        }
    }
    return { events, times, byMessageId, changes, start: events[0]?.start ?? 0, end: lastTime }
})

const visibleIds = computed(() => new Set(uiModel.filteredLines.value.map(line => line.id)))

// Events whose messages pass the current filters.
const visibleEvents = computed(() => timeline.value.events.filter(event =>
    visibleIds.value.has(event.request.id) || event.response !== undefined && visibleIds.value.has(event.response.id)))

// Lanes: one per server, split into requests sent by the client, requests sent by the server and notifications.
const MAX_ROWS = 6

export type TimelineLane = {
    server: string;
    groups: { name: string; type: 'bars' | 'ticks'; rows: number; events: TimelineEvent[] }[];
}

const lanes = computed<TimelineLane[]>(() => {
    const servers = [...new Set(visibleEvents.value.map(event => event.server))]
    return servers.map((server) => {
        const mine = visibleEvents.value.filter(event => event.server === server)
        const clientRequests = mine.filter(event => event.kind === 'req' && event.toServer)
        const serverRequests = mine.filter(event => event.kind === 'req' && !event.toServer)
        const notifications = mine.filter(event => event.kind === 'not')
        pack(clientRequests, timeline.value.end, MAX_ROWS)
        pack(serverRequests, timeline.value.end, MAX_ROWS)
        const rowCount = (events: TimelineEvent[]) => Math.max(1, ...events.map(event => event.row + 1))
        const groups: TimelineLane['groups'] = [
            { name: '→ requests', type: 'bars', rows: rowCount(clientRequests), events: clientRequests },
            { name: '← requests', type: 'bars', rows: rowCount(serverRequests), events: serverRequests },
            { name: 'notifications', type: 'ticks', rows: 2, events: notifications },
        ]
        return { server, groups: groups.filter(group => group.events.length) }
    })
})

const methodStats = computed<MethodStats[]>(() => {
    const byMethod = new Map<string, TimelineEvent[]>()
    for (const event of visibleEvents.value) {
        if (event.kind === 'req' && event.end !== null) {
            const list = byMethod.get(event.method)
            if (list) {
                list.push(event)
            } else {
                byMethod.set(event.method, [event])
            }
        }
    }
    const percentile = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0
    return [...byMethod].map(([method, events]) => {
        const durations = events.map(event => (event.end as number) - event.start).sort((a, b) => a - b)
        return {
            method,
            count: events.length,
            p50: percentile(durations, 0.5),
            p95: percentile(durations, 0.95),
            max: durations[durations.length - 1] ?? 0,
            errors: events.filter(event => event.status === 'error').length,
            cancelled: events.filter(event => event.status === 'cancelled').length,
            stale: events.filter(event => event.staleChanges > 0).length,
        }
    }).sort((a, b) => b.p95 - a.p95)
})

// The visible time window (null while the timeline is collapsed); the message list dims messages outside of it.
const visibleRange = ref<{ start: number; end: number } | null>(null)

function getMessageTime(message: Message): number | undefined {
    return timeline.value.times.get(message.id)
}

function getEvent(message: Message): TimelineEvent | undefined {
    return timeline.value.byMessageId.get(message.id)
}

function formatClock(time: number, withMillis = true): string {
    let hours: number
    let minutes: number
    let seconds: number
    let millis: number
    if (time > DAY * 365) {
        const date = new Date(time)
        hours = date.getHours()
        minutes = date.getMinutes()
        seconds = date.getSeconds()
        millis = date.getMilliseconds()
    } else {
        const ofDay = (Math.round(time) % DAY + DAY) % DAY
        hours = Math.floor(ofDay / 3600000)
        minutes = Math.floor(ofDay / 60000) % 60
        seconds = Math.floor(ofDay / 1000) % 60
        millis = ofDay % 1000
    }
    const pad = (value: number, length = 2) => String(value).padStart(length, '0')
    const base = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
    return withMillis ? `${base}.${pad(millis, 3)}` : base
}

export function useTimelineModel() {
    return {
        formatClock,
        getEvent,
        getMessageTime,
        lanes,
        methodStats,
        timeline,
        visibleEvents,
        visibleRange,
    }
}
