import { describe, expect, expectTypeOf, test } from 'bun:test'
import {
	Analyze,
	parse,
	parseAndAnalyze,
	parseUrl,
	Template,
	walk,
	type AnalyzeChain,
	type ASTNode,
	type AuthorityNode,
	type ErrorLog,
	type InvalidNode,
	type ItemNode,
	type LiteralNode,
	type ParameterNode,
	type ParseMode,
	type PartNode,
	type PathNode,
	type PathSegmentNode,
	type QueryNode,
	type QueryPairNode,
	type TypeAnnotationNode,
	type TypeName,
	type UrlNode,
	type UrlTemplateNode,
} from '../src'

const input = 'https://h:1/:id.enum[a]=b?q#f'

function literal(start: number, raw: string, value = raw): LiteralNode {
	return { type: 'Literal', start, end: start + raw.length, value, raw }
}

function invalid(start: number, raw: string): InvalidNode {
	return { type: 'Invalid', start, end: start + raw.length, raw }
}

function parameter(start: number, end: number, name: string, fields: Partial<ParameterNode> = {}): ParameterNode {
	return { type: 'Parameter', start, end, name, optional: false, catchAll: false, typeAnnotation: null, default: null, ...fields }
}

function annotation(start: number, end: number, name: TypeName, members: LiteralNode[] | null = null): TypeAnnotationNode {
	return { type: 'TypeAnnotation', start, end, name, members }
}

function pair(start: number, end: number, name: string, value: LiteralNode | null): QueryPairNode {
	return { type: 'QueryPair', start, end, name, value }
}

function segment(start: number, end: number, ...parts: PartNode[]): PathSegmentNode {
	return { type: 'PathSegment', start, end, parts }
}

function path(start: number, end: number, ...segments: PathSegmentNode[]): PathNode {
	return { type: 'Path', start, end, segments }
}

function query(start: number, end: number, ...parameters: ItemNode[]): QueryNode {
	return { type: 'Query', start, end, parameters }
}

const root: UrlTemplateNode = {
	type: 'UrlTemplate', start: 0, end: 29, raw: input,
	scheme: literal(0, 'https'),
	authority: { type: 'Authority', start: 8, end: 11, userinfo: null, host: literal(8, 'h'), port: literal(10, '1') },
	path: path(11, 25, segment(12, 25, parameter(12, 25, 'id', {
		typeAnnotation: annotation(16, 23, 'enum', [literal(21, 'a')]),
		default: literal(24, 'b'),
	}))),
	query: { type: 'Query', start: 26, end: 27, parameters: [parameter(26, 27, 'q')] },
	fragment: literal(28, 'f'),
}

/** Type and text of each visited node. */
function visited(skip?: ASTNode['type']): string[] {
	const seen: string[] = []
	walk(root, (node) => {
		seen.push(`${node.type} ${input.slice(node.start, node.end)}`)
		return node.type !== skip
	})
	return seen
}

describe('walk', () => {
	test('visits the nodes in text order', () => {
		expect(visited()).toEqual([
			`UrlTemplate ${input}`,
			'Literal https',
			'Authority h:1',
			'Literal h',
			'Literal 1',
			'Path /:id.enum[a]=b',
			'PathSegment :id.enum[a]=b',
			'Parameter :id.enum[a]=b',
			'TypeAnnotation enum[a]',
			'Literal a',
			'Literal b',
			'Query q',
			'Parameter q',
			'Literal f',
		])
	})

	test('skips the children of a node when enter returns false', () => {
		expect(visited('Path')).toEqual([
			`UrlTemplate ${input}`,
			'Literal https',
			'Authority h:1',
			'Literal h',
			'Literal 1',
			'Path /:id.enum[a]=b',
			'Query q',
			'Parameter q',
			'Literal f',
		])
	})
})

interface Layers {
	scheme?: LiteralNode
	authority?: AuthorityNode
	path?: PathNode
	query?: QueryNode
	fragment?: LiteralNode
}

type Case = [input: string, mode: ParseMode, layers: Layers, errors: [code: string, start: number, end: number][]]

