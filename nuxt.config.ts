import { resolve } from 'path'
import { defineNuxtConfig } from 'nuxt/config'
import vuetify, { transformAssetUrls } from 'vite-plugin-vuetify'

export default defineNuxtConfig({
    css: [
        'vuetify/styles',
        '@mdi/font/css/materialdesignicons.css',
        '~/assets/main.scss',
        '~/assets/formatters.scss',
    ],
    ssr: false,
    nitro: {
        prerender: {
        },
    },
    build: {
        transpile: ['vuetify'],
    },
    vite: {
        build: {
            cssMinify: 'lightningcss',
        },
        define: {
            'process.env.DEBUG': false,
        },
        plugins: [
            vuetify({ autoImport: true }),
        ],
        vue: {
            template: {
                transformAssetUrls,
            },
        },
        optimizeDeps: {
            include: [
                '@vue/devtools-core',
                '@vue/devtools-kit',
                'vue-json-pretty',
            ],
        },
    },
    // head: {
    //     title: 'LSP Log Parser',
    //     meta: [
    //         { charset: 'utf-8' },
    //         { name: 'viewport', content: 'width=device-width, initial-scale=1' },
    //         { hid: 'description', name: 'description', content: process.env.npm_package_description || '' },
    //     ],
    //     link: [
    //         { rel: 'icon', type: 'image/x-icon', href: '/favicon.png' },
    //     ],
    // },
    // loading: { color: '#fff' },
    // loadingIndicator: {
    //     name: 'pulse',
    //     color: '#3B8070',
    //     background: 'white',
    // },
    googleFonts: {
        download: true,
        families: {
            Roboto: [300, 400, 500],
        },
    },
    modules: [
        '@nuxtjs/stylelint-module',
        '@nuxtjs/google-fonts',
        '@vueuse/nuxt',
        // (_options, nuxt) => {
        //     nuxt.hooks.hook('vite:extendConfig', config => {
        //         config.plugins = config.plugins ?? []
        //         config.plugins.push(viteVuetify())
        //     })
        // },
    ],
    stylelint: {
        context: resolve(__dirname),
        lintDirtyModulesOnly: true,
        lintOnStart: false,
    },
    compatibilityDate: '2024-08-29',
})
