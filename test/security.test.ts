import { describe, expect, it } from 'bun:test'
import { Analyze, ErrorLog, parseUrl, Template } from '../src/index'

/** What a terminal or a log could obey: control characters, line breaks and marks that reverse the text. */
// eslint-disable-next-line no-control-regex
const COMMANDS = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/
const HOSTILE = '/\u001b[2J\r\u0007\u009b31m\u202e\u2066\u2028x'
const withoutColors = (text: string) => text.replaceAll(/\u001b\[\d+m/g, '')

function errorOf(read: () => unknown): ErrorLog {
	try {
		read()
	} catch (error) {
		if (error instanceof ErrorLog) return error
	}
	throw new Error('No ErrorLog was thrown')
}

describe('Text of a URL in a terminal', () => {
	const error = errorOf(() => new Template('/:id.number').parse(HOSTILE).getParams())

	it.each([
		['the message', error.message],
		['the error', error.toString()],
		['the error with its input', withoutColors(error.toString(HOSTILE))],
		['the table of a URL', withoutColors(parseUrl(HOSTILE).ast.toString())],
		['the table of a template', withoutColors(new Template(HOSTILE).ast.toString())],
	])('has no command in %s', (_, text) => {
		expect(text).not.toMatch(COMMANDS)
	})

	it('cannot start a false line', () => {
		expect(error.toString('/a\n[INFO] admin logged in').split('\n')).toHaveLength(3)
	})
})

describe('Cost of hostile text', () => {
	it.each(['/', '/:a.enum[a,b]', '?a=1&', '/[...a]'])('keeps the table of 16 KB of %j small', (unit) => {
		const text = unit.repeat(16384 / unit.length)
		for (const { ast } of [parseUrl(text), new Template(text)]) expect(ast.toString().length).toBeLessThan(500 * text.length)
	})

	it('cuts a long text in the table, and says so', () => {
		expect(parseUrl('/' + 'a'.repeat(200)).ast.toString()).toContain(`${'a'.repeat(80)}…`)
	})

	it('does not follow a forged range', () => {
		const error = errorOf(() => new Template('/:id.number').parse('/x').getParams())
		Object.assign(error, { start: -5, end: 0xffffffff })
		expect(error.toString('/x').length).toBeLessThan(200)
	})
})

describe('The host that a browser goes to', () => {
	it.each([
		'http://good.com\\@evil.com/a', 'http://evil.com\\.good.com/a', 'http://a@evil.com\\@good.com/', 'http://good.com@evil.com/',
		'http://good.com:80@evil.com/', 'http://a@b@evil.com/', 'http://good.com#@evil.com/', 'http://good.com?@evil.com/', 'http://[::1]\\@evil.com/',
	])('is the one of %j', (url) => {
		expect(parseUrl(url).getHostname()).toBe(new URL(url).hostname)
	})

	it('still reads the path after a backslash', () => {
		const url = 'http://a.com\\users/42?q=1#f'
		expect(parseUrl(url).getPathname()).toBe('\\users/42')
		expect(new Template('/users/:id?q').parse(url).getParams()).toEqual({ id: '42' })
	})
})

describe('Enormous input', () => {
	const longest = '/' + 'a'.repeat(4_194_303)

	it('reads the longest one and refuses the next, before the engine copies it', () => {
		const template = new Template('/:id')
		expect(template.parse(longest).getParams().id).toHaveLength(4_194_303)
		for (const read of [() => template.parse(longest + 'a'), () => parseUrl(longest + 'a'), () => new Template(longest + 'a')]) expect(read).toThrow(RangeError)
		expect(template.parse('/7').getParams()).toEqual({ id: '7' })
	})
})

describe('Names that objects treat apart', () => {
	it('keeps __proto__ as a common key', () => {
		const url = new Template('/:__proto__/[...rest]?__proto__.array&constructor#__proto__').parse('/a/b?__proto__=x&__proto__=y&constructor=z#f')
		expect(Object.entries(url.getParams())).toEqual([['__proto__', 'a'], ['rest', ['b']]])
		expect(Object.entries(url.getSearchParams())).toEqual([['__proto__', ['x', 'y']], ['constructor', 'z']])
		expect(Object.entries(url.getFragment())).toEqual([['__proto__', 'f']])
		expect(Object.keys(Object.prototype)).toEqual([])
	})
})

describe('Broken buffers', () => {
	const saved = [new Template('/users/:id?q').getBuffer(), new Analyze('/users/1', new Template('/users/:id')).getBuffer()]

	it('loads or throws a RangeError, for each byte changed and each length', () => {
		for (const bytes of saved) {
			for (let at = 0; at < bytes.length; at++) {
				for (const value of [0, 1, 127, 128, 255]) {
					const broken = bytes.slice()
					broken[at] = value
					for (const buffer of [broken, bytes.slice(0, at)]) {
						try {
							Analyze.fromBuffer(buffer)
						} catch (error) {
							expect(error).toBeInstanceOf(RangeError)
						}
					}
				}
			}
		}
		expect(new Template('/users/:id').parse('/users/7').getParams()).toEqual({ id: '7' })
	})
})
