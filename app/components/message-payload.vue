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
                v-model="selectedTabIndex"
                class="payload-window"
            >
                <v-window-item
                    v-for="tab in messageTabs"
                    :key="tab"
                >
                    <template v-if="tab === 'Rendered'">
                        <payload-formatter-log-message
                            v-if="payloadFormatter === 'payload-formatter-log-message'"
                            :payload="message.payload"
                        />
                        <payload-formatter-text-document-formatting-message
                            v-if="payloadFormatter === 'payload-formatter-text-document-formatting-message'"
                            :payload="message.payload"
                        />
                        <payload-formatter-semantic-tokens
                            v-if="payloadFormatter === 'payload-formatter-semantic-tokens'"
                            :payload="message.payload"
                            :token-legend="message.extraData"
                        />
                    </template>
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
import { computed, ref } from 'vue'
import { useTheme } from 'vuetify'
import VueJsonPretty from 'vue-json-pretty'
import { type Message } from '~/models/log-model'
import { useUiModel } from '~/models/ui-model'

const props = defineProps<{
    message: Message
}>()

const theme = useTheme()
const uiModel = useUiModel()

const payloadFormatter = computed((): string | undefined => {
    const message = props.message
    if (!message.payload || typeof (message.payload) === 'string') {
        return
    }
    if (message.toServer) {
        return
    }
    if (message.name === 'window/logMessage' || message.name === 'window/showMessage') {
        return 'payload-formatter-log-message'
    }
    if (message.name === 'textDocument/formatting') {
        return 'payload-formatter-text-document-formatting-message'
    }
    if (message.name === 'textDocument/semanticTokens/full' || message.name === 'textDocument/semanticTokens/range') {
        return 'payload-formatter-semantic-tokens'
    }
    return undefined
})
// Some log formats keep the payload as JSON text; show it as a tree when it parses.
const displayPayload = computed(() => {
    const payload = props.message.payload
    if (typeof payload !== 'string' || !/^\s*[[{]/.test(payload)) {
        return payload
    }
    try {
        return JSON.parse(payload) as Record<string, unknown>
    } catch {
        return payload
    }
})
const selectedTabIndex = ref(0)
const messageTabs = computed(() => {
    if (payloadFormatter.value) {
        return ['Rendered', 'Raw']
    }
    return ['Raw']
})
</script>

<script lang="ts">
import { defineComponent } from 'vue'
import PayloadFormatterLogMessage from '~/components/payload-formatter/log-message.vue'
import PayloadFormatterTextDocumentFormattingMessage from '~/components/payload-formatter/text-document-formatting.vue'
import PayloadFormatterSemanticTokens from '~/components/payload-formatter/semantic-tokens.vue'

export default defineComponent({
    components: {
        PayloadFormatterLogMessage,
        PayloadFormatterTextDocumentFormattingMessage,
        PayloadFormatterSemanticTokens,
    },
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
