<template>
    <div class="fmt">
        <div class="fmt-header">
            <span>{{ items.length }} {{ items.length === 1 ? 'item' : 'items' }}</span>
            <span
                v-if="isIncomplete"
                class="severity-warning"
            >incomplete</span>
            <span v-if="hasDefaults">with item defaults</span>
        </div>
        <input
            v-if="items.length > 10"
            v-model="query"
            class="fmt-input"
            placeholder="Filter items"
            spellcheck="false"
        >
        <table class="fmt-table">
            <thead>
                <tr><th>Kind</th><th>Label</th><th>Detail</th><th>Sort</th></tr>
            </thead>
            <tbody>
                <template
                    v-for="entry in visibleItems"
                    :key="entry.index"
                >
                    <tr
                        class="fmt-row-clickable"
                        :class="{ 'fmt-row-active': expanded === entry.index }"
                        @click="expanded = expanded === entry.index ? null : entry.index"
                    >
                        <td>
                            <span
                                v-if="entry.item.kind"
                                class="fmt-badge"
                            >{{ COMPLETION_KINDS[entry.item.kind] ?? entry.item.kind }}</span>
                        </td>
                        <td>
                            <span :class="{ deprecated: entry.item.deprecated || entry.item.tags?.includes(1) }">{{ entry.item.label }}</span>
                            <span
                                v-if="entry.item.labelDetails"
                                class="fmt-muted"
                            >{{ entry.item.labelDetails.detail }} {{ entry.item.labelDetails.description }}</span>
                        </td>
                        <td class="fmt-muted detail-cell">
                            {{ entry.item.detail }}
                        </td>
                        <td class="fmt-muted fmt-mono">
                            {{ entry.item.sortText }}
                        </td>
                    </tr>
                    <tr v-if="expanded === entry.index">
                        <td
                            colspan="4"
                            class="pa-0"
                        >
                            <completion-item-detail :item="entry.item" />
                        </td>
                    </tr>
                </template>
            </tbody>
        </table>
        <div
            v-if="matchingItems.length > visibleItems.length"
            class="fmt-empty"
        >
            {{ matchingItems.length - visibleItems.length }} more items.
            <span
                class="fmt-link"
                @click="limit += 500"
            >Show more</span>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type lsp from 'vscode-languageserver-protocol'
import CompletionItemDetail from './shared/completion-item-detail.vue'
import type { Message } from '~/models/log-model'
import { COMPLETION_KINDS } from '~/models/lsp-format'

const props = defineProps<{
    message: Message
    payload: unknown
}>()

const query = ref('')
const expanded = ref<number | null>(null)
const limit = ref(300)

const list = computed(() => Array.isArray(props.payload)
    ? { isIncomplete: false, items: props.payload as lsp.CompletionItem[] }
    : props.payload as lsp.CompletionList)
const items = computed(() => list.value.items ?? [])
const isIncomplete = computed(() => list.value.isIncomplete)
const hasDefaults = computed(() => Boolean(list.value.itemDefaults))

const matchingItems = computed(() => {
    const text = query.value.trim().toLowerCase()
    return items.value
        .map((item, index) => ({ item, index }))
        .filter(({ item }) => !text || item.label.toLowerCase().includes(text) || item.filterText?.toLowerCase().includes(text))
})
const visibleItems = computed(() => matchingItems.value.slice(0, limit.value))
</script>

<style lang="scss" scoped>
.deprecated {
  text-decoration: line-through;
}

.detail-cell {
  overflow: hidden;
  max-width: 220px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
