import type lsp from 'vscode-languageserver-protocol'
import { splitLines } from '~/models/text-diff'

// Helpers shared by the payload formatters: readable names for LSP enums, a tiny markdown parser and a builder for
// source lines with highlighted ranges.

export const SYMBOL_KINDS: Record<number, string> = {
    1: 'File', 2: 'Module', 3: 'Namespace', 4: 'Package', 5: 'Class', 6: 'Method', 7: 'Property', 8: 'Field',
    9: 'Constructor', 10: 'Enum', 11: 'Interface', 12: 'Function', 13: 'Variable', 14: 'Constant', 15: 'String',
    16: 'Number', 17: 'Boolean', 18: 'Array', 19: 'Object', 20: 'Key', 21: 'Null', 22: 'EnumMember', 23: 'Struct',
    24: 'Event', 25: 'Operator', 26: 'TypeParameter',
}

export const COMPLETION_KINDS: Record<number, string> = {
    1: 'Text', 2: 'Method', 3: 'Function', 4: 'Constructor', 5: 'Field', 6: 'Variable', 7: 'Class', 8: 'Interface',
    9: 'Module', 10: 'Property', 11: 'Unit', 12: 'Value', 13: 'Enum', 14: 'Keyword', 15: 'Snippet', 16: 'Color',
    17: 'File', 18: 'Reference', 19: 'Folder', 20: 'EnumMember', 21: 'Constant', 22: 'Struct', 23: 'Event',
    24: 'Operator', 25: 'TypeParameter',
}

export const SEVERITIES: Record<number, { name: string; icon: string; cls: string }> = {
    1: { name: 'Error', icon: 'mdi-close-circle', cls: 'severity-error' },
    2: { name: 'Warning', icon: 'mdi-alert', cls: 'severity-warning' },
    3: { name: 'Information', icon: 'mdi-information', cls: 'severity-info' },
    4: { name: 'Hint', icon: 'mdi-lightbulb-outline', cls: 'severity-hint' },
}

export const HIGHLIGHT_KINDS: Record<number, string> = { 1: 'Text', 2: 'Read', 3: 'Write' }

export const TEXT_DOCUMENT_SYNC_KINDS: Record<number, string> = { 0: 'none', 1: 'full', 2: 'incremental' }

export function isObject(value: unknown): value is Record<string, any> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isRange(value: unknown): value is lsp.Range {
    return isObject(value) && isObject(value.start) && isObject(value.end)
}

export function isPosition(value: unknown): value is lsp.Position {
    return isObject(value) && typeof value.line === 'number' && typeof value.character === 'number'
}

export function formatRange(range: lsp.Range): string {
    const start = `${range.start.line + 1}:${range.start.character + 1}`
    if (range.start.line === range.end.line && range.start.character === range.end.character) {
        return start
    }
    if (range.start.line === range.end.line) {
        return `${start}–${range.end.character + 1}`
    }
    return `${start} – ${range.end.line + 1}:${range.end.character + 1}`
}

export function compactJson(value: unknown, maxLength = 120): string {
    const json = JSON.stringify(value) ?? String(value)
    return json.length > maxLength ? `${json.slice(0, maxLength - 1)}…` : json
}

// --- Markdown ---------------------------------------------------------------------------------------------------

export type Inline = { type: 'text' | 'code' | 'bold' | 'italic' | 'link'; text: string; href?: string }

export type MarkdownBlock =
    | { type: 'code'; language: string; text: string }
    | { type: 'heading'; inlines: Inline[] }
    | { type: 'paragraph'; inlines: Inline[] }
    | { type: 'list'; items: Inline[][] }
    | { type: 'rule' }

const INLINE_PATTERN = /(`+)([\s\S]*?)\1|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\s][^*]*)\*|_([^_\s][^_]*)_|\[([^\]]+)\]\(([^)\s]+)[^)]*\)/g

function unescapeMarkdown(text: string): string {
    return text.replace(/\\([\\`*_{}[\]()#+\-.!|<>~])/g, '$1')
}

export function parseInlines(text: string): Inline[] {
    const inlines: Inline[] = []
    let cursor = 0
    for (const match of text.matchAll(INLINE_PATTERN)) {
        if (match.index > cursor) {
            inlines.push({ type: 'text', text: unescapeMarkdown(text.slice(cursor, match.index)) })
        }
        if (match[2] !== undefined) {
            inlines.push({ type: 'code', text: match[2] })
        } else if (match[3] !== undefined || match[4] !== undefined) {
            inlines.push({ type: 'bold', text: unescapeMarkdown(match[3] ?? match[4] ?? '') })
        } else if (match[5] !== undefined || match[6] !== undefined) {
            inlines.push({ type: 'italic', text: unescapeMarkdown(match[5] ?? match[6] ?? '') })
        } else {
            const href = match[8] ?? ''
            inlines.push({ type: 'link', text: unescapeMarkdown(match[7] ?? ''), href: /^https?:/.test(href) ? href : undefined })
        }
        cursor = match.index + match[0].length
    }
    if (cursor < text.length) {
        inlines.push({ type: 'text', text: unescapeMarkdown(text.slice(cursor)) })
    }
    return inlines
}

