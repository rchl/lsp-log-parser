<template>
    <div
        class="source-lines"
        :class="{ 'source-lines-plain': plain }"
    >
        <div
            v-for="(line, index) in lines"
            :key="index"
            class="source-line"
            :class="{ 'source-line-skipped': line.skipped }"
        >
            <span
                v-if="!plain"
                class="line-number"
            >{{ line.number }}</span>
            <span class="line-text"><span
                v-for="(segment, segmentIndex) in line.segments"
                :key="segmentIndex"
                :class="segment.cls"
            >{{ segment.text }}</span></span>
        </div>
    </div>
</template>

<script setup lang="ts">
import type { SourceLine } from '~/models/lsp-format'

defineProps<{
    lines: SourceLine[]
    // Without line numbers and borders (inline snippets).
    plain?: boolean
}>()
</script>

<style lang="scss" scoped>
.source-lines {
  overflow-x: auto;
  border-top: 1px solid rgb(var(--v-theme-row-border));
  border-bottom: 1px solid rgb(var(--v-theme-row-border));
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 18px;
}

.source-lines-plain {
  border: 0;
}

.source-line {
  display: flex;
  min-width: max-content;
}

.source-line-skipped {
  color: rgb(var(--v-theme-on-surface), var(--v-disabled-opacity));
}

.line-number {
  flex: none;
  width: 44px;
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
