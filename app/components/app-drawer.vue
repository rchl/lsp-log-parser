<template>
    <v-navigation-drawer
        v-model="uiModel.drawerVisible.value"
        width="270"
    >
        <div class="filters">
            <div class="filters-header">
                <span>Filters</span>
                <button
                    v-if="uiModel.hasActiveFilters.value"
                    class="reset-button"
                    @click="uiModel.resetFilters()"
                >
                    Reset
                </button>
            </div>

            <template v-if="logModel.selectedFilters.value.length">
                <div class="section-title">
                    Sessions
                </div>
                <div
                    v-for="filter in logModel.selectedFilters.value"
                    :key="filter.name"
                    class="filter-row"
                    @click="filter.enabled = !filter.enabled"
                >
                    <v-icon
                        class="check"
                        :class="{ 'check-on': filter.enabled }"
                        :icon="filter.enabled ? 'mdi-checkbox-marked' : 'mdi-checkbox-blank-outline'"
                        size="16"
                    />
                    <span
                        class="swatch"
                        :style="{ background: uiModel.getSessionColor(filter.name) }"
                    />
                    <span class="label">{{ filter.name }}</span>
                    <button
                        v-tooltip="'Copy session log as JSONL'"
                        class="row-action"
                        @click.stop="copySessionAsJsonl(filter.name)"
                    >
                        <v-icon
                            icon="mdi-content-copy"
                            size="13"
                        />
                    </button>
                    <span class="count">{{ sessionCounts.get(filter.name) ?? 0 }}</span>
                </div>
            </template>

            <template v-if="kinds.length">
                <div class="section-title">
                    Message types
                </div>
                <div
                    v-for="kind in kinds"
                    :key="kind"
                    class="filter-row"
                    @click="uiModel.toggleKind(kind)"
                >
                    <v-icon
                        class="check"
                        :class="{ 'check-on': !uiModel.hiddenKinds.value.has(kind) }"
                        :icon="uiModel.hiddenKinds.value.has(kind) ? 'mdi-checkbox-blank-outline' : 'mdi-checkbox-marked'"
                        size="16"
                    />
                    <span
                        class="kind-badge"
                        :class="{ 'kind-error': kind === 'ERR' }"
                    >{{ kind }}</span>
                    <span class="label">{{ uiModel.KIND_LABELS[kind] }}</span>
                    <span class="count">{{ uiModel.kindStats.value.get(kind) }}</span>
                </div>
            </template>

            <template v-if="uiModel.methodGroups.value.length">
                <div class="section-title">
                    Methods
                </div>
                <div class="method-search">
                    <v-icon
                        icon="mdi-magnify"
                        size="14"
                    />
                    <input
                        v-model="methodQuery"
                        placeholder="Find method"
                        spellcheck="false"
                    >
                    <button
                        v-if="methodQuery"
                        class="row-action visible"
                        @click="methodQuery = ''"
                    >
                        <v-icon
                            icon="mdi-close"
                            size="13"
                        />
                    </button>
                </div>

                <template
                    v-for="group in visibleGroups"
                    :key="group.name"
                >
                    <div
                        class="filter-row group-row"
                        @click="toggleGroup(group)"
                    >
                        <v-icon
                            class="check"
                            :class="{ 'check-on': getGroupState(group) !== 'none' }"
                            :icon="GROUP_ICONS[getGroupState(group)]"
                            size="16"
                        />
                        <span class="label">{{ group.name }}</span>
                        <button
                            class="row-action"
                            @click.stop="uiModel.showOnlyMethods(group.methods.map(method => method.name))"
                        >
                            only
                        </button>
                        <span class="count">{{ group.methods.length }}</span>
                    </div>
                    <div
                        v-for="method in group.methods"
                        :key="method.name"
                        class="filter-row method-row"
                        :title="method.name"
                        @click="uiModel.setMethodsHidden([method.name], !uiModel.hiddenMethods.value.has(method.name))"
                    >
                        <v-icon
                            class="check"
                            :class="{ 'check-on': !uiModel.hiddenMethods.value.has(method.name) }"
                            :icon="uiModel.hiddenMethods.value.has(method.name) ? 'mdi-checkbox-blank-outline' : 'mdi-checkbox-marked'"
                            size="16"
                        />
                        <span class="label"><span class="method-prefix">{{ splitMethod(method.name)[0] }}</span>{{ splitMethod(method.name)[1] }}</span>
                        <button
                            class="row-action"
                            @click.stop="uiModel.showOnlyMethods([method.name])"
                        >
                            only
                        </button>
                        <span class="count">{{ method.count }}</span>
                    </div>
                </template>
                <div
                    v-if="!visibleGroups.length"
                    class="empty-hint"
                >
                    No matching methods
                </div>
            </template>
        </div>
    </v-navigation-drawer>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useLogModel } from '~/models/log-model'
