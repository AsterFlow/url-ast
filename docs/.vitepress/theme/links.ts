import type { Branch, Mistake, Part, Reading } from './evaluate'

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
const DECLARATION = 'ParameterDeclaration'
const VALUE = 'DefaultValue'

function decode(text: string) {
	try {
		return decodeURIComponent(text)
	} catch {
		return text
	}
}

/** Query items as spans that include the value, when there is one. */
function items(body: Branch[]): { name: string, span: Span }[] {
	return body.flatMap((node, index) => {
		if (node.kind !== DECLARATION) return []
		const next = body[index + 1]
		const end = next?.kind === VALUE ? next.span[1] : node.span[1]
		return [{ name: decode(node.text), span: [node.span[0], end] as Span }]
	})
}

function cover(spans: Span[]): Span | undefined {
	return spans.length ? [Math.min(...spans.map(([start]) => start)), Math.max(...spans.map(([, end]) => end))] : undefined
}

/** Pairs each declaration of the template with its text in the URL and its value. */
export function connect({ names, results, trees }: Reading, template: string): Link[] {
	const body = (source: 'template' | 'url', part: Part) =>
		trees.find((tree) => tree.source === source)?.branches.find((branch) => branch.part === part)?.body ?? []
	const segments = body('url', 'path')
	const pairs = items(body('url', 'query'))
	const found: { part: Part, template: Span, url?: Span }[] = [
		...body('template', 'path').flatMap(({ kind, span }, index) => {
			if (kind === 'PathSegment') return []
			const own = kind === 'CatchAllSegment' ? segments.slice(index) : segments.slice(index, index + 1)
			return [{ part: 'path' as const, template: span, url: cover(own.map((segment) => segment.span)) }]
		}),
		...items(body('template', 'query')).map(({ span: [start, end] }, index) => ({
			part: 'query' as const,
			template: [template[start - 1] === '~' ? start - 1 : start, end] as Span,
			url: cover(pairs.filter(({ name }) => name === names.query[index]).map(({ span }) => span)),
		})),
		...body('template', 'fragment').map(({ span }) => ({
			part: 'fragment' as const,
			template: span,
			url: body('url', 'fragment')[0]?.span,
		})),
	]
	const seen: Record<Part, number> = { path: 0, query: 0, fragment: 0 }
	return found.map(({ part, ...spans }, index) => {
		const name = names[part][seen[part]++] ?? ''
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
