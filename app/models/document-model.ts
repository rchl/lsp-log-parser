import { toRaw } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import { TextDocument } from 'vscode-languageserver-textdocument'
import type { Message } from '~/models/log-model'
import { buildEditDiff, type DiffLine, splitLines } from '~/models/text-diff'
import { useLogModel } from '~/models/log-model'

// Reconstructs document contents from `textDocument/didOpen` and replays `textDocument/didChange` edits on top so
// that each change can be shown as a diff. Document state is computed lazily (only for the messages that are
// viewed) and cached per message.
//
// Edits are applied with `vscode-languageserver-textdocument`, the same implementation language servers use, so
// positions are UTF-16 based (the LSP default).

const DID_OPEN = 'textDocument/didOpen'
const DID_CHANGE = 'textDocument/didChange'
const DID_CLOSE = 'textDocument/didClose'

export type ChangeView = {
    label: string;
    // Diff lines around the edit. Undefined when the document content before the change is unknown.
    lines?: DiffLine[];
    // Inserted text, shown when the diff can't be computed.
    text: string;
    // The range doesn't fit the reconstructed document so it's most likely out of sync with the server.
    outOfSync: boolean;
}

export type DidChangeView = {
    uri: string;
    version?: number;
    baseKnown: boolean;
    changes: ChangeView[];
}

export type DidOpenView = {
    uri: string;
    languageId?: string;
    version?: number;
    lines: string[];
}

type DocumentEvent =
    | { kind: 'open'; key: string; params: lsp.DidOpenTextDocumentParams }
    | { kind: 'change'; key: string; params: lsp.DidChangeTextDocumentParams }
    | { kind: 'close'; key: string; params: lsp.DidCloseTextDocumentParams }

const logModel = useLogModel()

// Text of the document after the message was applied (null when unknown).
const textAfterCache = new WeakMap<Message, string | null>()
const eventCache = new WeakMap<Message, DocumentEvent | null>()

export function parsePayload(payload: Message['payload']): unknown {
    if (typeof payload !== 'string') {
        return payload
    }
    try {
        return JSON.parse(payload)
    } catch {
        return undefined
    }
}

function hasDocumentUri(params: unknown): params is { textDocument: { uri: string } } {
    if (typeof params !== 'object' || params === null || !('textDocument' in params)) {
        return false
    }
    const { textDocument } = params
    return typeof textDocument === 'object' && textDocument !== null && 'uri' in textDocument && typeof textDocument.uri === 'string'
}

function getDocumentEvent(message: Message): DocumentEvent | null {
    message = toRaw(message)
    const cached = eventCache.get(message)
    if (cached !== undefined) {
        return cached
    }
    let event: DocumentEvent | null = null
    if (message.toServer && (message.name === DID_OPEN || message.name === DID_CHANGE || message.name === DID_CLOSE)) {
        const params = parsePayload(message.payload)
        if (hasDocumentUri(params)) {
            const key = `${message.serverName ?? ''}\n${params.textDocument.uri}`
            if (message.name === DID_OPEN) {
                event = { kind: 'open', key, params: params as lsp.DidOpenTextDocumentParams }
            } else if (message.name === DID_CHANGE) {
                event = { kind: 'change', key, params: params as lsp.DidChangeTextDocumentParams }
            } else {
                event = { kind: 'close', key, params: params }
            }
        }
    }
    eventCache.set(message, event)
    return event
}

export function isDocumentMessage(message: Message): boolean {
    return getDocumentEvent(message) !== null
}

function getContentChanges(params: lsp.DidChangeTextDocumentParams): lsp.TextDocumentContentChangeEvent[] {
    return Array.isArray(params.contentChanges) ? params.contentChanges : []
}

function hasRange(change: lsp.TextDocumentContentChangeEvent): change is { range: lsp.Range; rangeLength?: number; text: string } {
    return 'range' in change && Boolean(change.range)
}

function createDocument(text: string): TextDocument {
    return TextDocument.create('', '', 0, text)
}

export function samePosition(a: lsp.Position, b: lsp.Position): boolean {
    return a.line === b.line && a.character === b.character
}

type AppliedChange = {
    before: string;
    after: string;
    start: number;
    endBefore: number;
    endAfter: number;
    outOfSync: boolean;
}

// Applies a single change to the document (mutating it) and reports which part of the text it touched.
function applyChange(document: TextDocument, change: lsp.TextDocumentContentChangeEvent): AppliedChange {
    const before = document.getText()
    let start: number
    let endBefore: number
    let outOfSync = false

    if (hasRange(change)) {
        start = document.offsetAt(change.range.start)
        endBefore = document.offsetAt(change.range.end)
        // offsetAt() clamps positions outside of the document; detect that by converting back.
        outOfSync = !samePosition(document.positionAt(start), change.range.start)
            || !samePosition(document.positionAt(endBefore), change.range.end)
            || change.rangeLength !== undefined && change.rangeLength !== endBefore - start
    } else {
        // Full document sync: narrow the replacement down to the part that actually differs.
        const after = change.text
        const maxPrefix = Math.min(before.length, after.length)
        start = 0
        while (start < maxPrefix && before[start] === after[start]) {
            start++
        }
        let suffix = 0
        while (suffix < maxPrefix - start && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) {
            suffix++
        }
        endBefore = before.length - suffix
    }

    TextDocument.update(document, [change], document.version + 1)
    const after = document.getText()
    return { before, after, start, endBefore, endAfter: endBefore + after.length - before.length, outOfSync }
}

