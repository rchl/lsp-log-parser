import { computed, ref } from 'vue'
import { type Message, useLogModel } from '~/models/log-model'

export type CategoryType = 'general' | 'window' | 'client' | 'workspace' | 'text-synchronization' | 'diagnostics' | 'language-features'

type Category = {
    name: string;
    type: CategoryType;
}

const CATEGORIES: Category[] = [
    { name: 'Client', type: 'client' },
    { name: 'Diagnostics', type: 'diagnostics' },
    { name: 'General', type: 'general' },
    { name: 'Language features', type: 'language-features' },
    { name: 'Text synchronization', type: 'text-synchronization' },
    { name: 'Window', type: 'window' },
    { name: 'Workspace', type: 'workspace' },
]

const MESSAGE_TO_CATEGORIES: Record<CategoryType, string[]> = {
    general: ['initialize', 'initialized', 'shutdown', 'exit', '$/cancelRequest'],
    window: ['window/showMessage', 'window/showMessageRequest', 'window/logMessage'],
    client: ['client/registerCapability', 'client/unregisterCapability'],
    workspace: [
        'workspace/applyEdit',
        'workspace/configuration',
        'workspace/didChangeConfiguration',
        'workspace/didChangeWatchedFiles',
        'workspace/didChangeWorkspaceFolders',
        'workspace/executeCommand',
        'workspace/symbol',
        'workspace/workspaceFolders',
    ],
    'text-synchronization': [
        'textDocument/didChange',
        'textDocument/didClose',
        'textDocument/didOpen',
        'textDocument/didSave',
        'textDocument/willSave',
        'textDocument/willSaveWaitUntil',
    ],
    diagnostics: [
        'textDocument/publishDiagnostics',
        'textDocument/diagnostic',
        'workspace/diagnostic',
        'workspace/diagnostic/refresh',
    ],
    'language-features': [
        'codeLens/resolve',
        'completionItem/resolve',
        'documentLink/resolve',
        'textDocument/codeAction',
        'textDocument/codeLens',
        'textDocument/colorPresentation',
        'textDocument/completion',
        'textDocument/definition',
        'textDocument/documentColor',
        'textDocument/documentHighlight',
        'textDocument/documentLink',
        'textDocument/documentSymbol',
        'textDocument/formatting',
        'textDocument/hover',
        'textDocument/implementation',
        'textDocument/onTypeFormatting',
        'textDocument/rangeFormatting',
        'textDocument/references',
        'textDocument/rename',
        'textDocument/signatureHelp',
        'textDocument/typeDefinition',
    ],
}

const ICON_TYPES: Record<string, string> = {
    error: 'mdi-alert-circle',
    info: 'mdi-information-outline',
    notification: 'mdi-bullhorn',
    reqres: 'mdi-chat',
}

export type MessageKind = 'REQ' | 'RES' | 'NOT' | 'ERR' | 'LOG' | 'INFO'

const SESSION_COLORS = ['#8b5cf6', '#14b8a6', '#ec4899', '#84cc16', '#06b6d4', '#f97316', '#6366f1', '#eab308']

const drawerVisible = ref(true)
const selectedMessageId = ref<number | null>(null)
const hoveredPairKey = ref('')
const errorDialogText = ref('')
const errorDialogVisible = ref(false)
const logDialogVisible = ref(false)
const queryText = ref('')
// Filters are exclusion lists so that message types and methods that only show up later
// (remote mode) are visible by default.
const hiddenKinds = ref(new Set<MessageKind>())
const hiddenMethods = ref(new Set<string>())

const KIND_LABELS: Record<MessageKind, string> = {
    REQ: 'Requests',
    RES: 'Responses',
    ERR: 'Error responses',
    NOT: 'Notifications',
    LOG: 'Server stderr',
    INFO: 'Info',
}

export type MethodGroup = {
    name: string;
    methods: { name: string; count: number }[];
}

function toggleKind(kind: MessageKind) {
    const kinds = new Set(hiddenKinds.value)
    if (!kinds.delete(kind)) {
        kinds.add(kind)
    }
    hiddenKinds.value = kinds
}

function setMethodsHidden(names: string[], hidden: boolean) {
    const methods = new Set(hiddenMethods.value)
    for (const name of names) {
        if (hidden) {
            methods.add(name)
        } else {
            methods.delete(name)
        }
    }
    hiddenMethods.value = methods
}

function showOnlyMethods(names: string[]) {
    hiddenMethods.value = new Set([...methodStats.value.keys()].filter(name => !names.includes(name)))
}

function resetFilters() {
    hiddenKinds.value = new Set()
    hiddenMethods.value = new Set()
    for (const filter of logModel.selectedFilters.value) {
        filter.enabled = true
    }
}

function toggleDrawer() {
    drawerVisible.value = !drawerVisible.value
}

function showError(message: string) {
    errorDialogText.value = message
    errorDialogVisible.value = true
}

async function copyToClipboard(data: unknown) {
    try {
        const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2)
        await navigator.clipboard.writeText(text)
    } catch (error) {
        if (error instanceof Error) {
            showError(error.message)
        }
    }
}

function resetState() {
    queryText.value = ''
    selectedMessageId.value = null
    hoveredPairKey.value = ''
    hiddenKinds.value = new Set()
    hiddenMethods.value = new Set()
}

function messageMatchesSessionFilter(message: Message) {
    return logModel.parsedFilters.value.length === 0 || !message.serverName || enabledFilters.value.includes(message.serverName)
}

function isMethodMessage(message: Message) {
    return Boolean(message.name) && (message.type === 'reqres' || message.type === 'notification')
}

