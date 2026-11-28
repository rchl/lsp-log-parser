<template>
    <v-app-bar>
        <v-app-bar-nav-icon
            class="mr-2"
            @click.stop="uiModel.toggleDrawer()"
        />

        <v-btn
            class="mr-2"
            variant="elevated"
            :disabled="remoteModel.enabled.value"
            @click="openLogDialog"
        >
            Open log
            <v-tooltip
                activator="parent"
                location="bottom"
            >
                Open log text (cmdOrCtrl-O)
            </v-tooltip>
        </v-btn>
        <log-dialog />

        <v-btn
            :prepend-icon="remoteModel.connected.value ? 'mdi-lan-disconnect' : 'mdi-lan-connect'"
            class="mr-2"
            color="primary"
            :variant="remoteModel.connected.value ? 'elevated' : 'outlined'"
            @click="toggleRemoteConnection"
        >
            Remote
            <v-tooltip
                activator="parent"
                location="bottom"
            >
                {{ remoteModel.connected.value ? 'Disconnect from remote' : 'Connect to remote websocket server' }} (cmdOrCtrl-D)
            </v-tooltip>
        </v-btn>
        <remote-connection-dialog />

        <v-btn
            :prepend-icon="remoteModel.paused.value ? 'mdi-play' : 'mdi-pause'"
            class="mr-2"
            color="primary"
            :variant="remoteModel.paused.value ? 'elevated' : 'outlined'"
            :disabled="!remoteModel.connected.value"
            @click="remoteModel.paused.value = !remoteModel.paused.value"
        >
            {{ remoteModel.paused.value ? 'Resume' : 'Pause' }}
            <v-tooltip
                activator="parent"
                location="bottom"
            >
                {{ remoteModel.paused.value ? 'Resume processing incoming messages' : 'Pause processing incoming messages (messages received while paused are discarded)' }}
            </v-tooltip>
        </v-btn>

        <v-btn
            class="mr-2"
            :disabled="logModel.parsedLines.value.length === 0"
            location="bottom right"
            color="primary"
            variant="outlined"
            @click="clearLogMessages"
        >
            <v-icon>mdi-playlist-remove</v-icon>
            <v-tooltip
                activator="parent"
                location="bottom"
            >
                Clear log view (cmdOrCtrl-X);
            </v-tooltip>
        </v-btn>

        <v-spacer />

        <v-text-field
            ref="filterField"
            v-model="uiModel.queryText.value"
            class="mr-2"
            :disabled="!logModel.parsedLines.value.length"
            placeholder="Filter by text ('/' to focus)"
            persistent-placeholder
            hide-details
            clearable
            prepend-inner-icon="mdi-magnify"
        />

        <v-btn
            v-tooltip:bottom="`Theme: ${themeLabel}`"
            class="ml-2"
            :icon="themeIcon"
            @click="cycleTheme"
        />
        <v-btn
            class="ml-2"
            ripple
            icon
            href="https://microsoft.github.io/language-server-protocol/specification"
            target="_blank"
        >
            <v-icon>
                mdi-file-document-outline
            </v-icon>
            <v-tooltip
                activator="parent"
                location="bottom"
            >
                LSP specification
            </v-tooltip>
        </v-btn>
        <v-btn
            class="ml-2"
            ripple
            icon
            href="https://github.com/rchl/lsp-log-parser"
            target="_blank"
        >
            <v-icon>
                mdi-github
            </v-icon>
            <v-tooltip
                activator="parent"
                location="bottom"
            >
                Check out the source code
            </v-tooltip>
        </v-btn>
    </v-app-bar>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useLocalStorage, useMagicKeys } from '@vueuse/core'
import { useTheme } from 'vuetify'
import { useRemoteModel } from '~/models/remote-model'
import { useLogModel } from '~/models/log-model'
import { useUiModel } from '~/models/ui-model'

useMagicKeys({
    passive: false,
    onEventFired(e) {
        if (e.key === '/' && e.type === 'keydown') {
            if ((e.target as HTMLElement).tagName === 'INPUT') {
                return
            }
            e.preventDefault()
            focusSearchField()
        } else if (e.metaKey && ['x', 'd', 'o'].includes(e.key) && e.type === 'keydown') {
            e.preventDefault()
            if (e.key === 'x') {
                clearLogMessages()
            } else if (e.key === 'd') {
                toggleRemoteConnection()
            } else if (e.key === 'o') {
                openLogDialog()
            }
        }
    },
})

function openLogDialog() {
    uiModel.logDialogVisible.value = true
}

function clearLogMessages() {
    logModel.clearMessages()
}

function toggleRemoteConnection() {
    remoteModel.enabled.value = !remoteModel.enabled.value
}

const filterField = ref<HTMLElement | null>(null)

function focusSearchField() {
    const filterComponent = filterField.value
    if (filterComponent) {
        filterComponent.focus()
    }
}

const THEMES = ['system', 'light', 'dark'] as const
const THEME_ICONS: Record<string, string> = {
    system: 'mdi-theme-light-dark',
    light: 'mdi-white-balance-sunny',
    dark: 'mdi-weather-night',
}

const theme = useTheme()
const themePreference = useLocalStorage<string>('lsp-log-parser:theme', 'system')
const themeIcon = computed(() => THEME_ICONS[themePreference.value] ?? THEME_ICONS.system)
const themeLabel = computed(() => themePreference.value)

watch(themePreference, name => {
    void theme.change(THEMES.includes(name as typeof THEMES[number]) ? name : 'system')
}, { immediate: true })

function cycleTheme() {
    const index = THEMES.indexOf(themePreference.value as typeof THEMES[number])
    themePreference.value = THEMES[(index + 1) % THEMES.length] ?? 'system'
}

const logModel = useLogModel()
const remoteModel = useRemoteModel()
const uiModel = useUiModel()
const route = useRoute()
const router = useRouter()

onMounted(() => {
    if (remoteModel.isConnectionParamsInUrl(route.hash)) {
        void router.replace({ hash: '' })
    }
})
</script>
