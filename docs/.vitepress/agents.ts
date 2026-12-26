import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import numbers from '../data/numbers.json'

const site = 'https://asterflow.github.io/url-ast'

/** What the charts of the performance page show, as a table: they are drawn in the browser. */
function results(onlyLosses: boolean): string {
	const rows = numbers.cases.flatMap(({ method, input, runtime, times }) => {
		const sorted = Object.entries(times as Record<string, number>).sort(([, a], [, b]) => a - b)
		const own = times['url-ast']
		const shown = onlyLosses ? sorted.filter(([, time]) => time <= own) : sorted
		if (shown.length < (onlyLosses ? 2 : 1)) return []
		return `| ${method} | \`${input}\` | ${runtime} | ${shown.map(([name, time]) => `${name} ${Math.round(time)}`).join(', ')} |`
	})
	return ['| Case | URL | Runtime | ns per read, fastest first |', '| --- | --- | --- | --- |', ...rows].join('\n')
}

/** Turns what only VitePress understands into plain Markdown, in the files that AI agents read. */
export function cleanMarkdown(folder: string): void {
	const files = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((file) => /\.md$|^llms.*\.txt$/.test(file))
	const pages = new Set(files.filter((file) => file.endsWith('.md')).map((file) => `/${file.slice(0, -3)}`))
	for (const file of files) {
		const path = join(folder, file)
		writeFileSync(path, readFileSync(path, 'utf8')
			.replace(/^(#{1,6} .*?) *\{#[^}]*\}$/gm, '$1')
			.replace(/^::: ?(code-group)?\n\n?/gm, '')
			.replace(/\]\((\/[\w/-]*)(#[\w-]+)?\)/g, (_, page: string, anchor = '') => `](${site}${page}${pages.has(page) ? '.md' : ''}${anchor})`)
			.replace('RESULTS_TABLE', () => results(false))
			.replace('LOSSES_TABLE', () => results(true)))
	}
}
