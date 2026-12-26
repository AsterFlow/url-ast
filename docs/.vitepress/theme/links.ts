import type { BaseNode, PathNode, QueryPairNode } from 'url-ast'
import type { Mistake, Part, Reading } from './evaluate'

export type Span = [start: number, end: number]
export type State = 'read' | 'default' | 'absent' | 'refused' | 'blocked'

/** One parameter: where it is in each text and the value it gives. */
export interface Link {
	id: string
	name: string
	tint: number
	state: State
	template: Span
	url?: Span
	text?: string
	type?: string
	message?: string
}

/** A piece of a text, tinted when it belongs to a parameter. */
export interface Run {
	text: string
	link?: string
	tint?: number
	wrong?: boolean
}

const TINTS = 6

const spanOf = ({ start, end }: BaseNode): Span => [start, end]

/** The segments that count for the position of a parameter: the library skips the empty ones. */
const filled = ({ segments }: PathNode) => segments.filter(({ parts }) => parts.length)

function cover(nodes: readonly BaseNode[]): Span | undefined {
	return nodes.length ? [nodes[0]!.start, nodes.at(-1)!.end] : undefined
}

/** Pairs each declaration of the template with its text in the URL and its value. */
export function connect({ results, template, url }: Reading): Link[] {
	const segments = filled(url.path)
	const pairs: readonly QueryPairNode[] = url.query?.parameters ?? []
	const found: { part: Part, name: string, template: Span, url?: Span }[] = [
		...filled(template.path).flatMap(({ parts }, index) => parts.filter((part) => part.type === 'Parameter').map((parameter) => ({
			part: 'path' as const,
			name: parameter.name,
			template: spanOf(parameter),
			url: cover(segments.slice(index, parameter.catchAll ? undefined : index + 1)),
		}))),
		...(template.query?.parameters ?? []).map((parameter) => ({
			part: 'query' as const,
			name: parameter.name,
			template: spanOf(parameter),
			url: cover(pairs.filter(({ name }) => name === parameter.name)),
		})),
		...(template.fragment ? [{
			part: 'fragment' as const,
			name: template.fragment.value,
			template: spanOf(template.fragment),
			url: url.fragment ? spanOf(url.fragment) : undefined,
		}] : []),
	]
	return found.filter(({ name }) => name).map(({ part, name, ...spans }, index) => {
		const result = results.find((entry) => entry.part === part)
		const value = result?.values.find((entry) => entry.name === name)
		const refused = result?.refused?.param === name ? result.refused : undefined
		const state: State = refused ? 'refused' : value ? spans.url ? 'read' : 'default' : result?.refused ? 'blocked' : 'absent'
		return { id: `${part}-${index}`, name, tint: index % TINTS, state, ...spans, text: value?.text, type: value?.type, message: refused?.message }
	})
}

/** Cuts a text at the parameters and at its first error. */
export function cut(text: string, links: Link[], source: 'template' | 'url', mistakes: Mistake[]): Run[] {
	const marks = links.flatMap((link) => {
		const span = link[source]
		return span && span[1] > span[0] ? [{ span, link: link.id, tint: link.tint, wrong: source === 'url' && link.state === 'refused' }] : []
	})
	for (const { before, marked } of mistakes.filter((mistake) => mistake.source === source)) {
		const span: Span = [before.length, before.length + marked.length]
		const covered = marks.find((mark) => mark.span[0] < span[1] && span[0] < mark.span[1])
		if (covered) covered.wrong = true
		else if (marked) marks.push({ span, link: '', tint: 0, wrong: true })
	}
	const runs: Run[] = []
	let position = 0
	for (const { span: [start, end], link, tint, wrong } of marks.sort((a, b) => a.span[0] - b.span[0])) {
		if (start < position) continue
		if (start > position) runs.push({ text: text.slice(position, start) })
		runs.push({ text: text.slice(start, end), link, tint, wrong })
		position = end
	}
	if (position < text.length) runs.push({ text: text.slice(position) })
	return runs
}

/** The TypeScript type of what one part returns, as the library infers it. */
export function shape(links: Link[], part: Part, template: string): string {
	const fields = links.filter(({ id }) => id.startsWith(part)).map(({ name, template: [start, end] }) => {
		const text = template.slice(start, end)
		const type = text.match(/\.(number|boolean|array|enum)/)?.[1] ?? 'string'
		const list = type === 'array' || type === 'enum' || (part === 'path' && text.includes('...'))
		return `${name}: ${list ? 'string[]' : type}${text.startsWith('~') ? ' | undefined' : ''}`
	})
	return fields.length ? `{ ${fields.join(', ')} }` : '{}'
}