/** Checks the whole tree, with the layers that `layers` leaves out absent, and the errors. */
function expectTree(...[input, mode, layers, errors]: Case) {
	const ast = parse(input, { mode })
	expect<object>(ast.root).toStrictEqual({
		type: mode === 'url' ? 'Url' : 'UrlTemplate', start: 0, end: input.length, raw: input,
		scheme: null, authority: null, path: path(0, 0), query: null, fragment: null,
		...layers,
	})
	expect(ast.errors.map(({ code, start, end }) => [code, start, end])).toEqual(errors)
}

const users = segment(1, 6, literal(1, 'users'))

describe('root', () => {
	test.each<Case>([
		['#top', 'template', { fragment: literal(1, 'top') }, []],
		['https://u:p@h.com:80/', 'url', {
			scheme: literal(0, 'https'),
			authority: { type: 'Authority', start: 8, end: 20, userinfo: literal(8, 'u:p'), host: literal(12, 'h.com'), port: literal(18, '80') },
			path: path(20, 21),
		}, []],
		['/v*', 'template', { path: path(0, 3, segment(1, 3, literal(1, 'v'), { type: 'Wildcard', start: 2, end: 3 })) }, []],
		['/:~id.number=5', 'template', {
			path: path(0, 14, segment(1, 14, parameter(1, 14, 'id', { optional: true, typeAnnotation: annotation(6, 12, 'number'), default: literal(13, '5') }))),
		}, []],
		['/:r.enum[a,b]', 'template', {
			path: path(0, 13, segment(1, 13, parameter(1, 13, 'r', { typeAnnotation: annotation(4, 13, 'enum', [literal(9, 'a'), literal(11, 'b')]) }))),
		}, []],
		['/*', 'template', { path: path(0, 2, segment(1, 2, { type: 'Wildcard', start: 1, end: 2 })) }, []],
		['/s?', 'template', { path: path(0, 2, segment(1, 2, literal(1, 's'))), query: query(3, 3) }, []],
		['/s?a=', 'url', { path: path(0, 2, segment(1, 2, literal(1, 's'))), query: query(3, 5, pair(3, 5, 'a', literal(5, ''))) }, []],
		['/users/:id', 'template', { path: path(0, 10, users, segment(7, 10, parameter(7, 10, 'id'))) }, []],
		['/users/:id.number?~tab=posts#frag', 'template', {
			path: path(0, 17, users, segment(7, 17, parameter(7, 17, 'id', { typeAnnotation: annotation(11, 17, 'number') }))),
			query: query(18, 28, parameter(18, 28, 'tab', { optional: true, default: literal(23, 'posts') })),
			fragment: literal(29, 'frag'),
		}, []],
		['/users/42?tab=info', 'url', {
			path: path(0, 9, users, segment(7, 9, literal(7, '42'))),
			query: query(10, 18, pair(10, 18, 'tab', literal(14, 'info'))),
		}, []],
		['https://example.com:8443/a//b?x&y=', 'url', {
			scheme: literal(0, 'https'),
			authority: { type: 'Authority', start: 8, end: 24, userinfo: null, host: literal(8, 'example.com'), port: literal(20, '8443') },
			path: path(24, 29, segment(25, 26, literal(25, 'a')), segment(27, 27), segment(28, 29, literal(28, 'b'))),
			query: query(30, 34, pair(30, 31, 'x', null), pair(32, 34, 'y', literal(34, ''))),
		}, []],
		['/[...path]?sort.enum[asc,desc]=asc', 'template', {
			path: path(0, 10, segment(1, 10, parameter(1, 10, 'path', { catchAll: true }))),
			query: query(11, 34, parameter(11, 34, 'sort', {
				typeAnnotation: annotation(16, 30, 'enum', [literal(21, 'asc'), literal(25, 'desc')]),
				default: literal(31, 'asc'),
			})),
		}, []],
		['/:id.int/[x', 'template', {
			path: path(0, 11, segment(1, 8, parameter(1, 8, 'id', { typeAnnotation: invalid(5, 'int') })), segment(9, 11, invalid(9, '[x'))),
		}, [['E_INVALID_SYNTAX', 5, 8], ['E_INVALID_SYNTAX', 9, 11]]],
	])('builds %j as a %s', expectTree)

	test.each<Case>([
		['', 'template', {}, []],
		['', 'url', {}, []],
		['/[id', 'template', { path: path(0, 4, segment(1, 4, invalid(1, '[id'))) }, [['E_INVALID_SYNTAX', 1, 4]]],
		['/[]', 'template', { path: path(0, 3, segment(1, 3, invalid(1, '[]'))) }, [['E_INVALID_SYNTAX', 2, 2]]],
		['/[a[b]]', 'template', { path: path(0, 7, segment(1, 7, invalid(1, '[a[b]]'))) }, [['E_INVALID_SYNTAX', 2, 6]]],
		['/:id.int', 'template', { path: path(0, 8, segment(1, 8, parameter(1, 8, 'id', { typeAnnotation: invalid(5, 'int') }))) }, [['E_INVALID_SYNTAX', 5, 8]]],
		['/:id.', 'template', { path: path(0, 5, segment(1, 5, parameter(1, 5, 'id', { typeAnnotation: invalid(5, '') }))) }, [['E_INVALID_SYNTAX', 4, 5]]],
		['/:r.array[a,b]', 'template', {
			path: path(0, 14, segment(1, 14, parameter(1, 14, 'r', { typeAnnotation: annotation(4, 14, 'array') }))),
		}, [['E_INVALID_SYNTAX', 9, 14]]],
		['example.com', 'template', { query: query(0, 11, parameter(0, 11, 'example', { typeAnnotation: invalid(8, 'com') })) }, [['E_INVALID_SYNTAX', 8, 11]]],
		['/:', 'template', { path: path(0, 2, segment(1, 2, parameter(1, 2, ''))) }, [['E_INVALID_SYNTAX', 1, 2]]],
		['/s?~', 'template', {
			path: path(0, 2, segment(1, 2, literal(1, 's'))), query: query(3, 4, parameter(3, 4, '', { optional: true })),
		}, [['E_INVALID_SYNTAX', 3, 4]]],
		['/s?=x', 'template', {
			path: path(0, 2, segment(1, 2, literal(1, 's'))), query: query(3, 5, parameter(3, 5, '', { default: literal(4, 'x') })),
		}, [['E_INVALID_SYNTAX', 3, 5]]],
		['/:id(\\d+)', 'template', { path: path(0, 9, segment(1, 9, parameter(1, 9, 'id(\\d+)'))) }, [['E_INVALID_SYNTAX', 1, 9]]],
		['/:id=', 'template', { path: path(0, 5, segment(1, 5, parameter(1, 5, 'id', { default: literal(5, '') }))) }, []],
		['/a//b', 'template', {
			path: path(0, 5, segment(1, 2, literal(1, 'a')), segment(3, 3), segment(4, 5, literal(4, 'b'))),
		}, [['E_CONSECUTIVE_SLASHES', 3, 4]]],
		['/a//b', 'url', { path: path(0, 5, segment(1, 2, literal(1, 'a')), segment(3, 3), segment(4, 5, literal(4, 'b'))) }, []],
		['/a?x&b', 'url', { path: path(0, 2, segment(1, 2, literal(1, 'a'))), query: query(3, 6, pair(3, 4, 'x', null), pair(5, 6, 'b', null)) }, []],
		['a=1&b=2', 'template', {
			query: query(0, 7, parameter(0, 3, 'a', { default: literal(2, '1') }), parameter(4, 7, 'b', { default: literal(6, '2') })),
		}, []],
		['a=1&b=2', 'url', {
			authority: { type: 'Authority', start: 0, end: 7, userinfo: null, host: literal(0, 'a=1&b=2'), port: null },
			path: path(7, 7),
		}, []],
	])('builds the unusual input %j as a %s', expectTree)

	test.each<ParseMode>(['template', 'url'])('has an empty path above 65535 characters as a %s', (mode) => {
		expectTree('/'.padEnd(65_536, 'a'), mode, {}, [['E_INPUT_TOO_LONG', 0, 0]])
	})

	test('refuses an input that is not a text', () => {
		expect(() => parse(42 as never)).toThrow(TypeError)
	})

	test.each<Case>([
		['https://u%20:p@h%20:8%30/a%20b?x%79=1+%2B#c%20d', 'url', {
			scheme: literal(0, 'https'),
			authority: { type: 'Authority', start: 8, end: 24, userinfo: literal(8, 'u%20:p'), host: literal(15, 'h%20'), port: literal(20, '8%30') },
			path: path(24, 30, segment(25, 30, literal(25, 'a%20b', 'a b'))),
			query: query(31, 41, pair(31, 41, 'xy', literal(36, '1+%2B', '1++'))),
			fragment: literal(42, 'c%20d', 'c d'),
		}, []],
		['/:n%61me=a%20b/:r.enum[a%20b]', 'template', {
			path: path(0, 29,
				segment(1, 14, parameter(1, 14, 'name', { default: literal(9, 'a%20b', 'a b') })),
				segment(15, 29, parameter(15, 29, 'r', { typeAnnotation: annotation(18, 29, 'enum', [literal(23, 'a%20b')]) }))),
		}, []],
		['/%41%zz?%41%zz=%ff#%41%', 'url', {
			path: path(0, 7, segment(1, 7, literal(1, '%41%zz'))),
			query: query(8, 18, pair(8, 18, '%41%zz', literal(15, '%ff'))),
			fragment: literal(19, '%41%'),
		}, []],
		['/\u{1F600}/%F0%9F%98%80', 'url', {
			path: path(0, 16, segment(1, 3, literal(1, '\u{1F600}')), segment(4, 16, literal(4, '%F0%9F%98%80', '\u{1F600}'))),
		}, []],
		['/\uD800?\uD800=%41\uD800', 'url', {
			path: path(0, 2, segment(1, 2, literal(1, '\uD800', '\uFFFD'))),
			query: query(3, 9, pair(3, 9, '\uFFFD', literal(5, '%41\uD800', 'A\uFFFD'))),
		}, []],
	])('decodes the texts of %j as a %s', expectTree)
})

