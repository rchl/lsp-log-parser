<template>
    <div
        v-if="view"
        class="document-change"
    >
        <div class="document-header">
            <span
                class="document-uri"
                :title="view.uri"
            >{{ view.uri }}</span>
            <span v-if="view.version !== undefined">version {{ view.version }}</span>
            <span>{{ view.changes.length }} {{ view.changes.length === 1 ? 'change' : 'changes' }}</span>
        </div>
        <div
            v-if="!view.baseKnown"
            class="notice"
        >
            The document content is unknown because its <code>didOpen</code> notification is not in the log. Only the edits are shown.
        </div>

        <section
            v-for="(change, changeIndex) in view.changes"
            :key="changeIndex"
            class="change"
        >
            <div class="change-label">
                <span
                    v-if="view.changes.length > 1"
                    class="change-index"
                >{{ changeIndex + 1 }}.</span>
                {{ change.label }}
                <span
                    v-if="change.outOfSync"
                    v-tooltip="'The range does not fit the reconstructed document. The client and server may be out of sync.'"
                    class="out-of-sync"
                >out of sync?</span>
            </div>
            <div
                v-if="change.lines"
                class="diff"
            >
                <div
                    v-for="(line, lineIndex) in change.lines"
                    :key="lineIndex"
                    class="diff-line"
                    :class="`diff-${line.type}`"
                >
                    <span class="line-number">{{ line.oldNumber }}</span>
                    <span class="line-number">{{ line.newNumber }}</span>
                    <span class="line-sign">{{ SIGNS[line.type] }}</span>
                    <span class="line-text"><span
                        v-for="(segment, segmentIndex) in line.segments"
                        :key="segmentIndex"
                        :class="{ mark: segment.mark }"
                    >{{ segment.text }}</span></span>
                </div>
            </div>
            <pre
                v-else-if="change.text"
                class="inserted-text"
            >{{ change.text }}</pre>
        </section>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { type DiffLine, getDidChangeView } from '~/models/document-model'
import type { Message } from '~/models/log-model'

const props = defineProps<{
    message: Message
}>()

const SIGNS: Record<DiffLine['type'], string> = {
    context: ' ',
    remove: '−',
    add: '+',
    skipped: '',
}

const view = computed(() => getDidChangeView(props.message))
</script>

<style lang="scss" scoped>
.document-change {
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

.notice {
  margin: 0 12px 8px;
  padding: 6px 8px;
  border-radius: 4px;
  background: rgb(var(--v-theme-badge));
}

.change {
  margin-bottom: 10px;
}

.change-label {
  padding: 4px 12px;
  font-weight: 600;
}

.change-index {
  color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.out-of-sync {
  margin-left: 6px;
  padding: 0 5px;
  border-radius: 3px;
  background: rgb(var(--v-theme-row-error));
  color: rgb(var(--v-theme-error));
  font-size: 11px;
  font-weight: 400;
}

.diff {
  overflow-x: auto;
  border-top: 1px solid rgb(var(--v-theme-row-border));
  border-bottom: 1px solid rgb(var(--v-theme-row-border));
  font-family: var(--font-mono);
  line-height: 18px;
}

.diff-line {
  display: flex;
  min-width: max-content;
}

.line-number {
  flex: none;
  width: 36px;
  padding-right: 6px;
  color: rgb(var(--v-theme-on-surface), var(--v-disabled-opacity));
  text-align: right;
  user-select: none;
}

.line-sign {
  flex: none;
  width: 16px;
  text-align: center;
  user-select: none;
}

.line-text {
  padding-right: 12px;
  white-space: pre;
}

.diff-remove {
  background: rgb(var(--v-theme-diff-remove));

  .line-sign {
    color: rgb(var(--v-theme-error));
  }

  .mark {
    background: rgb(var(--v-theme-diff-remove-mark));
  }
}

.diff-add {
  background: rgb(var(--v-theme-diff-add));

  .line-sign {
    color: rgb(var(--v-theme-diff-add-sign));
  }

  .mark {
    background: rgb(var(--v-theme-diff-add-mark));
  }
}

.diff-skipped {
  color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-style: italic;
}

.mark {
  border-radius: 2px;
}

.inserted-text {
  margin: 0 12px;
  padding: 6px 8px;
  border-radius: 4px;
  background: rgb(var(--v-theme-diff-add));
  font-family: var(--font-mono);
  white-space: pre-wrap;
}
</style>
