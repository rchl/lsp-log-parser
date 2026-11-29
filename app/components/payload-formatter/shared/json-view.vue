<template>
    <span
        v-if="isPrimitive"
        class="fmt-mono"
    >{{ JSON.stringify(data) }}</span>
    <vue-json-pretty
        v-else
        :data="data as any"
        :deep="deep"
        show-icon
        :show-line="false"
        :show-double-quotes="false"
        :highlight-mouseover-node="false"
        :theme="theme.current.value.dark ? 'dark' : 'light'"
    />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useTheme } from 'vuetify'
import VueJsonPretty from 'vue-json-pretty'

const props = withDefaults(defineProps<{
    data: unknown
    deep?: number
}>(), {
    deep: Infinity,
})

const theme = useTheme()
const isPrimitive = computed(() => typeof props.data !== 'object' || props.data === null)
</script>
