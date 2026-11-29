import { TextDocument } from 'vscode-languageserver-textdocument'

// Builds a readable line diff from a set of edits applied to a text. Because the edits say exactly what changed,
// no generic diff algorithm is needed: the lines touched by each edit are shown as removed/added with the edited
// characters highlighted and everything in between is context.

export type DiffSegment = { text: string; mark: boolean }

export type DiffLine = {
    type: 'context' | 'remove' | 'add' | 'skipped';
    oldNumber?: number;
    newNumber?: number;
    segments: DiffSegment[];
}

// An edit expressed in string offsets of the original text.
export type OffsetEdit = { start: number; end: number; text: string }

const CONTEXT_LINES = 2
const MAX_BLOCK_LINES = 200

type Block = {
    beforeStart: number;
    beforeEnd: number;
    afterStart: number;
    afterEnd: number;
}

type Intervals = Map<number, [number, number][]>

export function splitLines(text: string): string[] {
    return text.split('\n').map(line => line.endsWith('\r') ? line.slice(0, -1) : line)
}

function addMarks(document: TextDocument, lines: string[], from: number, to: number, marks: Intervals) {
    if (to <= from) {
        return
    }
    const start = document.positionAt(from)
    const end = document.positionAt(to)
    for (let line = start.line; line <= end.line; line++) {
        const lineFrom = line === start.line ? start.character : 0
        const lineTo = line === end.line ? end.character : (lines[line] ?? '').length
        if (lineTo > lineFrom) {
            const intervals = marks.get(line) ?? []
            intervals.push([lineFrom, lineTo])
            marks.set(line, intervals)
        }
    }
}

export function segmentsFor(text: string, intervals: [number, number][] = []): DiffSegment[] {
    const segments: DiffSegment[] = []
    let cursor = 0
    for (const [from, to] of [...intervals].sort((a, b) => a[0] - b[0])) {
        const start = Math.max(from, cursor)
        if (to <= start) {
            continue
        }
        if (start > cursor) {
            segments.push({ text: text.slice(cursor, start), mark: false })
        }
        segments.push({ text: text.slice(start, to), mark: true })
        cursor = to
    }
    if (cursor < text.length || !segments.length) {
        segments.push({ text: text.slice(cursor), mark: false })
    }
    return segments
}

function lineText(line: DiffLine | undefined): string {
    return line ? line.segments.map(segment => segment.text).join('') : ''
}

function pushLimited(target: DiffLine[], lines: DiffLine[]) {
    if (lines.length <= MAX_BLOCK_LINES) {
        target.push(...lines)
        return
    }
    const half = MAX_BLOCK_LINES / 2
    target.push(...lines.slice(0, half))
    target.push({ type: 'skipped', segments: [{ text: `… ${lines.length - MAX_BLOCK_LINES} more lines …`, mark: false }] })
    target.push(...lines.slice(-half))
}

