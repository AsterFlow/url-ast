import type { ErrorLog } from 'url-ast'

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

export interface Branch {
	kind: string
	text: string
	span: [start: number, end: number]
	type?: string
	optional?: boolean
	part?: Part
	body: Branch[]
}

export interface Reading {
	mistakes: Mistake[]
	results: Result[]
	/** Declared names of each part, in the order of the template. */
	names: Record<Part, string[]>
	trees: { source: Source, branches: Branch[] }[]
}

type Tree = ReturnType<InstanceType<Engine['AST']>['toJSON']>
type TreeNode = NonNullable<Tree['path']>['body'][number]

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

function branches(input: string, tree: Tree): Branch[] {
	const branch = ({ kind, type, optional, loc, body = [] }: TreeNode): Branch => ({
		kind: String(kind),
		text: input.slice(loc.start.column, loc.end.column),
		span: [loc.start.column, loc.end.column],
		type: type === undefined ? undefined : String(type),
		optional,
		body: body.map(branch),
	})
	const { origin, path, query, fragment } = tree
	const originNodes = [origin?.protocol, origin?.hostname, origin?.port].filter((node) => node !== undefined)
	const whole: Branch['span'] = [0, input.length]
	return [
		...(origin ? [{ kind: origin.type, text: origin.value, span: whole, body: originNodes.map(branch) }] : []),
		...(path ? [{ kind: path.type, text: path.value, span: whole, part: 'path' as const, body: path.body.map(branch) }] : []),
		...(query ? [{ kind: query.type, text: query.value, span: whole, part: 'query' as const, body: query.body.map(branch) }] : []),
		...(fragment ? [{ kind: fragment.type, text: fragment.value, span: whole, part: 'fragment' as const, body: fragment.body.map(branch) }] : []),
	]
}

/** Reads `url` with `template`. An empty text is left out, and results need both. */
export function evaluate({ Template, ErrorLog }: Engine, template: string, url: string): Reading {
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
		names: { path: route.getParams(), query: [...route.getSearchParams().keys()], fragment: [route.getFragment() ?? ''] },
		trees: [
			...(template ? [{ source: 'template' as const, branches: branches(template, route.ast.toJSON(true)) }] : []),
			...(url ? [{ source: 'url' as const, branches: branches(url, request.ast.toJSON(true)) }] : []),
		],
	}
}