import { type MessageKind, type MethodGroup, useUiModel } from '~/models/ui-model'

type GroupState = 'all' | 'some' | 'none'

const KIND_ORDER: MessageKind[] = ['REQ', 'RES', 'ERR', 'NOT', 'LOG', 'INFO']
const GROUP_ICONS: Record<GroupState, string> = {
    all: 'mdi-checkbox-marked',
    some: 'mdi-minus-box',
    none: 'mdi-checkbox-blank-outline',
}

const logModel = useLogModel()
const uiModel = useUiModel()

const methodQuery = ref('')

const kinds = computed(() => KIND_ORDER.filter(kind => uiModel.kindStats.value.has(kind)))

const sessionCounts = computed(() => {
    const counts = new Map<string, number>()
    for (const line of logModel.parsedLines.value) {
        if (line.serverName) {
            counts.set(line.serverName, (counts.get(line.serverName) ?? 0) + 1)
        }
    }
    return counts
})

const visibleGroups = computed<MethodGroup[]>(() => {
    const query = methodQuery.value.trim().toLowerCase()
    if (!query) {
        return uiModel.methodGroups.value
    }
    return uiModel.methodGroups.value
        .map(group => ({ ...group, methods: group.methods.filter(method => method.name.toLowerCase().includes(query)) }))
        .filter(group => group.methods.length)
})

function getGroupState(group: MethodGroup): GroupState {
    const hiddenCount = group.methods.filter(method => uiModel.hiddenMethods.value.has(method.name)).length
    if (hiddenCount === 0) {
        return 'all'
    }
    return hiddenCount === group.methods.length ? 'none' : 'some'
}

function toggleGroup(group: MethodGroup) {
    uiModel.setMethodsHidden(group.methods.map(method => method.name), getGroupState(group) === 'all')
}

// Splits "textDocument/hover" into ["textDocument/", "hover"] so the prefix can be dimmed.
function splitMethod(name: string): [string, string] {
    const index = name.lastIndexOf('/')
    return index === -1 ? ['', name] : [name.slice(0, index + 1), name.slice(index + 1)]
}

async function copySessionAsJsonl(serverName: string) {
    await uiModel.copyToClipboard(logModel.getSessionAsJsonl(serverName))
}
</script>

<style lang="scss" scoped>
.filters {
  padding: 4px 6px 12px;
  font-size: 12.5px;
}

.filters-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 32px;
  padding: 0 6px;
  font-size: 13px;
  font-weight: 600;
}

.reset-button {
  border: 0;
  background: transparent;
  padding: 1px 6px;
  border-radius: 4px;
  color: rgb(var(--v-theme-primary));
  font-size: 12px;

  &:hover {
    background: rgb(var(--v-theme-row-hover));
  }
}

.section-title {
  margin: 10px 6px 2px;
  color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.filter-row {
  display: flex;
  gap: 6px;
  align-items: center;
  height: 24px;
  padding: 0 6px;
  border-radius: 4px;
  cursor: pointer;
  user-select: none;

  &:hover {
    background: rgb(var(--v-theme-row-hover));

    .row-action {
      visibility: visible;
    }
  }
}

.group-row {
  margin-top: 4px;
  font-weight: 600;
}

.method-row {
  padding-left: 20px;
}

.check {
  flex: none;
  color: rgb(var(--v-theme-on-surface), var(--v-disabled-opacity));

  &.check-on {
    color: rgb(var(--v-theme-primary));
  }
}

.label {
  overflow: hidden;
  flex: 1;
  min-width: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.method-prefix {
  color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.count {
  flex: none;
  color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-family: var(--font-mono);
  font-size: 10.5px;
}

.row-action {
  background: transparent;
  border: 0;
  flex: none;
  padding: 0 4px;
  border-radius: 3px;
  color: rgb(var(--v-theme-primary));
  font-size: 11px;
  font-weight: 400;
  visibility: hidden;

  &:hover {
    background: rgb(var(--v-theme-badge));
  }

  &.visible {
    visibility: visible;
  }
}

.swatch {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.kind-badge {
  flex: none;
  width: 32px;
  padding: 1px 0;
  border-radius: 3px;
  background: rgb(var(--v-theme-badge));
  color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 600;
  text-align: center;

  &.kind-error {
    color: rgb(var(--v-theme-error));
  }
}

.method-search {
  display: flex;
  gap: 4px;
  align-items: center;
  height: 26px;
  margin: 2px 2px 4px;
  padding: 0 6px;
  border: 1px solid rgb(var(--v-theme-row-border));
  border-radius: 5px;
  color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));

  &:focus-within {
    border-color: rgb(var(--v-theme-primary));
  }

  input {
    flex: 1;
    min-width: 0;
    border: 0;
    background: transparent;
    color: rgb(var(--v-theme-on-surface));
    font: inherit;
    outline: none;
  }
}

.empty-hint {
  padding: 6px;
  color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
</style>
