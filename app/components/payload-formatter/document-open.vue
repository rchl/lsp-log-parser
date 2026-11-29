<template>
    <div
        v-if="view"
        class="document-open"
    >
        <div class="document-header">
            <span
                class="document-uri"
                :title="view.uri"
            >{{ view.uri }}</span>
            <span v-if="view.languageId">{{ view.languageId }}</span>
            <span v-if="view.version !== undefined">version {{ view.version }}</span>
            <span>{{ view.lines.length }} lines</span>
        </div>
        <div class="document-text">
            <div
                v-for="(line, index) in view.lines"
                :key="index"
                class="text-line"
            >
                <span class="line-number">{{ index + 1 }}</span>
                <span class="line-text">{{ line }}</span>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { getDidOpenView } from '~/models/document-model'
import type { Message } from '~/models/log-model'

const props = defineProps<{
    message: Message
    payload?: unknown
}>()

const view = computed(() => getDidOpenView(props.message))
</script>

<style lang="scss" scoped>
.document-open {
  padding: 8px 0;
  font-size: 12px;
}

.document-header {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
  padding: 0 12px 6px;
  color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.document-uri {
  overflow: hidden;
  max-width: 100%;
  color: rgb(var(--v-theme-on-surface));
  font-family: var(--font-mono);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.document-text {
  overflow-x: auto;
  border-top: 1px solid rgb(var(--v-theme-row-border));
  font-family: var(--font-mono);
  line-height: 18px;
}

.text-line {
  display: flex;
  min-width: max-content;
}

.line-number {
  flex: none;
  width: 40px;
  padding-right: 10px;
  color: rgb(var(--v-theme-on-surface), var(--v-disabled-opacity));
  text-align: right;
  user-select: none;
}

.line-text {
  padding-right: 12px;
  white-space: pre;
}
</style>