/** Raise with `FUZZ_ITERATIONS=1000000 bun test test/tree.test.ts` for a long run. */
const ITERATIONS = Number(process.env.FUZZ_ITERATIONS ?? 5000)
const PIECES = [...'//::[]~.=&;?#*,@+ \uFEFF', ':id', ':a', '[id]', '[[id]]', '[...s]', '[[...s]]', '.number', '.enum[a,b]', '.enum[', '.int', '=5',
	'a', 'b=', '&a=', '&b&', 'https://', 'h:80', '%61', '%2541', '%C3%A9', '%EF%BB%BF', '%zz', '%ff', '%', 'é', '\u{1F600}', '\uD800']

/** The same texts in every run, each one from `turn` alone. */
function randomInput(turn: number): string {
	const pick = (index: number, limit: number) => Bun.hash.xxHash32(`${turn} ${index}`) % limit
	return Array.from({ length: 1 + pick(0, 16) }, (_, index) => PIECES[pick(index + 1, PIECES.length)]).join('')
}

function decodeOrRaw(text: string): string {
	try {
		return decodeURIComponent(text).toWellFormed()
	} catch {
		return text.toWellFormed()
	}
}

function expectRules(input: string, tree: UrlNode | UrlTemplateNode) {
	const ends = new Map<ASTNode, number>()
	walk(tree, (node, parent) => {
		expect(node.start).toBeGreaterThanOrEqual(parent ? ends.get(parent) ?? parent.start : 0)
		expect(node.end).toBeGreaterThanOrEqual(node.start)
		expect(node.end).toBeLessThanOrEqual(parent?.end ?? input.length)
		if (parent) ends.set(parent, node.end)
		if ('raw' in node) expect(node.raw).toBe(input.slice(node.start, node.end))
	})
	expect(JSON.parse(JSON.stringify(tree))).toStrictEqual(tree)
}

