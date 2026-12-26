import { expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import * as node from '../src'
import { guard } from '../src/bridge'
import * as browser from '../src/browser'
import type { EngineExports } from '../src/types/engine'

const { parseUrl, Template } = node
const WASM = `${import.meta.dir}/../dist/wasm/wasm_bg.wasm`
const { instance } = await WebAssembly.instantiate(readFileSync(WASM))
const engine = instance.exports as unknown as EngineExports
const encoder = new TextEncoder()

const MAX_UNITS = 65535
const NODES = 20
const TREE_ROOM = 6
/** Words after the buffer that only a write past its end can change. */
const GUARD = 1 << 20
const UNTOUCHED = 0x5a5a5a5a
const MAX_GZIP_BYTES = 42747

/** Reads a tree and tells where its last record ends, how large the buffer is, and what was written after it. */
function readTree(input: string, mode: 'template' | 'url') {
	const bytes = encoder.encode(input)
	const words = engine.ua_room(TREE_ROOM, bytes.length, 0)
	const textBytes = engine.ua_room(3, bytes.length, 0)
	const source = engine.blood_alloc(bytes.length, 16)
	const out = engine.blood_alloc((words + GUARD) * 4, 16)
	const text = engine.blood_alloc(textBytes, 16)
	new Uint8Array(engine.memory.buffer).set(bytes, source)
	new Uint32Array(engine.memory.buffer, out, words + GUARD).fill(UNTOUCHED)
	engine.ua_open(out, words, 7)
	if (mode === 'url') engine.ua_tree(source, bytes.length, bytes.length, input.length, out, words, text, textBytes)
	else engine.ua_compile(source, bytes.length, bytes.length, input.length, 1, out, words, text, textBytes)
	const answer = new Uint32Array(engine.memory.buffer, out, words + GUARD)
	const count = answer[NODES + 1]!
	const end = answer[NODES]! + 4 * count
	const overwritten = answer.subarray(words).findIndex((word) => word !== UNTOUCHED)
	engine.blood_free(source, bytes.length)
	engine.blood_free(out, (words + GUARD) * 4)
	engine.blood_free(text, textBytes)
	return { count, end, words, overwritten }
}

// `:a` and `a&` hold the most words for each byte of a template, `=&` those of a URL.
const texts = [':::', '=&=&', '////', ':a:a', 'a&a&'].flatMap((text) => [text, `?${text}`])

it.each(texts.flatMap((text) => [[text, 'template'], [text, 'url']] as const))('keeps the tree of %s, repeated, inside its buffer as a %s', (text, mode) => {
	const prefix = text[0] === '?' ? '?' : ''
	const unit = text.slice(prefix.length)
	for (const units of [text.length, 1024, MAX_UNITS]) {
		const { count, end, words, overwritten } = readTree((prefix + unit.repeat(units)).slice(0, units), mode)
		expect(count).toBeGreaterThan(0)
		expect(end).toBeLessThanOrEqual(words)
		expect(overwritten).toBe(-1)
	}
})

/** Counts the calls that write a tree while `run` uses the engine of the library. */
function countTrees(run: () => void): number {
	return guard((current) => {
		const { exports } = current
		let trees = 0
		const counted: EngineExports = {
			...exports,
			ua_tree: (...args) => {
				trees++
				return exports.ua_tree(...args)
			},
			ua_compile: (...args) => {
				if (args[4] === 1) trees++
				return exports.ua_compile(...args)
			},
		}
		Object.assign(current, { exports: counted })
		try {
			run()
		} finally {
			Object.assign(current, { exports })
		}
		return trees
	})
}

it('counts the trees that root asks for', () => {
	expect(countTrees(() => new Template('/a').ast.root)).toBe(1)
	expect(countTrees(() => parseUrl('/a').ast.root)).toBe(1)
})

it.each([
	['a template', () => new Template('/users/:id.number?tab=posts')],
	['a URL', () => parseUrl('/users/42?tab=info')],
	['a URL with a template', () => new Template('/users/:id.number?tab=posts').parse('/users/42?tab=info')],
])('reads the values of %s without its tree', (_, create) => {
	expect(countTrees(() => {
		const parsed = create()
		parsed.getParams()
		parsed.getSearchParams()
	})).toBe(0)
})

it.each([
	['parseUrl', '/a?x=%zz', parseUrl, []],
	['new Template', '/a?x=%zz', (input: string) => new Template(input), []],
	['new Template', '/a//b?x=%zz', (input: string) => new Template(input), ['E_CONSECUTIVE_SLASHES']],
] as const)('%s reads the malformed escape of %s without its tree and reports it once', (_, input, create, reading) => {
	const parsed = create(input)
	expect(countTrees(() => {
		parsed.getSearchParams()
		parsed.getSearchParams()
	})).toBe(0)
	expect(parsed.errors.map(({ code }) => code)).toEqual([...reading, 'E_DECODE_URI'])
})

it('reads errors and isDynamic of a template without its tree', () => {
	expect(countTrees(() => {
		const { ast, errors } = new Template('/users/:id//posts')
		expect(errors).toHaveLength(1)
		expect(ast.isDynamic).toBe(true)
	})).toBe(0)
})

it('exports the same names from both entry points', () => {
	expect(Object.keys(browser).sort()).toEqual(Object.keys(node).sort())
})

it('keeps the WASM within its size limit', () => {
	const { stdout } = Bun.spawnSync(['gzip', '-9', '-c', WASM])
	expect(stdout.length).toBeGreaterThan(0)
	expect(stdout.length).toBeLessThanOrEqual(MAX_GZIP_BYTES)
})