export function parseMarkdown(markdown: string): MarkdownBlock[] {
    const blocks: MarkdownBlock[] = []
    const lines = splitLines(markdown)
    let paragraph: string[] = []
    let list: Inline[][] = []

    const flush = () => {
        if (paragraph.length) {
            blocks.push({ type: 'paragraph', inlines: parseInlines(paragraph.join('\n')) })
            paragraph = []
        }
        if (list.length) {
            blocks.push({ type: 'list', items: list })
            list = []
        }
    }

    for (let index = 0; index < lines.length; index++) {
        const line = lines[index] ?? ''
        const fence = /^\s*(```+|~~~+)\s*([\w+#.-]*)/.exec(line)
        if (fence) {
            flush()
            const code: string[] = []
            index++
            while (index < lines.length && !(lines[index] ?? '').trim().startsWith(fence[1] as string)) {
                code.push(lines[index] ?? '')
                index++
            }
            blocks.push({ type: 'code', language: fence[2] ?? '', text: code.join('\n') })
        } else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
            flush()
            blocks.push({ type: 'rule' })
        } else if (/^#{1,6}\s/.test(line)) {
            flush()
            blocks.push({ type: 'heading', inlines: parseInlines(line.replace(/^#+\s*/, '')) })
        } else if (/^\s*([-*+]|\d+\.)\s+/.test(line)) {
            if (paragraph.length) {
                flush()
            }
            list.push(parseInlines(line.replace(/^\s*([-*+]|\d+\.)\s+/, '')))
        } else if (!line.trim()) {
            flush()
        } else {
            if (list.length) {
                flush()
            }
            paragraph.push(line)
        }
    }
    flush()
    return blocks
}

// Normalizes MarkupContent / MarkedString / MarkedString[] to markdown.
export function toMarkdown(contents: unknown): string {
    if (typeof contents === 'string') {
        return contents
    }
    if (Array.isArray(contents)) {
        return contents.map(toMarkdown).join('\n\n---\n\n')
    }
    if (isObject(contents)) {
        if (typeof contents.language === 'string' && typeof contents.value === 'string') {
            return `\`\`\`${contents.language}\n${contents.value}\n\`\`\``
        }
        if (typeof contents.value === 'string') {
            if (contents.kind === 'plaintext') {
                return `\`\`\`\n${contents.value}\n\`\`\``
            }
            return contents.value
        }
    }
    return ''
}

// --- Source lines -----------------------------------------------------------------------------------------------

export type SourceSegment = { text: string; cls?: string }

export type SourceLine = { number?: number; segments: SourceSegment[]; skipped?: boolean }

export type SourceMark = {
    range: lsp.Range;
    cls: string;
    // Text inserted at the start of the range (inlay hints). An empty range without insert renders a caret.
    insert?: string;
}

function segmentLine(text: string, lineNumber: number, marks: SourceMark[]): SourceSegment[] {
    type Span = { from: number; to: number; mark: SourceMark }
    const spans: Span[] = []
    const inserts: Span[] = []
    for (const mark of marks) {
        const { start, end } = mark.range
        if (lineNumber < start.line || lineNumber > end.line) {
            continue
        }
        const from = Math.min(lineNumber === start.line ? start.character : 0, text.length)
        const to = Math.min(lineNumber === end.line ? end.character : text.length, text.length)
        if (mark.insert !== undefined || from === to && start.line === end.line) {
            if (lineNumber === start.line) {
                inserts.push({ from, to: from, mark })
            }
        } else if (to > from) {
            spans.push({ from, to, mark })
        }
    }

    const points = new Set([0, text.length])
    spans.forEach(span => points.add(span.from).add(span.to))
    inserts.forEach(insert => points.add(insert.from))
    const sorted = [...points].sort((a, b) => a - b)

    const segments: SourceSegment[] = []
    sorted.forEach((point, index) => {
        for (const insert of inserts.filter(item => item.from === point)) {
            segments.push({ text: insert.mark.insert ?? '', cls: insert.mark.cls })
        }
        const next = sorted[index + 1]
        if (next === undefined || next <= point) {
            return
        }
        const cls = spans.filter(span => span.from <= point && span.to >= next).map(span => span.mark.cls).join(' ')
        segments.push({ text: text.slice(point, next), cls: cls || undefined })
    })
    return segments
}

// Lines of `text` around the given marks (with `context` lines of context), gaps collapsed.
export function buildSourceLines(text: string, marks: SourceMark[], context = 0, maxLinesPerMark = 20): SourceLine[] {
    const lines = splitLines(text)
    const wanted = new Set<number>()
    for (const { range } of marks) {
        const last = Math.min(range.end.line, range.start.line + maxLinesPerMark - 1)
        for (let line = range.start.line - context; line <= last + context; line++) {
            if (line >= 0 && line < lines.length) {
                wanted.add(line)
            }
        }
    }
    const result: SourceLine[] = []
    let previous = -1
    for (const line of [...wanted].sort((a, b) => a - b)) {
        if (previous !== -1 && line > previous + 1) {
            result.push({ segments: [{ text: '⋯' }], skipped: true })
        }
        result.push({ number: line + 1, segments: segmentLine(lines[line] ?? '', line, marks) })
        previous = line
    }
    return result
}