// Returns the document text right before the message at the given index (null when unknown).
function getTextBefore(lines: Message[], index: number, key: string): string | null {
    const pending: Message[] = []
    let base: string | null = null
    for (let i = index - 1; i >= 0; i--) {
        const message = toRaw(lines[i]) as Message
        const event = getDocumentEvent(message)
        if (!event || event.key !== key) {
            continue
        }
        const cached = textAfterCache.get(message)
        if (cached !== undefined) {
            base = cached
            break
        }
        if (event.kind === 'open') {
            base = typeof event.params.textDocument.text === 'string' ? event.params.textDocument.text : null
            textAfterCache.set(message, base)
            break
        }
        if (event.kind === 'close') {
            break
        }
        pending.push(message)
    }

    const document = base === null ? null : createDocument(base)
    for (const message of pending.reverse()) {
        const event = getDocumentEvent(message)
        if (document && event?.kind === 'change') {
            TextDocument.update(document, getContentChanges(event.params), document.version + 1)
        }
        textAfterCache.set(message, document ? document.getText() : null)
    }
    return document ? document.getText() : null
}

export function formatPosition(position: lsp.Position): string {
    return `${position.line + 1}:${position.character + 1}`
}

function describeChange(change: lsp.TextDocumentContentChangeEvent): string {
    if (!hasRange(change)) {
        return 'Replace whole document'
    }
    const { start, end } = change.range
    if (samePosition(start, end)) {
        return `Insert at ${formatPosition(start)}`
    }
    return `${change.text ? 'Replace' : 'Delete'} ${formatPosition(start)} – ${formatPosition(end)}`
}

// Document text as it was right before the given message, as far as it can be reconstructed from the log.
export function getDocumentTextAt(message: Message, uri: string): string | null {
    const lines = toRaw(logModel.parsedLines.value)
    const index = lines.indexOf(toRaw(message))
    if (index === -1) {
        return null
    }
    return getTextBefore(lines, index, `${message.serverName ?? ''}\n${uri}`)
}

export function getDidChangeView(message: Message): DidChangeView | null {
    const event = getDocumentEvent(message)
    if (event?.kind !== 'change') {
        return null
    }
    const lines = toRaw(logModel.parsedLines.value)
    const index = lines.indexOf(toRaw(message))
    const base = index === -1 ? null : getTextBefore(lines, index, event.key)
    const document = base === null ? null : createDocument(base)

    const changes: ChangeView[] = []
    for (const change of getContentChanges(event.params)) {
        const view: ChangeView = { label: describeChange(change), text: change.text, outOfSync: false }
        if (document) {
            const applied = applyChange(document, change)
            view.lines = buildEditDiff(applied.before, [{ start: applied.start, end: applied.endBefore, text: applied.after.slice(applied.start, applied.endAfter) }]).lines
            view.outOfSync = applied.outOfSync
        }
        changes.push(view)
    }
    textAfterCache.set(toRaw(message), document ? document.getText() : null)

    const { textDocument } = event.params
    return { uri: textDocument.uri, version: textDocument.version, baseKnown: document !== null, changes }
}

export function getDidOpenView(message: Message): DidOpenView | null {
    const event = getDocumentEvent(message)
    if (event?.kind !== 'open') {
        return null
    }
    const { textDocument } = event.params
    return {
        uri: textDocument.uri,
        languageId: textDocument.languageId,
        version: textDocument.version,
        lines: splitLines(typeof textDocument.text === 'string' ? textDocument.text : ''),
    }
}

export function fileName(uri: string): string {
    const name = uri.slice(uri.lastIndexOf('/') + 1)
    try {
        return decodeURIComponent(name)
    } catch {
        return name
    }
}

function quote(text: string): string {
    const json = JSON.stringify(text)
    return json.length > 40 ? `${json.slice(0, 38)}…"` : json
}

function summarizeChange(change: lsp.TextDocumentContentChangeEvent): string {
    if (!hasRange(change)) {
        return 'replace whole document'
    }
    const { start, end } = change.range
    if (samePosition(start, end)) {
        return `insert ${quote(change.text)} at ${formatPosition(start)}`
    }
    const range = `${formatPosition(start)} – ${formatPosition(end)}`
    return change.text ? `replace ${range} with ${quote(change.text)}` : `delete ${range}`
}

// One-line description for the message list. Doesn't need the document content.
export function getDocumentSummary(message: Message): string | undefined {
    const event = getDocumentEvent(message)
    if (!event) {
        return undefined
    }
    const name = fileName(event.params.textDocument.uri)
    if (event.kind === 'close') {
        return name
    }
    const { version } = event.params.textDocument
    const prefix = `${name}${typeof version === 'number' ? ` v${version}` : ''}`
    if (event.kind === 'open') {
        const { text, languageId } = event.params.textDocument
        const lineCount = typeof text === 'string' ? splitLines(text).length : 0
        return `${prefix} · ${languageId} · ${lineCount} lines`
    }
    const changes = getContentChanges(event.params)
    const [change] = changes
    if (changes.length !== 1 || !change) {
        return `${prefix} · ${changes.length} changes`
    }
    return `${prefix} · ${summarizeChange(change)}`
}