function messageMatchesTypeFilter(message: Message) {
    if (hiddenKinds.value.has(getMessageKind(message))) {
        return false
    }
    return !isMethodMessage(message) || !hiddenMethods.value.has(message.name as string)
}

const logModel = useLogModel()

const enabledFilters = computed<string[]>(
    () => logModel.selectedFilters.value.filter(filter => filter.enabled).map(filter => filter.name))

const filteredLines = computed(() => {
    return logModel.parsedLines.value.filter((line) => {
        if (!messageMatchesSessionFilter(line) || !messageMatchesTypeFilter(line)) {
            return false
        }

        return !queryText.value || line.name?.toLowerCase().includes(queryText.value.toLowerCase())
    })
})

// The first message seen with a given pair key is the request, any later one the response.
const messageKinds = computed(() => {
    const kinds = new Map<number, MessageKind>()
    const seenPairKeys = new Set<string>()
    for (const line of logModel.parsedLines.value) {
        let kind: MessageKind
        if (line.type === 'reqres') {
            let isResponse = !line.name
            if (line.pairKey) {
                isResponse = seenPairKeys.has(line.pairKey)
                seenPairKeys.add(line.pairKey)
            }
            kind = isResponse ? line.isError ? 'ERR' : 'RES' : 'REQ'
        } else if (line.type === 'error') {
            kind = 'LOG'
        } else if (line.type === 'info') {
            kind = 'INFO'
        } else {
            kind = 'NOT'
        }
        kinds.set(line.id, kind)
    }
    return kinds
})

function getMessageKind(message: Message): MessageKind {
    return messageKinds.value.get(message.id) ?? 'NOT'
}

// Message count per method name, in order of first appearance.
const methodStats = computed(() => {
    const stats = new Map<string, number>()
    for (const line of logModel.parsedLines.value) {
        if (isMethodMessage(line)) {
            stats.set(line.name as string, (stats.get(line.name as string) ?? 0) + 1)
        }
    }
    return stats
})

const kindStats = computed(() => {
    const stats = new Map<MessageKind, number>()
    for (const kind of messageKinds.value.values()) {
        stats.set(kind, (stats.get(kind) ?? 0) + 1)
    }
    return stats
})

// Methods present in the log, grouped by LSP specification category.
const methodGroups = computed<MethodGroup[]>(() => {
    const remaining = new Map(methodStats.value)
    const groups: MethodGroup[] = []
    for (const category of CATEGORIES) {
        const methods = MESSAGE_TO_CATEGORIES[category.type]
            .filter(name => remaining.has(name))
            .map(name => ({ name, count: remaining.get(name) as number }))
        methods.forEach(method => remaining.delete(method.name))
        if (methods.length) {
            groups.push({ name: category.name, methods })
        }
    }
    if (remaining.size) {
        groups.push({
            name: 'Other',
            methods: [...remaining].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name)),
        })
    }
    return groups
})

const hasActiveFilters = computed(() => hiddenKinds.value.size > 0
    || hiddenMethods.value.size > 0
    || logModel.selectedFilters.value.some(filter => !filter.enabled))

function getSessionColor(serverName: string | undefined): string | undefined {
    if (!serverName) {
        return undefined
    }
    const index = logModel.parsedFilters.value.indexOf(serverName)
    return index === -1 ? undefined : SESSION_COLORS[index % SESSION_COLORS.length]
}

// Request <-> response counterpart of the given message, within the visible lines.
function findPairMessage(message: Message): Message | undefined {
    if (!message.pairKey) {
        return undefined
    }
    const lines = filteredLines.value
    const index = lines.indexOf(message)
    const isRequest = getMessageKind(message) === 'REQ'
    const candidates = isRequest ? lines.slice(index + 1) : lines.slice(0, Math.max(index, 0)).reverse()
    return candidates.find(line => line.pairKey === message.pairKey && line.type === 'reqres' && getMessageKind(line) === 'REQ' !== isRequest)
}

// The request a response answers, searched in the whole log (not only the visible lines).
function findRequest(message: Message): Message | undefined {
    if (!message.pairKey || message.type !== 'reqres' || getMessageKind(message) === 'REQ') {
        return undefined
    }
    const lines = logModel.parsedLines.value
    for (let index = lines.indexOf(message) - 1; index >= 0; index--) {
        const line = lines[index]
        if (line && line.pairKey === message.pairKey && line.type === 'reqres' && getMessageKind(line) === 'REQ') {
            return line
        }
    }
    return undefined
}

// Selects a message, clearing the filters if they hide it.
function selectMessage(message: Message) {
    if (!filteredLines.value.includes(message)) {
        queryText.value = ''
        resetFilters()
    }
    selectedMessageId.value = message.id
}

const selectedMessage = computed(() => filteredLines.value.find(line => line.id === selectedMessageId.value))

export function useUiModel() {
    return {
        copyToClipboard,
        drawerVisible,
        errorDialogText,
        errorDialogVisible,
        filteredLines,
        findPairMessage,
        findRequest,
        getMessageKind,
        getSessionColor,
        hasActiveFilters,
        hiddenKinds,
        hiddenMethods,
        hoveredPairKey,
        ICON_TYPES,
        KIND_LABELS,
        kindStats,
        logDialogVisible,
        methodGroups,
        queryText,
        resetFilters,
        resetState,
        selectedMessage,
        selectedMessageId,
        selectMessage,
        setMethodsHidden,
        showError,
        showOnlyMethods,
        toggleDrawer,
        toggleKind,
    }
}
