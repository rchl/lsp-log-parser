<template>
    <div class="message-payload">
        <div
            v-if="!message.payload"
            class="payload-empty"
        >
            No payload
        </div>
        <template v-else>
            <div class="payload-toolbar">
                <v-tabs
                    v-model="selectedTabIndex"
                    density="compact"
                    height="32"
                >
                    <v-tab
                        v-for="tab in messageTabs"
                        :key="tab"
                        class="text-none"
                        size="small"
                    >
                        {{ tab }}
                    </v-tab>
                </v-tabs>
                <v-spacer />
                <v-btn
                    prepend-icon="mdi-content-copy"
                    size="small"
                    variant="text"
                    class="text-none"
                    @click="uiModel.copyToClipboard(message.payload)"
                >
                    Copy payload
                </v-btn>
            </div>
            <v-window
                ref="payloadWindow"
                v-model="selectedTabIndex"
                class="payload-window"
            >
                <v-window-item
                    v-for="tab in messageTabs"
                    :key="tab"
                >
                    <component
                        :is="payloadFormatter"
                        v-if="tab === 'Rendered' && payloadFormatter"
                        :message="message"
                        :payload="displayPayload"
                    />
                    <div
                        v-else
                        class="payload-raw"
                    >
                        <span
                            v-if="typeof(displayPayload) === 'string'"
                            class="payload-text"
                        >{{ displayPayload }}</span>
                        <vue-json-pretty
                            v-else
                            :data="displayPayload"
                            virtual
                            :height="rawTreeHeight"
                            show-icon
                            :show-line="false"
                            :show-double-quotes="false"
                            :highlight-mouseover-node="false"
                            :theme="theme.current.value.dark ? 'dark' : 'light'"
                        />
                    </div>
                </v-window-item>
            </v-window>
        </template>
    </div>
</template>

<script setup lang="ts">
import { type Component, computed, ref, useTemplateRef } from 'vue'
import { useElementSize } from '@vueuse/core'
import { useTheme } from 'vuetify'
import VueJsonPretty from 'vue-json-pretty'
import CancelRequest from '~/components/payload-formatter/cancel-request.vue'
import CodeActions from '~/components/payload-formatter/code-actions.vue'
import CompletionItem from '~/components/payload-formatter/completion-item.vue'
import CompletionList from '~/components/payload-formatter/completion-list.vue'
import Configuration from '~/components/payload-formatter/configuration.vue'
import Diagnostics from '~/components/payload-formatter/diagnostics.vue'
import DocumentChange from '~/components/payload-formatter/document-change.vue'
import DocumentOpen from '~/components/payload-formatter/document-open.vue'
import DocumentPosition from '~/components/payload-formatter/document-position.vue'
import DocumentSymbols from '~/components/payload-formatter/document-symbols.vue'
import Hover from '~/components/payload-formatter/hover.vue'
import InitializeRequest from '~/components/payload-formatter/initialize-request.vue'
import InitializeResult from '~/components/payload-formatter/initialize-result.vue'
import InlayHints from '~/components/payload-formatter/inlay-hints.vue'
import Locations from '~/components/payload-formatter/locations.vue'
import LogMessage from '~/components/payload-formatter/log-message.vue'
import Progress from '~/components/payload-formatter/progress.vue'
import Registrations from '~/components/payload-formatter/registrations.vue'
import SemanticTokens from '~/components/payload-formatter/semantic-tokens.vue'
import SignatureHelp from '~/components/payload-formatter/signature-help.vue'
import TextEdits from '~/components/payload-formatter/text-edits.vue'
import WorkspaceEdit from '~/components/payload-formatter/workspace-edit.vue'
import { type FormatterName, getPayloadFormatter } from '~/components/payload-formatter/registry'
import { parsePayload } from '~/models/document-model'
import { type Message } from '~/models/log-model'
import { useUiModel } from '~/models/ui-model'

const props = defineProps<{
    message: Message
}>()

const theme = useTheme()
const uiModel = useUiModel()

// The raw JSON tree is virtualized so that only visible rows are rendered. Virtual mode scrolls inside a box of
// fixed pixel height, so size it to fill the pane (minus the vertical padding of .payload-raw).
const RAW_VERTICAL_PADDING = 16
const payloadWindow = useTemplateRef('payloadWindow')
const { height: payloadWindowHeight } = useElementSize(payloadWindow)
const rawTreeHeight = computed(() => Math.max(Math.floor(payloadWindowHeight.value) - RAW_VERTICAL_PADDING, 100))

// Some log formats keep the payload as JSON text; parse it so it can be shown as a tree and rendered.
const displayPayload = computed(() => {
    const payload = props.message.payload
    if (typeof payload !== 'string' || !/^\s*[[{]/.test(payload)) {
        return payload
    }
    return parsePayload(payload) as Record<string, unknown> | undefined ?? payload
})

// ESLint can't resolve the types of .vue imports, so assigning them is flagged as unsafe.
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
const FORMATTERS: Record<FormatterName, Component> = {
    'cancel-request': CancelRequest,
    'code-actions': CodeActions,
    'completion-item': CompletionItem,
    'completion-list': CompletionList,
    configuration: Configuration,
    diagnostics: Diagnostics,
    'document-change': DocumentChange,
    'document-open': DocumentOpen,
    'document-position': DocumentPosition,
    'document-symbols': DocumentSymbols,
    hover: Hover,
    'initialize-request': InitializeRequest,
    'initialize-result': InitializeResult,
    'inlay-hints': InlayHints,
    locations: Locations,
    'log-message': LogMessage,
    progress: Progress,
    registrations: Registrations,
    'semantic-tokens': SemanticTokens,
    'signature-help': SignatureHelp,
    'text-edits': TextEdits,
    'workspace-edit': WorkspaceEdit,
}
/* eslint-enable @typescript-eslint/no-unsafe-assignment */

const payloadFormatter = computed(() => {
    const name = getPayloadFormatter(props.message, displayPayload.value, uiModel.getMessageKind(props.message))
    return name ? FORMATTERS[name] : undefined
})
const selectedTabIndex = ref(0)
const messageTabs = computed(() => {
    if (payloadFormatter.value) {
        return ['Rendered', 'Raw']
    }
    return ['Raw']
})
</script>

<style lang="scss" scoped>
.message-payload {
  display: flex;
  flex-direction: column;
}

.payload-empty {
  padding: 16px;
  color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  text-align: center;
}

.payload-toolbar {
  display: flex;
  align-items: center;
  padding-right: 4px;
  border-bottom: 1px solid rgb(var(--v-theme-row-border));
}

.payload-window {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.payload-raw {
  padding: 8px 12px;
}

.payload-text {
  display: block;
  font-family: var(--font-mono);
  font-size: 12px;
  white-space: pre-wrap;
}
</style>

<style lang="scss">
@import url('vue-json-pretty/lib/styles.css');

/* stylelint-disable selector-class-pattern */
.vjs-tree {
  font-family: var(--font-mono);
  font-size: 12px;
}

.vjs-value-string {
  white-space: pre-wrap;
}
</style>