/** Whether `node` holds one of the malformed escapes that `errors` lists. Its text is not a value for the library. */
function isMalformed(node: ASTNode, errors: ErrorLog[]): boolean {
	return errors.some(({ code, start, end }) => code === 'E_DECODE_URI' && start >= node.start && end <= node.end)
}

function expectNames(input: string) {
	const template = new Template(input)
	const names = new Set<string>()
	walk(template.ast.root.path, (node) => {
		if (node.type !== 'Parameter') return
		if (isMalformed(node, template.errors)) expect(input.slice(node.start, node.end).toWellFormed()).toContain(node.name)
		else names.add(node.name)
	})
	// A missing name is an error, and `getParams()` lists it only when a type follows.
	names.delete('')
	expect<string[]>([...names]).toEqual(template.getParams().filter((name) => name !== ''))
}

function expectPairs(input: string) {
	const url = parseUrl(input)
	const search = url.getSearchParams()
	const pairs = new Map<string, string | string[]>()
	for (const node of url.ast.root.query?.parameters ?? []) {
		const { name, value, start, end } = node
		expect(name).toBe(decodeOrRaw(input.slice(start, value ? value.start - 1 : end)))
		if (value) expect(value.value).toBe(decodeOrRaw(value.raw))
		if (name === '' || isMalformed(node, url.errors)) continue
		const text = value?.value ?? ''
		const known = pairs.get(name)
		pairs.set(name, known === undefined ? text : [known, text].flat())
	}
	expect<unknown>([...pairs]).toEqual([...search])
}

