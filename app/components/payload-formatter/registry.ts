import type { Message } from '~/models/log-model'
import { isObject, isPosition, isRange } from '~/models/lsp-format'
import type { MessageKind } from '~/models/ui-model'

// Name of a component in this directory (mapped to the component in message-payload.vue; importing .vue files
// here would lose their types).
export type FormatterName =
    | 'cancel-request'
    | 'code-actions'
    | 'completion-item'
    | 'completion-list'
    | 'configuration'
    | 'diagnostics'
    | 'document-change'
    | 'document-open'
    | 'document-position'
    | 'document-symbols'
    | 'hover'
    | 'initialize-request'
    | 'initialize-result'
    | 'inlay-hints'
    | 'locations'
    | 'log-message'
    | 'progress'
    | 'registrations'
    | 'semantic-tokens'
    | 'signature-help'
    | 'text-edits'
    | 'workspace-edit'

// Responses from the server, by the method of the request.
const SERVER_RESPONSES: Record<string, FormatterName> = {
    initialize: 'initialize-result',
    'textDocument/formatting': 'text-edits',
    'textDocument/rangeFormatting': 'text-edits',
    'textDocument/onTypeFormatting': 'text-edits',
    'textDocument/rename': 'workspace-edit',
    'textDocument/codeAction': 'code-actions',
    'codeAction/resolve': 'code-actions',
    'textDocument/definition': 'locations',
    'textDocument/declaration': 'locations',
    'textDocument/typeDefinition': 'locations',
    'textDocument/implementation': 'locations',
    'textDocument/references': 'locations',
    'textDocument/documentHighlight': 'locations',
    'workspace/symbol': 'locations',
    'textDocument/completion': 'completion-list',
    'completionItem/resolve': 'completion-item',
    'textDocument/hover': 'hover',
    'textDocument/signatureHelp': 'signature-help',
    'textDocument/documentSymbol': 'document-symbols',
    'textDocument/semanticTokens/full': 'semantic-tokens',
    'textDocument/semanticTokens/range': 'semantic-tokens',
    'textDocument/inlayHint': 'inlay-hints',
    'textDocument/diagnostic': 'diagnostics',
}

// Requests sent by the server to the client.
const SERVER_REQUESTS: Record<string, FormatterName> = {
    'workspace/configuration': 'configuration',
    'workspace/applyEdit': 'workspace-edit',
    'client/registerCapability': 'registrations',
    'client/unregisterCapability': 'registrations',
    'window/workDoneProgress/create': 'progress',
    'window/showMessageRequest': 'log-message',
}

const NOTIFICATIONS: Record<string, FormatterName> = {
    'textDocument/didOpen': 'document-open',
    'textDocument/didChange': 'document-change',
    'textDocument/publishDiagnostics': 'diagnostics',
    'window/logMessage': 'log-message',
    'window/showMessage': 'log-message',
    '$/progress': 'progress',
    '$/cancelRequest': 'cancel-request',
}

function isDocumentPositionRequest(payload: unknown): boolean {
    return isObject(payload) && isObject(payload.textDocument) && (isPosition(payload.position) || isRange(payload.range))
}

// The component that renders the given message in the "Rendered" tab, if there is one.
export function getPayloadFormatter(message: Message, payload: unknown, kind: MessageKind): FormatterName | undefined {
    const method = message.name
    if (!method || payload === undefined || payload === null) {
        return undefined
    }
    if (kind === 'NOT') {
        return NOTIFICATIONS[method]
    }
    if (kind === 'REQ') {
        if (!message.toServer) {
            return SERVER_REQUESTS[method]
        }
        if (method === 'initialize') {
            return 'initialize-request'
        }
        return isDocumentPositionRequest(payload) ? 'document-position' : undefined
    }
    if (kind === 'RES') {
        if (message.toServer) {
            return method === 'workspace/configuration' ? 'configuration' : undefined
        }
        return SERVER_RESPONSES[method]
    }
    return undefined
}
