import type { ASTNode, ErrorLog, UrlNode, UrlTemplateNode } from 'url-ast'

export type Engine = typeof import('url-ast')
export type Source = 'template' | 'url'
export type Part = 'path' | 'query' | 'fragment'

/** One error, with the text it points at cut out of the input. */
export interface Mistake {
	source: Source
	code: string
	message: string
	param?: string
	before: string
	marked: string
	after: string
}

export interface Value {
	name: string
	text: string
	type: string
}

export interface Result {
	part: Part
	call: string
	declared: boolean
	refused?: Mistake
	values: Value[]
}

/** One node of a tree, ready for the page. */
export interface Branch {
	/** Field of the parent that holds the node. The root has none. */
	field?: string
	kind: string
	text: string
	name?: string
	optional: boolean
	catchAll: boolean
	body: Branch[]
}

export interface Reading {
	mistakes: Mistake[]
	results: Result[]
	template: UrlTemplateNode
	url: UrlNode
	trees: { source: Source, root: Branch }[]
}

function mistake(source: Source, input: string, { code, message, param, start, end }: ErrorLog): Mistake {
	return {
		source,
		code,
		message,
		param,
		before: input.slice(0, start),
		marked: input.slice(start, end),
		after: input.slice(end),
	}
}

function values(read: object): Value[] {
	return Object.entries(read).map(([name, value]) => ({
		name,
		text: JSON.stringify(value),
		type: Array.isArray(value) ? 'string[]' : typeof value,
	}))
}

function branch(keys: Engine['visitorKeys'], input: string, node: ASTNode, field?: string): Branch {
	const fields = node as unknown as Record<string, ASTNode | readonly ASTNode[] | null>
	return {
		field,
		kind: node.type,
		text: input.slice(node.start, node.end),
		name: 'name' in node ? node.name : undefined,
		optional: node.type === 'Parameter' && node.optional,
		catchAll: node.type === 'Parameter' && node.catchAll,
		body: keys[node.type].flatMap((key) => [fields[key] ?? []].flat().map((child) => branch(keys, input, child, key))),
	}
}

/** Reads `url` with `template`. An empty text is left out, and results need both. */
export function evaluate({ Template, ErrorLog, visitorKeys }: Engine, template: string, url: string): Reading {
	const route = new Template(template)
	const request = route.parse(url)
	const mistakes = [
		...(template ? route.errors.map((error) => mistake('template', template, error)) : []),
		...(url ? request.errors.map((error) => mistake('url', url, error)) : []),
	]

	function result(part: Part, call: string, declared: boolean, read: () => object): Result {
		try {
			return { part, call, declared, values: values(read()) }
		} catch (error) {
			if (!(error instanceof ErrorLog)) throw error
			const refused = mistake('url', url, error)
			mistakes.push(refused)
			return { part, call, declared, refused, values: [] }
		}
	}

	const results = template && url
		? [
			result('path', 'getParams()', route.getParams().length > 0, () => request.getParams()),
			result('query', 'getSearchParams()', route.getSearchParams().size > 0, () => request.getSearchParams()),
			result('fragment', 'getFragment()', Boolean(route.getFragment()), () => request.getFragment()),
		]
		: []

	return {
		mistakes,
		results,
		template: route.ast.root,
		url: request.ast.root,
		trees: [
			...(template ? [{ source: 'template' as const, root: branch(visitorKeys, template, route.ast.root) }] : []),
			...(url ? [{ source: 'url' as const, root: branch(visitorKeys, url, request.ast.root) }] : []),
		],
	}
}