describe('random inputs', () => {
	const rules: [rule: string, check: (input: string) => void][] = [
		['keep each node in its place and survive JSON as a template', (input) => expectRules(input, parse(input).root)],
		['keep each node in its place and survive JSON as a URL', (input) => expectRules(input, parseUrl(input).ast.root)],
		['have the parameter names of getParams()', expectNames],
		['have the query pairs of getSearchParams()', expectPairs],
	]

	test.each(rules)('%s', (_, check) => {
		for (let turn = 0; turn < ITERATIONS; turn++) {
			const input = randomInput(turn)
			try {
				check(input)
			} catch (error) {
				throw new Error(`Input ${JSON.stringify(input)}`, { cause: error })
			}
		}
	}, 600_000)
})

describe('type of root', () => {
	const template = new Template('/users/:id')

	test('is a template without a base', () => {
		expectTypeOf(parse('/a').root).toEqualTypeOf<UrlTemplateNode>()
		expectTypeOf(parse('/a', { mode: 'template' }).root).toEqualTypeOf<UrlTemplateNode>()
		expectTypeOf(template.ast.root).toEqualTypeOf<UrlTemplateNode>()
		expectTypeOf(Template.fromBuffer(template.getBuffer()).ast.root).toEqualTypeOf<UrlTemplateNode>()
		expectTypeOf(new Analyze('/a').ast.root).toEqualTypeOf<UrlTemplateNode>()
	})

	test('is a URL with a base or the mode of a URL', () => {
		expectTypeOf(parse('/a', { mode: 'url' }).root).toEqualTypeOf<UrlNode>()
		expectTypeOf(parseUrl('/a').ast.root).toEqualTypeOf<UrlNode>()
		expectTypeOf(template.parse('/a').ast.root).toEqualTypeOf<UrlNode>()
		expectTypeOf(new Analyze('/a', { mode: 'url' }).ast.root).toEqualTypeOf<UrlNode>()
		const base = new Analyze('/:id')
		expectTypeOf(new Analyze('/a', base).ast.root).toEqualTypeOf<UrlNode>()
		expectTypeOf(Analyze.create('/a', base).ast.root).toEqualTypeOf<UrlNode>()
		expectTypeOf(parseAndAnalyze('/a', base).ast.root).toEqualTypeOf<UrlNode>()
	})

	test('is either one when the type does not tell', () => {
		const base = new Analyze('/:id')
		expectTypeOf(new Analyze('/a').setParser(base).ast.root).toEqualTypeOf<UrlTemplateNode | UrlNode>()
		expectTypeOf(Analyze.fromBuffer(base.getBuffer()).ast.root).toEqualTypeOf<UrlTemplateNode | UrlNode>()
		expectTypeOf(new Analyze('/a', { base, mode: 'template' }).ast.root).toEqualTypeOf<UrlTemplateNode | UrlNode>()
		expectTypeOf<AnalyzeChain['ast']['root']>().toEqualTypeOf<UrlTemplateNode | UrlNode>()
	})
})
