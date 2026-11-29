<template>
    <div class="diff">
        <div
            v-for="(line, lineIndex) in lines"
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
</template>

<script setup lang="ts">
import type { DiffLine } from '~/models/text-diff'

defineProps<{
    lines: DiffLine[]
}>()

const SIGNS: Record<DiffLine['type'], string> = {
    context: ' ',
    remove: '−',
    add: '+',
    skipped: '',
}
</script>

<style lang="scss" scoped>
.diff {
  overflow-x: auto;
  border-top: 1px solid rgb(var(--v-theme-row-border));
  border-bottom: 1px solid rgb(var(--v-theme-row-border));
  font-family: var(--font-mono);
  font-size: 12px;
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

.mark {
  border-radius: 2px;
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
</style>
