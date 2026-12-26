import { describe, expect, it } from 'bun:test'
import * as published from 'url-ast-v5'
import * as current from '../src/index'

/*
 * Compares the values and the errors with url-ast@5.0.0, whose syntax tree version 6 replaced. Only ten defects of
 * 5.0.0 may differ, and none of them is just tolerated: `Oracle` rewrites a template or a URL that shows a defect into
 * one that 5.0.0 reads correctly, so every read has one exact expected value. The rewrite uses private characters, which
 * `unseal` turns back.
 */

type Library = typeof current
type Mode = 'template' | 'url'
type Tree = published.AST<string>
type Log = current.ErrorLog
const previous = published as unknown as Library

/** Raise with `FUZZ_ITERATIONS=1000000 bun test parity` for a long run. */
const ITERATIONS = Number(process.env.FUZZ_ITERATIONS ?? 20_000)
const SEED = Number(process.env.FUZZ_SEED ?? 20261225)
const TREE_LIMIT = 65_535
const ERROR_LIMIT = 64

const DEFECTS = {
	1: 'the default of a nameless item goes to the previous declaration',
	2: 'a leading U+FEFF is lost',
	3: 'an escaped default is not decoded',
	4: '"?" or "#" in the enum list of a :param cuts it',
	5: 'an escaped name changes key or never matches',
	6: 'getSearchParams() of a template lists "page.number" as a name',
	7: 'a fragment with a malformed escape disappears',
	8: 'an unclosed enum list accepts any value',
	9: 'an empty or invalid name or type passes without an error',
	10: 'getStaticProps() compares the "*" at the end of a path as text',
} as const
type Defect = keyof typeof DEFECTS

// ------------------------------------------------------------------------------------------------ text

interface Edit { start: number, end: number, text: string }
interface Span { start: number, end: number }

/** The white space of the engine: it has U+0085 and not U+FEFF, unlike `trim()`. */
const SPACE = '\\t-\\r \\u0085\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000'
const HAS_SPACE = new RegExp(`[${SPACE}]`)
const EDGE_SPACE = new RegExp(`^[${SPACE}]+|[${SPACE}]+$`, 'g')
const LAST_SPACE = new RegExp(`[${SPACE}]+$`)
const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i

/** U+E000 + code stands for an ASCII character, U+F8FF for U+FEFF, U+2000 and U+2001 for parentheses. */
const seal = (text: string, set: RegExp) => text.replace(set, (character) => String.fromCharCode(0xE000 + character.charCodeAt(0)))
const sealBom = (text: string) => text.replaceAll('\uFEFF', '\uF8FF').replaceAll('%EF%BB%BF', '%EF%A3%BF').replaceAll('%ef%bb%bf', '%ef%a3%bf')

function open(text: string): string {
	return text
		.replace(/[\uE000-\uE0FF]/g, (character) => String.fromCharCode(character.charCodeAt(0) - 0xE000))
		.replaceAll('\uF8FF', '\uFEFF').replaceAll('%EF%A3%BF', '%EF%BB%BF').replaceAll('%ef%a3%bf', '%ef%bb%bf')
		.replaceAll('\u2000', '(').replaceAll('\u2001', ')')
}

/** Version 5 repeated the control characters of the input below an error, where a terminal obeyed them. */
function shown(text: string): string {
	// eslint-disable-next-line no-control-regex
	return text.replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g, '\uFFFD')
}

/** A message shows a control character as an escape. */
function openMessage(text: string): string {
	return open(text.replace(/[\uE000-\uE01F\uE07F-\uE09F]/g, (character) => '\\u' + (character.charCodeAt(0) - 0xE000).toString(16).padStart(4, '0')))
}

/** Text without its escapes, or `undefined` when one is malformed. */
function decode(text: string): string | undefined {
	try {
		return decodeURIComponent(text)
	} catch {
		return undefined
	}
}

function rewrite(text: string, edits: Edit[]): { text: string, back: (position: number) => number } {
	const sorted = [...edits].sort((a, b) => a.start - b.start || a.end - b.end)
	let output = ''
	let cursor = 0
	for (const edit of sorted) {
		if (edit.start < cursor) throw new Error(`Overlapping edits in ${JSON.stringify(text)}`)
		output += text.slice(cursor, edit.start) + edit.text
		cursor = edit.end
	}
	return {
		text: output + text.slice(cursor),
		back(position) {
			let shift = 0
			for (const edit of sorted) {
				const start = edit.start + shift
				if (position <= start) break
				if (position < start + edit.text.length) return edit.start
				shift += edit.text.length - (edit.end - edit.start)
			}
			return position - shift
		},
	}
}

// ------------------------------------------------------------------------------------------------ results

const isLog = (error: unknown): error is Log => error instanceof Error && error.name === 'ErrorLog'

/** One line that keeps what `toEqual` ignores: key order, -0, absent keys and lone surrogates. */
function encode(value: unknown): string {
	if (typeof value === 'string') return quote(value)
	if (typeof value === 'number') return Object.is(value, -0) ? '-0' : String(value)
	if (value === null || typeof value !== 'object') return String(value)
	if (Array.isArray(value)) {
		let output = '['
		for (const item of value) output += encode(item) + ','
		return output + ']'
	}
	const prototype = Object.getPrototypeOf(value)
	if (prototype !== Object.prototype && prototype !== null) {
		if (value instanceof Uint8Array) return 'bytes ' + Buffer.from(value).toString('base64')
		if (value instanceof Map) return 'Map ' + encode([...value])
		if (value instanceof Set) return 'Set ' + encode([...value])
		if (isLog(value)) return 'ErrorLog ' + encode([value.code, value.message, value.start, value.end, value.param])
		if (value instanceof Error) return `${value.name} ${encode(value.message)}`
	}
	let output = '{'
	// Version 5 lost a parameter called `__proto__`; `security.test.ts` tests it.
	for (const key of Object.keys(value).filter((key) => key !== '__proto__')) output += quote(key) + ':' + encode((value as Record<string, unknown>)[key]) + ','
	return output + '}'
}

const quote = (text: string) => /^[\w .:/-]*$/.test(text) ? `"${text}"` : JSON.stringify(text)

function attempt(read: () => unknown): string {
	try {
		return encode(read())
	} catch (error) {
		return 'throws ' + encode(error)
	}
}

const same = (position: number) => position

/** Undoes the rewrite in an answer of 5.0.0. */
function unseal(value: unknown, back: (position: number) => number): unknown {
	if (typeof value === 'string') return open(value)
	if (isLog(value)) return new previous.ErrorLog(value.code, openMessage(value.message), back(value.start), back(value.end), value.param === undefined ? undefined : open(value.param))
	if (Array.isArray(value)) return value.map((item) => unseal(item, back))
	if (value instanceof Map) return new Map([...value].map(([key, item]) => [open(key as string), unseal(item, back)]))
	if (value === null || typeof value !== 'object' || value instanceof Uint8Array || value instanceof Error) return value
	const output: Record<string, unknown> = {}
	for (const [key, item] of Object.entries(value)) output[open(key)] = unseal(item, back)
	return output
}

function attemptSealed(read: () => unknown, back: (position: number) => number): string {
	return attempt(() => {
		try {
			return unseal(read(), back)
		} catch (error) {
			throw unseal(error, back)
		}
	})
}

// ------------------------------------------------------------------------------------------------ oracle

const { InternalExpression, OriginExpression, ContentTypes, GeneralDelimiters } = published
const LISTED: number[] = [InternalExpression.Parameter, InternalExpression.Type, InternalExpression.Default]
const DYNAMIC: number[] = [InternalExpression.Dynamic, InternalExpression.DynamicCatchAll, InternalExpression.DynamicOptionalCatchAll]

function find(text: string, from: number, set: string, end = text.length): number {
	while (from < end && !set.includes(text[from]!)) from++
	return Math.min(from, end)
}

/** Position after the `]` that closes the `[` at `start`, and how many are missing at the end of the text. */
function closeList(text: string, start: number, end = text.length): { end: number, missing: number } {
	let depth = 0
	for (let index = start; index < end; index++) {
		if (text[index] === '[') depth++
		else if (text[index] === ']' && --depth === 0) return { end: index + 1, missing: 0 }
	}
	return { end, missing: depth }
}

/** `[~]name[.type][=default]` items of a query. */
function listItems(text: string, from: number, to: number): Span[] {
	const items: Span[] = []
	for (let start = from; start < to;) {
		let end = find(text, start, '&;#.=')
		if (text[end] === '.') {
			end = find(text, end, '&;#=[')
			if (text[end] === '[') end = closeList(text, end).end
		}
		end = Math.min(find(text, end, '&;#'), to)
		if (end > start) items.push({ start, end })
		start = end + 1
	}
	return items
}