export function buildEditDiff(before: string, edits: OffsetEdit[]): { after: string; lines: DiffLine[] } {
    // Apply the edits (sorted, overlaps ignored) and remember where each one landed in the new text.
    const placed: { start: number; end: number; afterStart: number; afterEnd: number }[] = []
    let after = ''
    let cursor = 0
    for (const edit of [...edits].sort((a, b) => a.start - b.start || a.end - b.end)) {
        const start = Math.min(Math.max(edit.start, cursor), before.length)
        const end = Math.min(Math.max(edit.end, start), before.length)
        after += before.slice(cursor, start)
        const afterStart = after.length
        after += edit.text
        placed.push({ start, end, afterStart, afterEnd: after.length })
        cursor = end
    }
    after += before.slice(cursor)

    const beforeDocument = TextDocument.create('', '', 0, before)
    const afterDocument = TextDocument.create('', '', 0, after)
    const beforeLines = splitLines(before)
    const afterLines = splitLines(after)
    const beforeMarks: Intervals = new Map()
    const afterMarks: Intervals = new Map()

    // Lines touched by edits; edits touching the same line are merged into one block.
    const blocks: Block[] = []
    for (const edit of placed) {
        addMarks(beforeDocument, beforeLines, edit.start, edit.end, beforeMarks)
        addMarks(afterDocument, afterLines, edit.afterStart, edit.afterEnd, afterMarks)
        const block: Block = {
            beforeStart: beforeDocument.positionAt(edit.start).line,
            beforeEnd: beforeDocument.positionAt(edit.end).line,
            afterStart: afterDocument.positionAt(edit.afterStart).line,
            afterEnd: afterDocument.positionAt(edit.afterEnd).line,
        }
        const last = blocks[blocks.length - 1]
        if (last && block.beforeStart <= last.beforeEnd) {
            last.beforeEnd = Math.max(last.beforeEnd, block.beforeEnd)
            last.afterEnd = Math.max(last.afterEnd, block.afterEnd)
        } else {
            blocks.push(block)
        }
    }

    const contextLine = (line: number, lineOffset: number): DiffLine => ({
        type: 'context',
        oldNumber: line + 1,
        newNumber: line + 1 + lineOffset,
        segments: [{ text: beforeLines[line] ?? '', mark: false }],
    })

    const emitBlock = (block: Block, result: DiffLine[]) => {
        const removed: DiffLine[] = []
        for (let line = block.beforeStart; line <= block.beforeEnd; line++) {
            removed.push({ type: 'remove', oldNumber: line + 1, segments: segmentsFor(beforeLines[line] ?? '', beforeMarks.get(line)) })
        }
        const added: DiffLine[] = []
        for (let line = block.afterStart; line <= block.afterEnd; line++) {
            added.push({ type: 'add', newNumber: line + 1, segments: segmentsFor(afterLines[line] ?? '', afterMarks.get(line)) })
        }
        // Lines that end up identical (e.g. the line following an inserted line) are shown as context instead.
        let head = 0
        while (head < removed.length && head < added.length && lineText(removed[head]) === lineText(added[head])) {
            head++
        }
        let tail = 0
        while (tail < removed.length - head && tail < added.length - head
            && lineText(removed[removed.length - 1 - tail]) === lineText(added[added.length - 1 - tail])) {
            tail++
        }
        const toContext = (line: DiffLine, index: number): DiffLine => ({
            type: 'context',
            oldNumber: line.oldNumber,
            newNumber: added[index]?.newNumber,
            segments: [{ text: lineText(line), mark: false }],
        })
        result.push(...removed.slice(0, head).map(toContext))
        pushLimited(result, removed.slice(head, removed.length - tail))
        pushLimited(result, added.slice(head, added.length - tail))
        result.push(...removed.slice(removed.length - tail).map((line, i) => toContext(line, added.length - tail + i)))
    }

    const result: DiffLine[] = []
    let index = 0
    while (index < blocks.length) {
        // Blocks close to each other share one hunk.
        const group = [blocks[index] as Block]
        while (index + 1 < blocks.length) {
            const next = blocks[index + 1] as Block
            if (next.beforeStart - (group[group.length - 1] as Block).beforeEnd > CONTEXT_LINES * 2 + 1) {
                break
            }
            group.push(next)
            index++
        }
        index++

        if (result.length) {
            result.push({ type: 'skipped', segments: [{ text: '⋯', mark: false }] })
        }
        const first = group[0] as Block
        for (let line = Math.max(0, first.beforeStart - CONTEXT_LINES); line < first.beforeStart; line++) {
            result.push(contextLine(line, first.afterStart - first.beforeStart))
        }
        group.forEach((block, blockIndex) => {
            const previous = group[blockIndex - 1]
            if (previous) {
                for (let line = previous.beforeEnd + 1; line < block.beforeStart; line++) {
                    result.push(contextLine(line, previous.afterEnd - previous.beforeEnd))
                }
            }
            emitBlock(block, result)
        })
        const last = group[group.length - 1] as Block
        const contextEnd = Math.min(beforeLines.length, last.beforeEnd + 1 + CONTEXT_LINES)
        for (let line = last.beforeEnd + 1; line < contextEnd; line++) {
            result.push(contextLine(line, last.afterEnd - last.beforeEnd))
        }
    }
    return { after, lines: result }
}
