import TwoslashFloatingVue from '@shikijs/vitepress-twoslash/client'
import type { Theme } from 'vitepress'
import DefaultTheme from 'vitepress/theme-without-fonts'
import Layers from './Layers.vue'
import Layout from './Layout.vue'
import Playground from './Playground.vue'
import '@shikijs/vitepress-twoslash/style.css'
import './style.css'
import './layers.css'
import './blood.css'

export default {
	extends: DefaultTheme,
	Layout,
	enhanceApp({ app }) {
		app.use(TwoslashFloatingVue)
		app.component('Layers', Layers)
		app.component('Playground', Playground)
	},
} satisfies Theme
