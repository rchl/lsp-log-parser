import { createVuetify } from 'vuetify'

const vuetify = createVuetify({
    ssr: true,
    theme: {
        // Follows the OS preference until the user picks one explicitly.
        defaultTheme: 'system',
        themes: {
            light: {
                dark: false,
                colors: {
                    background: '#fafafa',
                    surface: '#ffffff',
                    badge: '#eef0f3',
                    primary: '#2563eb',
                    error: '#dc2626',
                    client: '#2563eb',
                    server: '#b45309',
                    'row-border': '#eceef1',
                    'row-hover': '#f3f4f6',
                    'row-selected': '#e0eaff',
                    'row-pair': '#fff4cc',
                    'row-error': '#fef2f2',
                },
            },
            dark: {
                dark: true,
                colors: {
                    background: '#16181c',
                    surface: '#1c1f24',
                    badge: '#2a2f36',
                    primary: '#6ea2ff',
                    error: '#f87171',
                    client: '#6ea2ff',
                    server: '#f0a64a',
                    'row-border': '#2a2e35',
                    'row-hover': '#24282e',
                    'row-selected': '#23324d',
                    'row-pair': '#3a3420',
                    'row-error': '#331c1e',
                },
            },
        },
    },
    defaults: {
        // Shrink component boxes (buttons, app bar, inputs, lists, …) a notch.
        // Pairs with the reduced root font size in assets/main.scss, which
        // scales the text/labels.
        global: {
            density: 'compact',
        },
    },
})

export default defineNuxtPlugin(nuxtApp => {
    nuxtApp.vueApp.use(vuetify)
})
