import { fileURLToPath } from 'node:url'
import { transformerTwoslash } from '@shikijs/vitepress-twoslash'
import { defineConfig, type DefaultTheme } from 'vitepress'
import llms from 'vitepress-plugin-llms'
import { cleanMarkdown } from './agents'
import numbers from '../data/numbers.json'
import { english, portuguese, searchPortuguese, type Labels } from './labels'

if (process.env.DOCS_RELEASE === '1' && numbers.status === 'pending') {
	throw new Error('docs/data/numbers.json has "status": "pending". Write the final measurements before a release build (DOCS_RELEASE=1).')
}

const types = fileURLToPath(new URL('../../dist/types/index.d.ts', import.meta.url))
const repository = 'https://github.com/AsterFlow/url-ast'

function sidebar(labels: Labels, root: string): DefaultTheme.SidebarItem[] {
	return labels.groups.map(({ text, pages }) => ({
		text,
		items: pages.map(([name, link]) => ({ text: name, link: root + link })),
	}))
}

function theme(labels: Labels, root: string): DefaultTheme.Config {
	return {
		nav: labels.nav.map(([text, link]) => ({ text, link: root + link })),
		sidebar: sidebar(labels, root),
		editLink: { pattern: `${repository}/edit/main/docs/:path`, text: labels.edit },
		...labels.theme,
	}
}

export default defineConfig({
	title: 'url-ast',
	base: '/url-ast/',
	cleanUrls: true,
	appearance: 'dark',
	/** Before the first paint, so a page in the Blood style does not flash. */
	head: [['script', {}, "try{localStorage.getItem('url-ast-blood')&&document.documentElement.classList.add('blood')}catch{}"]],
	markdown: {
		/** Every TypeScript example is compiled, and its types show when a name is pointed at. */
		codeTransformers: [transformerTwoslash({
			explicitTrigger: false,
			langs: ['ts', 'js'],
			jsdoc: false,
			twoslashOptions: {
				compilerOptions: {
					strict: true,
					allowJs: true,
					lib: ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
					types: ['node', 'bun'],
					paths: { 'url-ast': [types], 'url-ast/browser': [types] },
				},
			},
		})],
	},
	buildEnd: ({ outDir }) => cleanMarkdown(outDir),
	vite: {
		/** The English pages as Markdown for AI agents: `llms.txt`, `llms-full.txt` and one `.md` for each page. */
		plugins: [llms({
			domain: 'https://asterflow.github.io',
			ignoreFiles: ['index.md', 'playground.md', 'pt-BR/**', 'project/contribute.md', 'project/internals.md'],
			sidebar: sidebar(english, '/'),
			title: 'url-ast',
			description: english.description,
			details: 'These pages describe version 6. Create a template with `new Template(template)` and read a URL with `template.parse(url)`. `new Analyze(...)`, from version 5, is deprecated. Most tasks need only two pages: Template syntax, and Use with a router or server. In a browser, read Browser and edge too.',
		})],
		resolve: {
			alias: { 'url-ast': fileURLToPath(new URL('../../dist/browser/browser.js', import.meta.url)) },
		},
	},
	themeConfig: {
		search: { provider: 'local', options: { locales: { 'pt-BR': searchPortuguese } } },
		socialLinks: [{ icon: 'github', link: repository }],
	},
	locales: {
		root: { label: 'English', lang: 'en-US', description: english.description, themeConfig: theme(english, '/') },
		'pt-BR': { label: 'Português (Brasil)', lang: 'pt-BR', description: portuguese.description, themeConfig: theme(portuguese, '/pt-BR/') },
	},
})