/** `a&b` without a `?` before it. It has nodes only for its names, types and defaults. */
function isList(text: string, tree: Tree): boolean {
	const first = tree.nodes[0]
	return text !== '' && !'/?#~'.includes(text[0]!) && (first === undefined || first === tree.getQueryNode() || first.expression === GeneralDelimiters.Hash || LISTED.includes(first.expression))
}

/** Where 5.0.0 drops a `~`: no node covers it. */
function droppedTildes(text: string): number[] {
	if (!text.includes('~')) return []
	const tree = new published.AST(text)
	if (isList(text, tree)) return []
	const nodes = tree.flatNodes
	const end = tree.getQueryNode()?.start ?? nodes.find((node) => node.expression === GeneralDelimiters.Hash)?.start ?? text.length
	return [...text.matchAll(/~/g)].map((match) => match.index).filter((index) => index < end && !nodes.some((node) => index >= node.start && index < node.end))
}

interface Name extends Span { raw: string }

/** The URL with the literal text of the `*` that ends the path of `template`, when that `*` accepts it. 5.0.0 then compares equal texts. */
function starUrl(template: string, url: string): string {
	const base = new current.Analyze(template, { mode: 'template' }).ast.toJSON().path
	const { start, end } = new current.Analyze(url, { mode: 'url' }).ast.toJSON().path
	const path = url.slice(start, end)
	// The empty segments of a template take no position.
	const count = base.segments.filter((segment) => segment.end > segment.start).length - 1
	const stars = base.segments.flatMap(({ parts }) => parts).filter((part) => part.type === 'Wildcard' || (part.type === 'Parameter' && part.catchAll))
	const last = base.segments.at(-1)
	if (stars.length !== 1 || !last || last.end !== base.end || stars[0]!.end !== last.end || stars[0]!.type !== 'Wildcard') return url
	const prefix = template.slice(last.start, last.end - 1)
	const segments = path.replace(/^\//, '').replace(/\/$/, '').split('/')
	const segment = segments[count]
	if (path === '' || segment === undefined || !(decode(segment) ?? segment).startsWith(decode(prefix) ?? prefix)) return url
	return `${url.slice(0, start)}/${[...segments.slice(0, count), `${prefix}*`].join('/')}${url.slice(end)}`
}

class Oracle {
	readonly defects = new Set<Defect>()
	/** The template with the same offsets; a bracket whose name has parentheses is already static text. */
	readonly plain: string
	readonly tree: Tree
	/** What a request reads: parameters, search parameters and static props. */
	readonly values: string
	/** What `getSearchParams()` reads without a URL. */
	readonly list: ReturnType<typeof rewrite>
	readonly fragment: string
	readonly errors: Log[]
	/** Declarations that must have an error. 5.0.0 reports only some of them. */
	readonly invalid: Span[] = []
	private readonly tildes: Span[] = []
	/** Names with an escape, decoded, and how `values` writes them. */
	private readonly escaped = new Map<string, string>()

	constructor(readonly source: string) {
		const sealed = sealBom(source)
		if (sealed !== source) this.defects.add(2)
		this.plain = this.keepTildes(this.hideParentheses(sealed))
		const parsed = new published.AST(this.plain)
		this.tree = new published.AST(source, { nodes: parsed.nodes, isDynamic: parsed.isDynamic })
		const refused = parsed.errors.filter((error) => this.isHidden(error))
		const query = this.tree.getQueryNode()
		const items = query ? listItems(this.plain, query.start + 1, query.end) : []
		const leading = isList(this.plain, this.tree) ? listItems(this.plain, 0, query?.start ?? find(this.plain, 0, '?#')) : []
		// A list without `?` is not read as a query, and an edit could give it another meaning.
		const nameless = items.filter((item) => !this.tree.flatNodes.some((node) => node.expression === InternalExpression.Parameter && node.start >= item.start && node.start < item.end))
			.map((item) => ({ ...item, text: '&'.repeat(item.end - item.start) }))
		// A nameless type goes to the previous declaration in the same way.
		if (nameless.some((item) => this.tree.flatNodes.some((node) => node.start > item.start && node.end <= item.end))) this.defects.add(1)

		const names: Name[] = []
		const defaults: Edit[] = []
		const closings: Edit[] = []
		const hidden: Edit[] = []
		for (const node of this.tree.flatNodes) {
			const text = this.plain.slice(node.start, node.end)
			if (node.expression === InternalExpression.Variable || node.expression === InternalExpression.Parameter) {
				const length = find(text, 0, '.=')
				const raw = text.slice(0, length).replace(EDGE_SPACE, '')
				const start = node.start + text.indexOf(raw)
				if (!leading.some((item) => node.start >= item.start && node.start < item.end)) names.push({ raw, start, end: start + raw.length })
				if (node.type === ContentTypes.Enum && text.includes('[', length)) {
					const list = text.indexOf('[', length)
					// The brackets inside are text of the last item, so only the first one is closed.
					if (closeList(text, list).missing > 0) closings.push({ start: node.start + list + 1, end: node.end, text: seal(text.slice(list + 1), /[[\]]/g) + ']' })
				}
			} else if (DYNAMIC.includes(node.expression) && /[?#]/.test(text)) {
				// Only a list can hold them: anywhere else they end the parameter.
				hidden.push({ start: node.start, end: node.end, text: seal(text, /[?#]/g) })
			} else if (node.expression === InternalExpression.Default && !nameless.some((item) => node.start >= item.start && node.end <= item.end)) {
				const decoded = text.includes('%') ? decode(text) : undefined
				if (decoded !== undefined) defaults.push({ start: node.start, end: node.end, text: this.sealDefault(text, node) })
			}
		}
		if (defaults.length > 0) this.defects.add(3)
		if (hidden.length > 0) this.defects.add(4)
		if (closings.length > 0) this.defects.add(8)

		const statics = refused.map((error) => this.makeStatic(error))
		this.values = rewrite(this.plain, [...this.nameEdits(names), ...defaults, ...closings, ...nameless, ...statics, ...this.tildes.map((span) => ({ ...span, text: '%7E' }))]).text
		this.errors = this.readErrors(parsed.errors.filter((error) => !refused.includes(error)), defaults)
		this.invalid.push(...refused, ...this.tildes, ...this.findInvalid([...leading, ...items]))

		const joined = rewrite(this.plain, [...hidden, ...nameless]).text
		const hash = find(joined, 0, '#')
		const mark = find(joined, 0, '?', hash)
		// 5.0.0 reads the declared names only when the query has one of these characters.
		const isRaw = mark < hash && !/[%;[]/.test(joined.slice(mark, hash))
		this.list = rewrite(joined, isRaw ? [{ start: hash, end: hash, text: ';' }] : [])
		if (isRaw && items.some((item) => this.isRenamed(this.plain.slice(item.start, item.end)))) this.defects.add(6)
		this.fragment = keepFragment(joined)
		if (this.fragment !== joined) this.defects.add(7)
	}

	/** The URL with the keys written as `values` declares them. */
	matchKeys(url: string): ReturnType<typeof rewrite> {
		const edits: Edit[] = []
		const hash = find(url, 0, '#')
		for (let start = find(url, 0, '?', hash) + 1; start < hash;) {
			const end = find(url, start, '&', hash)
			const key = { start, end: find(url, start, '=', end) }
			const raw = url.slice(key.start, key.end)
			const name = this.escaped.get(decode(raw) ?? raw)
			if (name !== undefined && raw !== '') edits.push({ ...key, text: name })
			start = end + 1
		}
		return rewrite(url, edits)
	}

	private hideParentheses(text: string): string {
		let output = text
		for (const node of new published.AST(text).nodes) {
			const variable = node.body[0]
			if (!DYNAMIC.includes(node.expression) || text[node.start] !== '[' || variable?.expression !== InternalExpression.Variable) continue
			const end = find(text, variable.start, '.=', variable.end)
			const name = text.slice(variable.start, end).replaceAll('(', '\u2000').replaceAll(')', '\u2001')
			output = output.slice(0, variable.start) + name + output.slice(end)
		}
		if (output !== text) this.defects.add(9)
		return output
	}

	/** 5.0.0 drops a `~` at the start of a static segment. It is text, with an error. */
	private keepTildes(text: string): string {
		this.tildes.push(...droppedTildes(text).map((start) => ({ start, end: start + 1 })))
		if (this.tildes.length > 0) this.defects.add(9)
		return rewrite(text, this.tildes.map((span) => ({ ...span, text: seal('~', /~/) }))).text
	}

	private isHidden(error: Log): boolean {
		return /^(Unexpected delimiter in|Empty (?:bracket|catch-all) segment|Bracket segment cannot contain surrounding)/.test(error.message)
			&& /[\u2000\u2001]/.test(this.plain.slice(error.start, error.end))
	}

	/** Writes a refused bracket segment as static text that 5.0.0 compares with the URL. */
	private makeStatic(error: Log): Edit {
		const end = find(this.plain, error.end, '/?#')
		const node = this.tree.flatNodes.find((item) => item.start < error.start && item.end >= error.end)!
		let start = node.start
		const index = this.tree.nodes.indexOf(node)
		let before = this.tree.nodes[index - 1]
		if (before?.expression === InternalExpression.Path && before.end === start) {
			start = before.start
			before = this.tree.nodes[index - 2]
		}
		// Static text after a declaration would continue its name; an empty bracket is static too.
		if (before && DYNAMIC.includes(before.expression) && before.end === start) return { start, end, text: '[]' }
		const text = open(this.plain.slice(start, end))
		const isMalformed = decode(text) === undefined
		// Without a slash before it, the text would be part of the authority.
		return { start, end, text: (start === this.pathStart() ? '/' : '') + sealBom(text).replace(/[!-/:-@[-`{-~]/g, (character) => character === '%' && !isMalformed ? '%' : '%' + character.charCodeAt(0).toString(16)) }
	}

	/** A decoded default that 5.0.0 still reads as one default. */
	private sealDefault(raw: string, node: published.Node): string {
		const parent = this.tree.nodes.find((item) => item.body.includes(node))
		// A raw delimiter stays, and so does its error.
		const text = raw.replace(/(?:%[\da-f]{2})+/gi, (run) => seal(decode(run)!, /[/?:#&;[\]*\0]/g))
		if (!parent || this.plain[parent.start] !== '[' || !LAST_SPACE.test(text)) return text
		// A bracket segment cannot end in a space, so it goes where the cast ignores it, and is hidden elsewhere.
		const declaration = parent.body[0]!
		const trimmed = text.replace(LAST_SPACE, '')
		const isListed = declaration.type === ContentTypes.Enum && this.plain.slice(declaration.start, declaration.end).includes('[')
		if (isListed) return trimmed === '' ? ',' : trimmed
		if (declaration.type === ContentTypes.Number && NUMBER.test(trimmed.replace(EDGE_SPACE, ''))) return trimmed
		return text.replace(LAST_SPACE, (space) => seal(space, /[\0-\u00ff]/g))
	}

	private nameEdits(names: Name[]): Edit[] {
		for (const { raw } of names) {
			const decoded = raw.includes('%') ? decode(raw) : undefined
			if (decoded === undefined) continue
			this.defects.add(5)
			this.escaped.set(decoded, seal(decoded, /[\0-,./:-@[-^`{-\u00a0]/g))
		}
		return names.flatMap(({ raw, start, end }) => {
			const name = this.escaped.get(decode(raw) ?? raw)
			return name === undefined ? [] : [{ start, end, text: name }]
		})
	}

	/** Errors of the parse, with each default checked after it is decoded. */
	private readErrors(errors: Log[], defaults: Edit[]): Log[] {
		const opened = errors.map((error) => unseal(error, same) as Log)
		if (defaults.length === 0) return opened
		const { text, back } = rewrite(this.plain, defaults)
		const kept = opened.filter((error) => !error.code.startsWith('E_CAST_'))
		return new published.AST(text).errors.filter((error) => !this.isHidden(unsealSpan(error, back))).map((error) => {
			const decoded = unseal(error, back) as Log
			return decoded.code.startsWith('E_CAST_') ? decoded : kept.shift() ?? decoded
		})
	}

	private isRenamed(item: string): boolean {
		return item.slice(0, find(item, 0, '=')) !== item.slice(0, find(item, 0, '.=')).replace(/^~/, '').replace(EDGE_SPACE, '')
	}

	/** Declarations whose name or type breaks docs/reference/syntax.md. */
	private findInvalid(items: Span[]): Span[] {
		const text = this.plain
		const invalid = items.filter((item) => {
			const declaration = text.slice(item.start, item.end).replace(/^~/, '')
			const name = declaration.slice(0, find(declaration, 0, '.='))
			return name === '' || /[,*~]/.test(name) || HAS_SPACE.test(name) || /^[^.=]*\.(=|$)/.test(declaration)
		})
		for (const [index, node] of this.tree.nodes.entries()) {
			if (!DYNAMIC.includes(node.expression)) continue
			const isBracket = text[node.start] === '['
			const variable = node.body.find((child) => child.expression === InternalExpression.Variable)
			if (variable) {
				const nameEnd = find(text, variable.start, '.=', node.end)
				const name = text.slice(variable.start, Math.min(nameEnd, variable.end))
				const isTypeless = text[nameEnd] === '.' && nameEnd < node.end && (nameEnd + 1 === node.end || (isBracket ? '=]' : '=').includes(text[nameEnd + 1]!))
				if (/[,\]*~]/.test(name) || HAS_SPACE.test(name) || isTypeless) invalid.push(node)
			} else if (/^:~?\.(=|$)/.test(text.slice(node.start, node.end))) {
				// Neither a name nor a type: 5.0.0 reports only the name.
				invalid.push(node)
			}
			// A segment is static text or one declaration.
			const before = node.start === this.pathStart() || text[node.start - 1] === '/'
			// 5.0.0 already reports a malformed bracket after it, which is static text.
			const next = this.tree.nodes[index + 1]
			const isReported = next?.start === node.end && next.expression === InternalExpression.Path && text[next.start] === '['
			const after = isReported || node.end === text.length || '/?#'.includes(text[node.end]!)
			if (isBracket && !(before && after)) invalid.push({ start: before ? node.start : node.start - 1, end: after ? node.end : node.end + 1 })
		}
		return invalid
	}

	private pathStart(): number {
		let start = 0
		for (const node of this.tree.nodes) {
			if (node.expression === OriginExpression.Protocol) start = node.end + 3
			else if (node.expression === OriginExpression.Port) start = node.end
			else if (node.expression === OriginExpression.Hostname) start = node.end + (this.plain[node.end] === ':' ? 1 : 0)
		}
		return start
	}
}

function unsealSpan(error: Log, back: (position: number) => number): Log {
	return new previous.ErrorLog(error.code, error.message, back(error.start), back(error.end))
}

/** Makes 5.0.0 return the raw text of a fragment with a malformed escape. */
function keepFragment(text: string): string {
	const hash = text.indexOf('#')
	if (hash < 0 || decode(text.slice(hash)) !== undefined) return text
	return text.slice(0, hash) + text.slice(hash).replaceAll('%', '%25')
}

// ------------------------------------------------------------------------------------------------ comparison

interface Outcome {
	read: string
	/** The defects that explain why `expected` is not `before`; empty for an answer that must stay. */
	defects: Defect[]
	/** Answer of 5.0.0. */
	before: string
	expected: string
	actual: string
	/** Why the answers differ, when it is not the text itself. */
	problem?: string
}

const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end

/** Every expected error in order; any other must be a syntax error in an invalid declaration. */
function matchErrors(expected: Log[], actual: Log[], invalid: Span[]): string | undefined {
	let next = 0
	for (const error of actual) {
		if (next < expected.length && encode(error) === encode(expected[next])) next++
		else if (error.code !== 'E_INVALID_SYNTAX' || !invalid.some((span) => overlaps(error, span))) return `unexpected ${encode(error)}`
	}
	if (next < expected.length && actual.length < ERROR_LIMIT) return `missing ${encode(expected[next])}`
	return actual.length > ERROR_LIMIT ? `${actual.length} errors` : undefined
}

const missingErrors = (errors: Log[], invalid: Span[]) => errors.length >= ERROR_LIMIT ? []
	: invalid.filter((span) => !errors.some((error) => error.code === 'E_INVALID_SYNTAX' && overlaps(error, span)))

class Comparison {
	readonly outcomes: Outcome[] = []

	/** `isFull` adds a request saved as bytes and loaded. */
	constructor(readonly template: string, readonly url: string, private readonly isFull = true) {
		// 5.0.0 kept a backslash in the host. `security.test.ts` tests it.
		this.url = url = url.replace(/^(?:[\w+.-]+:\/\/)?[^/?#*][^/?#]*/, (origin) => origin.replaceAll('\\', '|'))
		// Without its `~`, the text would be part of the authority in 5.0.0. Another test reads it without the slash.
		const bare = droppedTildes(template).find((index) => template[index - 1] !== '/' || template.slice(0, index).endsWith('://'))
		if (bare !== undefined) this.template = template = `${template.slice(0, bare)}/${template.slice(bare)}`
		const oracle = new Oracle(template)
		this.readAlone(template, 'template', oracle)
		this.readAlone(url, 'url')
		this.readRequest(oracle)
	}

	private add(outcome: Outcome) {
		// Restored bytes lose U+FEFF from the URL itself, which also moves the offsets.
		const defects = outcome.expected === outcome.before ? [] : outcome.defects.filter((defect) => defect !== 2 || outcome.expected.includes('\uFEFF') || outcome.read === 'request.fromBuffer')
		if (outcome.expected !== outcome.before && defects.length === 0) outcome.problem = 'the oracle differs from 5.0.0 without a defect'
		this.outcomes.push({ ...outcome, defects })
	}

	/** Reads `text` with the current code, and `rewritten` with 5.0.0. */
	private compare(read: string, defects: Defect[], text: string[], rewritten: string[], call: (library: Library, ...text: string[]) => unknown, back = same) {
		const isSame = text.every((item, index) => item === rewritten[index])
		const expected = isSame ? attempt(() => call(previous, ...text)) : attemptSealed(() => call(previous, ...rewritten), back)
		this.add({ read, defects, expected, before: isSame ? expected : attempt(() => call(previous, ...text)), actual: attempt(() => call(current, ...text)) })
	}

	private readAlone(text: string, mode: Mode, oracle?: Oracle) {
		const defects = (...list: Defect[]) => list.filter((defect) => oracle?.defects.has(defect) || (defect === 2 && sealBom(text) !== text) || (defect === 7 && keepFragment(text) !== text))
		const create = (library: Library, input: string) => new library.Analyze(input, { mode })
		const plain = oracle?.plain ?? sealBom(text)
		this.compare(`${mode}.getParams`, defects(2, 9), [text], [plain], (library, input) => create(library, input).getParams())
		this.compare(`${mode}.getPathname`, defects(2, 9), [text], [plain], (library, input) => create(library, input).getPathname())
		this.compare(`${mode}.getHostname`, defects(2), [text], [plain], (library, input) => create(library, input).getHostname())
		this.compare(`${mode}.getPort`, defects(2), [text], [plain], (library, input) => create(library, input).getPort())
		this.compare(`${mode}.getProtocol`, defects(2), [text], [plain], (library, input) => create(library, input).getProtocol())
		this.compare(`${mode}.getFragment`, defects(2, 4, 7), [text], [oracle?.fragment ?? keepFragment(plain)], (library, input) => create(library, input).getFragment())
		const list = oracle?.list ?? { text: plain, back: same }
		this.compare(`${mode}.getSearchParams`, defects(1, 2, 4, 6), [text], [list.text], (library, input) => {
			const analyzer = create(library, input)
			const count = analyzer.errors.length
			const first = analyzer.getSearchParams()
			// A second read does not report the same errors again.
			analyzer.getSearchParams()
			return [first, analyzer.errors.slice(count)]
		}, list.back)
		this.compare(`${mode}.isDynamic`, defects(2, 9), [text], [plain], (library, input) => library.parse(input, { mode }).isDynamic)
		this.readErrors(text, mode, oracle)
	}

	private readErrors(text: string, mode: Mode, oracle?: Oracle) {
		const analyzer = current.parseAndAnalyze(text, { mode } as never) as unknown as current.Analyze
		const before = new previous.Analyze(text, { mode }).errors
		const expected = oracle?.errors ?? before
		const actual = [...analyzer.errors]
		const invalid = oracle?.invalid ?? []
		const isDecoded = encode(before) !== encode(expected)
		const defects = [...oracle?.defects ?? []].filter((defect) => defect === 3 || defect === 2 || defect === 9)
		const texts = { before: encode(before), expected: encode(expected), actual: encode(actual) }
		this.outcomes.push({ read: `${mode}.errors`, defects: isDecoded ? defects : [], ...texts, problem: isDecoded && defects.length === 0
			? 'the oracle differs from 5.0.0 without a defect' : matchErrors(expected, actual, invalid) ?? '' })
		const required = missingErrors(expected, invalid)
		if (required.length > 0) {
			const left = missingErrors(actual, required)
			this.outcomes.push({ read: `${mode}.invalid`, defects: [9], ...texts, expected: `an error in each of ${encode(required.map(({ start, end }) => text.slice(start, end)))}`,
				problem: left.length > 0 ? `no error in ${encode(left.map(({ start, end }) => text.slice(start, end)))}` : '' })
		}
		const copies = actual.map((error) => new previous.ErrorLog(error.code, error.message, error.start, error.end, error.param))
		const format = (errors: Log[], source: current.Analyze) => attempt(() => [source.formatErrors().replaceAll(text, shown(text)), source.hasErrors(), errors.map((error) => [String(error), JSON.stringify(error)])])
		const formatted = format(copies, new published.Analyze(text, { ast: Object.assign(new published.AST('', { nodes: [] }), { errors: copies }) }) as unknown as current.Analyze)
		this.add({ read: `${mode}.formatErrors`, defects: [], before: formatted, expected: formatted, actual: format(actual, analyzer) })
	}

	private readRequest(oracle: Oracle) {
		const { template, url } = this
		const defects = (...list: Defect[]) => list.filter((defect) => oracle.defects.has(defect) || (defect === 2 && sealBom(url) !== url) || (defect === 7 && keepFragment(url) !== url))
		const create = (library: Library, input: string, base: string) => new library.Analyze(input, new library.Analyze(base))
		const sealed = sealBom(url)
		const matched = oracle.matchKeys(sealed)
		const params = (library: Library, input: string, base: string) => create(library, input, base).getParams()
		this.compare('request.getParams', defects(2, 3, 5, 8, 9), [url, template], [sealed, oracle.values], params)
		const starred = starUrl(template, sealed)
		this.compare('request.getStaticProps', [...defects(2, 5, 9), ...(starred === sealed ? [] : [10 as const])], [url, template], [starred, oracle.values], (library, input, base) => create(library, input, base).getStaticProps())
		this.compare('request.getSearchParams', defects(1, 2, 3, 5, 8), [url, template], [matched.text, oracle.values], (library, input, base) => create(library, input, base).getSearchParams(), matched.back)
		this.compare('request.getFragment', defects(2, 4, 7), [url, template], [keepFragment(sealed), oracle.fragment], (library, input, base) => create(library, input, base).getFragment())

		if (!this.isFull) return
		const pair = (library: Library) => new library.Analyze(url, { base: new library.Analyze(template) as never }) as unknown as current.Analyze
		const direct = this.outcomes.find((outcome) => outcome.read === 'request.getParams')!
		// The bytes hold UTF-8, so a lone surrogate comes back as U+FFFD, also in the length that a missing value reports.
		const restore = (library: Library) => attempt(() => library.Analyze.fromBuffer(pair(library).getBuffer()).getParams())
		this.add({ read: 'request.fromBuffer', defects: defects(2, 3, 5, 8, 9), before: restore(previous), expected: direct.expected, actual: restore(current) })
	}
}

const isWrong = (outcome: Outcome) => outcome.problem === undefined ? outcome.actual !== outcome.expected : outcome.problem !== ''

function report({ template, url }: Comparison, { read, expected, actual, problem }: Outcome) {
	const cut = (text: string) => text.length > 600 ? `${text.slice(0, 600)}... (${text.length})` : text
	return { read, template: cut(JSON.stringify(template)), url: cut(JSON.stringify(url)), expected: cut(expected), actual: cut(actual), ...(problem ? { problem } : {}) }
}

// ------------------------------------------------------------------------------------------------ generator

/** Deterministic generator (mulberry32). */
function random(seed: number) {
	return () => {
		seed = (seed + 0x6D2B79F5) | 0
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

const NAMES = ['id', 'a', 'b', 'page', 'q', 'slug', 'é', '日本', '\u{1F600}', 'user-id', '$x', 'x_1']
const ODD_NAMES = ['caf%C3%A9', 'café', 'a%2Fb', 'a%20b', 'a%zz', '%EF%BB%BFk', '\uFEFFk', '\uD800', '', 'a b', 'a,b', 'a~b', 'id(x)', 'a]b', '\u00A0a', 'ids[]', '1', 'constructor']
const TYPES = ['', '', '.number', '.string', '.boolean', '.array', '.enum[a,b]', '.enums[ a , é ]', '.enum', '.enum[]']
const ODD_TYPES = ['.', '.foo', '.Number', '.enum[a', '.enum[a[b],c]', '.enum[x#y]', '.enum[x?y,z]', '.enum[x/y]', '.enum[a]z', '.number[1]', '.foo[x]', '.enum[ , ]', '.enum[a%2Cb]']
const DEFAULTS = ['=1', '=true', '=a', '=a,b', '=x', '=-0', '=2.5e3', '=FALSE']
const ODD_DEFAULTS = ['=', '=%2Fhome', '=%31', '=a%2Cb', '=%zz', '=12:30', '=%20', '=1%20', '=%EF%BB%BFd', '=%00', '=a=b']
const VALUES = ['1', '42', '-0', '1.', '.5', '+1', '1e3', '9007199254740993', '4.9e-324', 'true', 'FALSE', '0', 'a', 'b', 'a,b', 'a,,b', ' a , b ', 'x', 'é', '%C3%A9', '\u{1F600}', 'hello%20world']
const ODD_VALUES = ['', '%zz', '%', '%EF%BB%BFx', '\uFEFFx', '\uD83D', '%ED%A0%80', '%C0%AF', '1e999', 'NaN', '0x10', '1_0', '%00', '\0', '\u00851\u00A0', '\uFEFF1', 'x#y', 'x%23y', 'a%2Fb', 'a+b', '%2541', '[a', '~a', '*', ':a', 'a;b', 'a=b', '(x)', '%E2%80%A8']
const STATICS = ['users', 'a', 'v1.2', 'é', 'caf%C3%A9', 'x%zz', 'a&b', '~me', 'a b', '%2F']
const ORIGINS = ['http://example.com', 'https://h:8080', 'localhost:3000', 'http://', '1+x://h', 'http://h:', 'http://[::1]:80', 'http://u:p@h', 'users', 'a.b:c:d', 'http://a@b:1']
const PIECES = [...'?&;:[]/#,*.=~%\\@ \0()\uFEFF', 'a', 'id', 'page', 'q', '1', 'é', '日本', '\u{1F600}', '\uD83D', '%20', '%C3%A9', '%ff', '%zz', '%2F', '%EF%BB%BF', '%ef%bb%bf',
	'.number', '.enum[a,b]', '.enum[', '...', '[[', ']]', '//', '://', 'http', 'localhost:3000', '/users/', '=a', '?page=1', '/:id', '/[id]', '&a', '\u0085', '\t']

function* generate(count: number): Generator<[string, string]> {
	const next = random(SEED)
	const chance = (probability: number) => next() < probability
	const pick = <Item>(items: readonly Item[]) => items[Math.floor(next() * items.length)]!
	const choose = (common: string[], odd: string[], probability = 0.05) => pick(chance(probability) ? odd : common)
	const soup = () => {
		let text = chance(0.6) ? '/' : ''
		for (let length = next() * 24; length > 0; length--) text += pick(PIECES)
		return text
	}
	const declare = () => {
		const name = choose(NAMES, ODD_NAMES)
		return { name, text: name + choose(TYPES, ODD_TYPES) + (chance(0.25) ? choose(DEFAULTS, ODD_DEFAULTS, 0.15) : '') }
	}
	const value = () => choose(VALUES, ODD_VALUES, 0.15)
	const segment = (): [string, string] => {
		const { name, text } = declare()
		const optional = chance(0.2) ? '~' : ''
		switch (Math.floor(next() * 12)) {
		case 0: case 1: case 2: case 3: return [`:${optional}${text}`, value()]
		case 4: case 5: case 6: return [`[${optional}${text}]${chance(0.04) ? 'post' : ''}`, value()]
		case 7: return [`[[${text}]]`, chance(0.3) ? '' : value()]
		case 8: return [chance(0.5) ? `[...${name}]` : `[[...${name}]]`, Array.from({ length: Math.floor(next() * 4) }, value).join('/')]
		case 9: return ['*', chance(0.5) ? '*' : value()]
		default: {
			const text = choose(STATICS, ['pre[id]', '[a', '', ':', 'a:b', '[..a]', '[ a ]', ':a?', ':a(x)'], 0.08)
			return [text, chance(0.9) ? text : pick(STATICS)]
		}
		}
	}
	for (let index = 0; index < count; index++) {
		if (chance(0.15)) {
			yield [soup(), soup()]
			continue
		}
		const origin = chance(0.25) ? pick(ORIGINS) : ''
		let template = origin
		let url = chance(0.85) ? origin : pick(ORIGINS)
		for (let length = next() * 4; length > 0; length--) {
			const [declared, given] = segment()
			template += '/' + declared
			if (!chance(0.06)) url += '/' + given
		}
		if (chance(0.08)) template += '/'
		if (chance(0.1)) url += pick(['/', '//', '/extra'])
		if (chance(0.6)) {
			const items: string[] = []
			const pairs: string[] = []
			for (let length = next() * 4; length > 0; length--) {
				const { name, text } = declare()
				items.push((chance(0.3) ? '~' : '') + text)
				if (chance(0.03)) items.push(pick(['=1', '', '~', 'a:b', 'a/b', '.number=1', '.foo=x']))
				const key = chance(0.1) ? encodeURIComponent(decode(name.toWellFormed()) ?? 'z') : decode(name) ?? name
				for (let repeats = chance(0.15) ? 2 : chance(0.1) ? 0 : 1; repeats > 0; repeats--) pairs.push(chance(0.05) ? key : `${key}=${value()}`)
				if (chance(0.05)) pairs.push(pick(['=1', '', 'other=1', '%zz=1', 'a%3Db=c', '~q=1', 'page.number=1']))
			}
			if (chance(0.3)) pairs.reverse()
			template += '?' + items.join(chance(0.9) ? '&' : ';')
			if (pairs.length > 0) url += '?' + pairs.join('&')
		}
		if (chance(0.25)) template += '#' + choose(['section', 'a%20b', ''], ['100%', '\uFEFFs', 'a#b'], 0.15)
		if (chance(0.3)) url += '#' + choose(['top', 'x%2Fy', '?a=1', ''], ['100%', '%ff', '%EF%BB%BFt'], 0.15)
		yield [template, url]
	}
}

// ------------------------------------------------------------------------------------------------ hand-picked

const against = (template: string, urls: string[]): [string, string][] => urls.map((url) => [template, url])
const templates = (...list: string[]): [string, string][] => list.map((template) => [template, '/x/y?a=1&b=2#z'])
const spaces = ['\u0085', '\u00A0', '\u1680', '\u2003', '\u2028', '\u2029', '\u202F', '\u205F', '\u3000', '\t', '\r\n', '\u200B']

/** Behaviour that no other test covers, by section 13 of the description of the 5.0.0 engine. */
const UNTESTED: Record<string, [string, string][]> = {
	'number syntax': against('/:n.number', ['1.', '.5', '+1', '-0', '-0.0', '00012', '1E+5', '1e5', '1e-5', '1.e2', '.5e1', '.', '+', '-', 'e5', '1e', '1e+', '0x10', '0b1', '0o7', '1_0', '1,5', '--1', '+-1',
		'1 2', '\u0663', '\uFF11', '%20', '%2B1', 'inf', '-Infinity', 'nan', '1n', '1f'].map((text) => '/' + text)),
	'number rounding': against('/:n.number', ['9007199254740991', '9007199254740993', '9007199254740995', '4.9e-324', '5e-324', '2.4703282292062327e-324', '2.4703282292062328e-324', '2.2250738585072011e-308', '2.2250738585072014e-308',
		'1e-400', '-1e-400', '1e999', '-1e999', '1.7976931348623157e308', '1.7976931348623158e308', '1.7976931348623159e308', '0.1', '0.30000000000000004', '1e23', '8.5e22', '123456789012345678901234567890',
		'1' + '0'.repeat(308), '1' + '0'.repeat(309), '0.' + '0'.repeat(400) + '1e400', '0.500000000000000166533453693773481063544750213623046875', '1.00000000000000011102230246251565404236316680908203125',
		'1.00000000000000011102230246251565404236316680908203124', '1.00000000000000011102230246251565404236316680908203126', '1' + '1'.repeat(900), '1e99999999999999999999', '0e99999999999999999999', '1e-99999999999999999999'].map((text) => '/' + text)),
	'white space': spaces.flatMap((space) => ['/:v.number', '/:v.boolean', '/:v.array', '/:v.enum[a,b]', '/:v.enum', '/:v'].flatMap((template) =>
		against(template, [`/${space}1${space}`, `/${space}true`, `/${space}a${space},b`, `/${space}`, `/${encodeURIComponent(space)}1`]))),
	'white space in a declaration': spaces.flatMap((space) => templates(`/:v.enum[${space}a${space},b]`, `/[a${space}]`, `/[a${space}b]`, `/[${space}]`, `/:v.${space}number`, `?v.enum[a]${space}=a`)),
	'casts': ['', '.string', '.number', '.boolean', '.array', '.enum', '.enums', '.enum[]', '.enum[ , ]', '.enum[a,b]', '.enums[a, b]', '.enum[a[b],c]', '.enum[A]', '.Enum[a]', '.NUMBER', '.foo'].flatMap((type) =>
		against(`/x?~v${type}`, ['', '?v', '?v=', '?v=a', '?v=A', '?v=a,b', '?v=a,,b', '?v=,', '?v=a[b],c', '?v=tRuE', '?v=1', '?v=c', '?v=a%2Cb', '?v=%20a%20', '?v=a&v=b', '?v=a&v=zz', '?v=zz&v=a'].map((query) => '/x' + query))),
	'error spans': templates('//', '/a//b', '/a///', '/&', '/a;b&c', '/:a&b', '/:a;b', '/:', '/:~', '/::', '/a:b', '/:a:b', '/:a(x)', '/:a(\\d+)', '/:(x)', '/:a?', '/:a.number?', '/[a]?', '/[[a]]?', '/[...a]?', '/[[...a]]?', '/[', '/[a', '/[a/b]', '/[[a]',
		'/[[a]x', '/[]', '/[[]]', '/[...]', '/[..a]', '/[....a]', '/[[..a]]', '/[.a]', '/[a.', '/[~]', '/[~...a]', '/[...a.number]', '/[...a=1]', '/[ a]', '/[a b]', '/[a&b]', '/[a:b]', '/[a,b]', '/[a*b]', '/[a~b]', '/[a].number', '/[[a]].number=1',
		'/[a].', '?/', '?a/b', '??', '?a?b', '?:a', '?a:b', '?a=b?c:d', '?a=/x', '?a.enum[x:y]', '?a.enum[x/y]', '/:a.enum[x:y]', '/:a.foo', '/:a.foo[x]', '/:a.number[x]', '/:a.enum[a]b', '/:a.enum]a[', '/:a. number', '/:a.number=x', '/[a.boolean=2]',
		'?a.enum[b]=c', '/:a.enum[b]=b,,b', '/:a.enum[]=c', '/:a/:a', '/:a/[a]/[...a]', '/:a%zz', '/:%C3%A9/:é', '/:a%zz/:a%zz//&', '\u{1F600}://é:1/\u{1F600}/:\u{1F600}.x/[a b]', '/:a\u0001b.\u0002c', '/:\u{1F600}.\u2028', '/~', '/~a', '/~:a', '/~*'),
	'error limit': templates(...[63, 64, 65, 200].flatMap((count) => ['/&'.repeat(count), '/' + '/'.repeat(count), '/' + '&'.repeat(count) + '/:a/:a', '?' + '/'.repeat(count) + '&a.number=x'])),
	'size limit': [
		...templates('/' + 'a'.repeat(TREE_LIMIT - 1), '/' + 'a'.repeat(TREE_LIMIT), '/' + '\u{1F600}'.repeat(32_767), '/a' + '\u{1F600}'.repeat(32_767), '/' + 'é'.repeat(TREE_LIMIT - 1), '/' + 'é'.repeat(TREE_LIMIT), '*'.repeat(TREE_LIMIT),
			'/:a/' + 'b'.repeat(TREE_LIMIT), '\uD800'.repeat(TREE_LIMIT), '\uD800'.repeat(TREE_LIMIT + 1)),
		...against('/:a/:b.number?~q#f', ['/' + 'a'.repeat(TREE_LIMIT - 1), '/' + 'a'.repeat(TREE_LIMIT) + '/1?q=1#x', '/' + '\u{1F600}'.repeat(TREE_LIMIT) + '/2', '/' + '%F0%9F%98%80'.repeat(20_000) + '/x']),
	],
	'more than 256 nodes': [['/a'.repeat(600), '/b'.repeat(600)], ['/:a'.repeat(300), '/b'.repeat(300) + '?a=1'.repeat(300)]],
	'value error spans': [...against('/:a/:b.number', ['', '/', '/\u{1F600}', '/\u{1F600}/', '/é/x', '/\u{1F600}/%zz', '//1', '/a//', '/a/1/', 'http://h/\u{1F600}/x']), ...against('/x?a.number&b.boolean&c.enum[a]', ['/x?\u{1F600}=1&a=x', '/x?a=1&b=2&c=a', '/x?a=1&b=1&c=b#x', '/x?a=1&b=1', '/x']),
		['/:a.number=x', '/'], ['/x?a.boolean=x', '/x'], ['/x?a.enum[a]=b', '/x'], ['/:a.enum[a]=a,,', '/']],
	'an empty value is not a missing one': [...against('/x?p.number=1', ['/x?p=', '/x?p', '/x', '/x?p=x&p=2', '/x?p=2&p=x', '/x?p=2&p=3']), ...against('/x?p=1', ['/x?p=', '/x?p&p=2']), ...against('/:p.number=1', ['/', '//', '/%20'])],
	'order of the keys': [...against('/x?a=1&b&~c&d=4', ['/x?d=1&b=2', '/x?b=1&a=2&b=3', '/x?c=1&b=2', '/x?z=1&b=1']), ['/:z/:a/:m', '/1/2/3'], ['/:2/:1/:b', '/x/y/z'], ['/x?2&1&b', '/x?b=1&2=2&1=3']],
	'neighbours in a segment': [['/pre[id]', '/anything'], ['/[id]post', '/xpost'], ['/[a][b]', '/1/2'], ['/[a]:b', '/1/2'], ['/a[...b]c', '/1/2/3'], ['/a*b', '/ab'], ['/*[a]', '/1/2'], ['/[a]*', '/1/2'], ['/~[a]', '/1']],
	'wildcard at the end': [...against('/a/:x/*', ['/a/1/2', '/a/1/2/3', '/a/1', '/a/1/', '/b/1/2', '/a/1/*', '/a/1//']), ...against('/:x/v%31*?q', ['/a/v1', '/a/v12/b?q=1', '/a/%761/b', '/a/v2', '/a/v']), ['/*', '/'], ['/:x/%2A', '/a/b'], ['/:x/%2A', '/a/*']],
	'wildcard': against('/a/*/:b', ['/a/x/1', '/a/*/1', '/a/%2A/1', '/a/x', '/a//1', '/a/x/y/1']),
	'static text': [...against('/a/:b', ['/x/1', '/a/1/2/3', '/a/1', '/%61/1', '/a%zz/1', '/A/1']), ...against('/a%20b/~me/:c', ['/a b/me/1', '/a%20b/~me/1', '/a%20b/me/']), ['/a%zz/:b', '/a%zz/1'], ['/a', '/a'], ['/:a', '/1/'], ['/:a/', '/1']],
	'static props without a value': [...against('/a/:~b', ['/a', '/a/', '/a/1']), ...against('/a/:b=1', ['/a', '/a/2']), ...against('/a/[[b]]', ['/a', '/a/3']), ...against('/a/[[...b]]', ['/a', '/a/1/2', '/a//1//'])],
	'two catch-alls': [['/[...a]/[...b]', '/1/2/3'], ['/[...a]/:b', '/1/2/3'], ['/[...a]/x/:b', '/1/2/x/3'], ['/[...a]/x/y', '/1/x/y'], ['/[...a]/x/y', '/1'], ['/[...a]/x', '/'], ['/*/[...a]', '/1/2'], ['/[...a]/*', '/1/2'], ['/:x/[...a]/y/z', '/1']],
	'U+0000': templates('/[a\0b]', '/[\0]', '/[a\0', '/[[a\0]]', '/[a.enum[\0]]', '/:a\0b', '/\0', '?a\0=\0', '\0://h', '/x#\0', '/:a%00b', '/:\0/:%00').concat(against('/:a?~q#f', ['/\0?q=\0#\0', '/%00?q=%00#%00', '\0/a', '\0://\0:\0/\0'])),
	'malformed escapes': ['%', '%4', '%zz', '%4g', '%ff', '%C3', '%C3x', '%A9', '%C0%AF', '%C1%BF', '%E0%80%AF', '%ED%A0%80', '%ED%BF%BF', '%ED%9F%BF', '%F0%9F%98', '%F0%80%80%AF', '%F4%90%80%80', '%F4%8F%BF%BF', '%F5%80%80%80', '%F8%88%80%80%80', '%2541', '%c3%A9', 'é%C3%A9', 'é%C3', '%41%'].flatMap((text) =>
		[...against('/:a/x?~q.array', [`/${text}/x?q=${text}`, `/a/x?${text}=1&q=1`]), ...against(`/${text}/:a`, [`/${text}/1`]), ...templates(`?a=${text}&b`, `?${text}`)] as [string, string][]),
	'repeated declarations': [...against('/x?a.number&a.boolean', ['/x?a=1', '/x?a=true', '/x']), ...against('/x?a&~a=2&a', ['/x?a=1', '/x']), ['/x?~a&a', '/x'], ['/x?a=1&a=2', '/x'], ['/:a.number/:a', '/1/2'], ['/x?a.array&a', '/x?a=1&a=2']],
	'bare lists': templates('users', 'example.com', 'a=1', 'a&b', 'a.number=1&~b;c', '~a', 'a?b', 'a#b', 'a=1?b=2#c', 'a.enum[b/c]', 'a%20b', 'http', 'a@b', '-', ' ', '').concat([['users', 'users'], ['a.number', '?a=1'], ['a?b', '/?b=1']]),
	'origins': [...templates('http://h', 'http://h/', 'http://h:80', 'http://h:/x', 'http://', 'http:///x', '://h', 'http:/h', 'h:80', 'h:', 'h/', 'http://a@b/x', 'http://[::1]/x', 'h:80:90/x', 'http://h?a#b', 'HTTP://É.com:ab/', '//h/x', 'h/:a/', 'h/a/', 'h/a//b/', 'http://h/a//b/', 'http://h/a.b', 'http://h/:a/b/', 'http://h/[a.number=1]x/~b', 'http://h[a]', 'h:[a]'),
		...against('/:a', ['http://h', 'http://u:p@h:80/1', 'http://u@v@h/1', 'http://[::1]:80/1', 'http://[::1', 'http://[::1]x/1', '1a+b-c.d://h/1', 'é://h/1', ':80/1', '://h/1', 'c:1:2/3', 'mailto:x', 'a=1&b=2', '@h/1', 'h@/1', 'http://:80/1', 'http://h:/1', '*', '?', '#', '', 'h?a=1', 'h#a', '//h/x', 'http:h/x'])],
	'splitting a URL': against('/:a/:b/[...c]?~x.array&~y#f', ['/1//2', '/1/2//3//', '/1/2/', '/1/2//', '//', '///', '/1/2?x=1&&x=2', '/1/2?=1&x=3', '/1/2?x=a=b&y', '/1/2?x=1;y=2', '/1/2?x=?&y=/', '/1/2#?x=1', '/1/2?x=1#a#b', '/1/2#', '/1/2?', '/1/2?#', '/1/2?x=%zz&y=%', '/1/2?%78=1', '/:a/[b]/~c/*', '/1/2?x=a+b']),
	'lone surrogates': [...templates('/\uD83D', '/:\uD83D', '?\uDE00=\uD83D', '\uD83D://\uDE00:\uD800/x', '/x#\uD83D', '/:a.\uD83D', '/[\uD83D b]', '/:a.number=\uD83D', '/:\uD83D/:\uDE00', '\uD83D'),
		...against('/:a/x?~q&n.number=1#f', ['/\uD83D/x?q=\uDE00#\uD800', '/\uD83D\uD83D\uDE00/x', '/\uDE00\uD83D', '\uD83D/a', '/a/x?\uD83D=1&n=\uD83D', '/%ED%A0%BD\uDE00/x?q=\uD83D%41']), ['/:\uD83D', '/a'], ['/x?~\uD83D', '/x?\uD83D=1'], ['/x?~\uD83D', '/x?\uFFFD=1'], ['/\uD83D/:a', '/\uFFFD/1']],
	'U+FEFF inside a text': [['/a\uFEFFb/:c\uFEFF', '/a\uFEFFb/x\uFEFF?q\uFEFF=1#a\uFEFF'], ['/:a.number', '/1\uFEFF'], ['/:a.enum[b\uFEFF]', '/b\uFEFF']],
	'keys of Object.prototype': [['/:constructor/:toString', '/1/2'], ['/:__proto__/:a', '/1/2'], ['/x?__proto__.array&~a', '/x?__proto__=1,2&a=1'], ['/x?~__proto__=1', '/x'], ['/:hasOwnProperty#__proto__', '/x#y']],
}

const refusal = (code: string, message: string, start: number, end: number, param?: string) => 'throws ' + encode(new previous.ErrorLog(code, message, start, end, param))
const missing = (param: string, url: string) => refusal('E_MISSING_PARAM', `Missing value for the parameter "${param}". Declare it as '~${param}' to make it optional.`, url.length, url.length, param)

/** What docs/reference/syntax.md asks for: defect, template, URL, read, value. */
const FIXED: [Defect, string, string, string, unknown][] = [
	[1, '/?a&=1', '/', 'request.getSearchParams', missing('a', '/')],
	[1, '/?a&=1', '/?a=2', 'request.getSearchParams', { a: '2' }],
	[1, '/?a.number=5&=x', '/', 'request.getSearchParams', { a: 5 }],
	[1, '/?a;=1', '/', 'template.getSearchParams', [new Map([['a', '']]), []]],
	[1, '/?a;.foo', '/', 'template.getSearchParams', [new Map([['a', '']]), []]],
	[1, '/?a.number=5&~=x', '/', 'request.getSearchParams', { a: 5 }],
	[2, '/u/:id', '/u/%EF%BB%BFx', 'request.getParams', { id: '\uFEFFx' }],
	[2, '/u/:id', '/u/\uFEFFx', 'request.getParams', { id: '\uFEFFx' }],
	[2, '/u/:id', '/u/%ef%bb%bfx', 'request.getStaticProps', { id: '\uFEFFx' }],
	[2, '/u/[...id]', '/u/a/\uFEFF/\uFEFF\uFEFF', 'request.getParams', { id: ['a', '\uFEFF', '\uFEFF\uFEFF'] }],
	[2, '/?~q.array&~\uFEFFk', '/?q=%EF%BB%BFa,b&\uFEFFk=1', 'request.getSearchParams', { q: ['\uFEFFa', 'b'], '\uFEFFk': '1' }],
	[2, '/:\uFEFFk', '/', 'request.getParams', missing('\uFEFFk', '/')],
	[2, '/', '/?\uFEFFa=%EF%BB%BF#\uFEFFf', 'url.getSearchParams', [new Map([['\uFEFFa', '\uFEFF']]), []]],
	[2, '/', '/#\uFEFFf', 'url.getFragment', '\uFEFFf'],
	[2, '/', '\uFEFFh:\uFEFF1/a', 'url.getHostname', '\uFEFFh'],
	[2, '/', '\uFEFFh:\uFEFF1/a', 'url.getPort', '\uFEFF1'],
	[2, '\uFEFFs://h/:\uFEFFa', '/', 'template.getProtocol', '\uFEFFs'],
	[2, '/:\uFEFFa', '/', 'template.getParams', ['\uFEFFa']],
	[3, '/?next=%2Fhome', '/', 'request.getSearchParams', { next: '/home' }],
	[3, '/:a=caf%C3%A9', '/', 'request.getParams', { a: 'café' }],
	[3, '/[a=b%20]', '/', 'request.getParams', { a: 'b ' }],
	[3, '/[a=x%5D%3F%23y]', '/', 'request.getParams', { a: 'x]?#y' }],
	[3, '/:n.number=%31', '/', 'request.getParams', { n: 1 }],
	[3, '/:n.number=%31', '/', 'template.errors', []],
	[3, '/?l.array=a%2Cb', '/', 'request.getSearchParams', { l: ['a', 'b'] }],
	[3, '/?l.enum[a,b]=a%2Cb', '/', 'template.errors', []],
	[3, '/:n.number=%78', '/', 'template.errors', [new previous.ErrorLog('E_CAST_NUMBER', 'Invalid numeric value: "x".', 11, 14)]],
	[4, '/:a.enum[x#y]', '/', 'template.getFragment', undefined],
	[4, '/:a.enum[x#y]#z', '/', 'template.getFragment', 'z'],
	[4, '/:a.enum[x?y,z]', '/', 'template.getSearchParams', [new Map(), []]],
	[4, '/:a.enum[x?y,z]?b=1', '/', 'template.getSearchParams', [new Map([['b', '1']]), []]],
	[4, '/:a.enum[x#y]#z', '/x%23y#v', 'request.getFragment', { z: 'v' }],
	[4, '/:a.enum[x#y]', '/x%23y#v', 'request.getFragment', {}],
	[5, '/:caf%C3%A9', '/1', 'request.getParams', { 'café': '1' }],
	[5, '/:caf%C3%A9', '/1', 'request.getStaticProps', { 'café': '1' }],
	[5, '/[[...caf%C3%A9]]', '/1', 'request.getParams', { 'café': ['1'] }],
	[5, '/:caf%C3%A9.number', '/x', 'request.getParams', refusal('E_CAST_NUMBER', 'Invalid numeric value: "x".', 1, 2, 'café')],
	[5, '/?caf%C3%A9', '/?café=1', 'request.getSearchParams', { 'café': '1' }],
	[5, '/?caf%C3%A9', '/?caf%C3%A9=1', 'request.getSearchParams', { 'café': '1' }],
	[5, '/?caf%C3%A9', '/', 'request.getSearchParams', missing('café', '/')],
	[5, '/?a%2Fb.number', '/?z=1&a%2Fb=x', 'request.getSearchParams', refusal('E_CAST_NUMBER', 'Invalid numeric value: "x".', 6, 13, 'a/b')],
	[5, '/?a%2Fb.number', '/?a/b=2', 'request.getSearchParams', { 'a/b': 2 }],
	[6, '/?page.number=1', '/', 'template.getSearchParams', [new Map([['page', '1']]), []]],
	[6, '/?~q&page.number&r.enum=a', '/', 'template.getSearchParams', [new Map([['q', ''], ['page', ''], ['r', 'a']]), []]],
	[7, '/a#100%', '/', 'template.getFragment', '100%'],
	[7, '/', '/a#%zz%41', 'url.getFragment', '%zz%41'],
	[7, '/a#top', '/a#100%', 'request.getFragment', { top: '100%' }],
	[7, '/a#100%', '/a#x', 'request.getFragment', { '100%': 'x' }],
	[8, '/:a.enum[b', '/z', 'request.getParams', refusal('E_CAST_ENUM', 'Value "z" is not allowed. Allowed: "b".', 1, 2, 'a')],
	[8, '/:a.enum[b,c', '/z', 'request.getParams', refusal('E_CAST_ENUM', 'Value "z" is not allowed. Allowed: "b", "c".', 1, 2, 'a')],
	[8, '/?a.enum[b', '/?a=z', 'request.getSearchParams', refusal('E_CAST_ENUM', 'Value "z" is not allowed. Allowed: "b".', 2, 5, 'a')],
	[9, '/[id(x)]', '/1', 'request.getParams', {}],
	[9, '/[id(x)]', '/1', 'template.getParams', []],
	[10, '/:x/*', '/a/b/c', 'request.getStaticProps', { x: 'a' }],
]

/** Templates that need an error, and the part it must touch. */
const REFUSED: [string, string][] = [['/~x/:id', '~'], ['/a/~', '~'], ['/~*', '~'], ['/~.a', '~'], ['/:a.', ':a.'], ['/:a.=1', ':a.'], ['/[a.]', '[a.]'], ['/[a.=1]', '[a.=1]'], ['?a.', 'a.'], ['?~a.=1', '~a.=1'], ['/pre[id]', 'pre[id]'], ['/[id]post', '[id]post'], ['/[a][b]', '[a][b]'], ['/[id(x)]', '[id(x)]'],
	['/[...a(b)]', '[...a(b)]'], ['/:a,b', ':a,b'], ['/:a]b', ':a]b'], ['/:a~b', ':a~b'], ['/:a b', ':a b'], ['/:\t', ':\t'], ['?=1', '=1'], ['?~', '~'], ['?.number', '.number'], ['?a&=1', '=1'], ['?a b', 'a b'], ['?a,b', 'a,b']]

// ------------------------------------------------------------------------------------------------ tests

/** Compares each pair, and one of every `fullEvery` in full. */
function findWrong(pairs: Iterable<[string, string]>, fullEvery = 1) {
	const kept: object[] = []
	const fixed = new Map<Defect, { count: number, wrong: object[] }>()
	for (const defect of Object.keys(DEFECTS)) fixed.set(Number(defect) as Defect, { count: 0, wrong: [] })
	let count = 0
	let reads = 0
	for (const [template, url] of pairs) {
		count++
		let comparison: Comparison
		try {
			comparison = new Comparison(template, url, count % fullEvery === 0)
		} catch (error) {
			throw new Error(`Not compared: ${JSON.stringify([template, url]).slice(0, 600)}`, { cause: error })
		}
		for (const outcome of comparison.outcomes) {
			reads++
			const isBad = isWrong(outcome)
			if (outcome.defects.length === 0 && isBad && kept.length < 5) kept.push(report(comparison, outcome))
			for (const defect of outcome.defects) {
				const entry = fixed.get(defect)!
				entry.count++
				if (isBad && entry.wrong.length < 3) entry.wrong.push(report(comparison, outcome))
			}
		}
	}
	return { count, reads, kept, fixed }
}

describe('Same answers as url-ast@5.0.0', () => {
	it.each(Object.keys(UNTESTED))('%s', (group) => {
		expect(findWrong(UNTESTED[group]!).kept).toEqual([])
	}, 60_000)

	it('arguments of a wrong type', () => {
		const values: unknown[] = [undefined, null, 1, true, {}, [], new URL('http://h/a'), new Date(0), Symbol.iterator, () => 1, Object.create(null)]
		const calls: ((library: Library, value: never) => unknown)[] = [
			(library, value) => library.parse(value).input,
			(library, value) => new library.AST(value).input,
			(library, value) => new library.Analyze(value).input,
			(library, value) => library.parseAndAnalyze(value).input,
			(library, value) => library.Analyze.create(value).input,
			(library, value) => new library.Analyze('/a', value).mode,
			(library, value) => new library.Analyze('/a', { base: value }).mode,
			(library, value) => new library.Analyze('/a').setParser(value).mode,
			(library, value) => library.Analyze.create('/a', value).mode,
		]
		for (const value of [...values, '/a']) {
			for (const call of calls) expect(attempt(() => call(current, value as never))).toBe(attempt(() => call(previous, value as never)))
		}
	})

	it('a base set later, a base from another copy and the shape of a thrown error', () => {
		const read = (library: Library) => {
			const analyzer = new library.Analyze('/users/x?a=1') as unknown as current.Analyze
			const before = analyzer.mode
			const request = analyzer.setParser(new library.Analyze('/users/:id.number?a') as never) as unknown as current.Analyze
			let thrown: unknown
			try {
				request.getParams()
			} catch (error) {
				thrown = error
			}
			const other = new library.Analyze('/users/7', new previous.Analyze('/users/:id.number') as never) as unknown as current.Analyze
			return [before, request.mode, request.getSearchParams(), thrown instanceof library.ErrorLog, thrown instanceof Error, String(thrown), (thrown as Log).toString('/users/x'),
				JSON.stringify(thrown), Object.keys(thrown as object), other.getParams(), new library.Analyze('/a').getStaticProps()]
		}
		expect(attempt(() => read(current))).toBe(attempt(() => read(previous)))
	})
})

describe('Defects of 5.0.0', () => {
	it.each(FIXED)('%d: %j with %j, %s', (defect, template, url, read, value) => {
		const outcome = new Comparison(template, url).outcomes.find((item) => item.read === read)!
		expect(DEFECTS[defect]).toBeString()
		expect(outcome.actual).toBe(typeof value === 'string' && value.startsWith('throws ') ? value : encode(value))
	})

	it.each(REFUSED)('9: %j has an error', (template, part) => {
		const start = template.lastIndexOf(part)
		const errors = current.parse(template).errors.filter((error) => error.code === 'E_INVALID_SYNTAX' && overlaps(error, { start, end: start + part.length }))
		expect(errors.length).toBeGreaterThan(0)
	})
})

describe('Oracle', () => {
	it('gives the values written by hand', () => {
		for (const [, template, url, read, value] of FIXED) {
			const outcome = new Comparison(template, url).outcomes.find((item) => item.read === read)!
			expect([template, url, outcome.expected]).toEqual([template, url, typeof value === 'string' && value.startsWith('throws ') ? value : encode(value)])
		}
		for (const [template] of REFUSED) expect([template, new Oracle(template).invalid.length > 0]).toEqual([template, true])
	})
})

describe(`${ITERATIONS} random pairs of template and URL`, () => {
	let result: ReturnType<typeof findWrong> | undefined
	const run = () => result ??= findWrong(generate(ITERATIONS), 4)

	it('same answers as url-ast@5.0.0 outside the defects', () => {
		const { count, reads, kept } = run()
		expect(count).toBe(ITERATIONS)
		expect(reads).toBeGreaterThan(ITERATIONS * 24)
		expect(kept).toEqual([])
	}, 3_600_000)

	it.each(Object.entries(DEFECTS))('defect %s: %s', (defect) => {
		const { count, wrong } = run().fixed.get(Number(defect) as Defect)!
		expect(count).toBeGreaterThan(0)
		expect(wrong).toEqual([])
	}, 3_600_000)
})
