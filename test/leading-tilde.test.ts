import { describe, expect, it } from 'bun:test'
import { Template } from '../src'

const MESSAGE = 'Unexpected \'~\' at the start of a segment. An optional parameter is written \':~id\', and \'~\' as text is written \'%7E\'.'

describe('a "~" at the start of a text segment', () => {
	it.each([
		['/~x/:id', 1, '/~x/:id'],
		['~x/:id', 0, '/~x/:id'],
		['/a/~', 3, '/a/~'],
		['/~me/', 1, '/~me/'],
		['/~~x', 1, '/~~x'],
		['/~*', 1, '/~*'],
		['https://h/~x', 10, '/~x'],
	])('is an error in %j and stays in the path', (text, start, pathname) => {
		const template = new Template(text as string)
		expect(template.errors.map((error) => [error.code, error.message, error.start, error.end])).toEqual([['E_INVALID_SYNTAX', MESSAGE, start, start + 1]])
		expect(template.getPathname()).toBe(pathname)
	})

	it('is compared with the URL', () => {
		const template = new Template('/~x/:id')
		expect(template.parse('/~x/42').getStaticProps()).toEqual({ id: '42' })
		expect(template.parse('/x/42').getStaticProps()).toEqual({} as never)
	})

	it.each(['/%7Ex/:id', '/a~b/:id', '/:~id', '/[~id]', '/x?~q'])('is not an error in %j', (text) => {
		expect(new Template(text as string).errors).toEqual([])
	})

	it('does not make fixed text optional', () => {
		const template = new Template('/~v1/users/:id')
		expect(template.hasErrors()).toBe(true)
		expect(template.parse('/~v1/users/42').getStaticProps()).toEqual({ id: '42' })
		for (const url of ['/users/42', '/v1/users/42']) expect(template.parse(url).getStaticProps()).toEqual({} as never)
		expect(() => template.parse('/users/42').getParams()).toThrow('Missing value for the parameter "id"')
	})

	it.each(['/~v1', '/a/~v1/:id', '~http://h/a', 'http://~h/a', 'http://h:~80/a', 'http://~u@h/a', '/a/:id~', '/a/[...~p]', '/a/[~...p]', '/a?q~', '/a?q.~number'])('is refused outside a parameter, in %j', (text) => {
		expect(new Template(text as string).hasErrors()).toBe(true)
	})

	it.each([['/a/:~p', '/a'], ['/a/[~p]', '/a'], ['/a/[[p]]', '/a'], ['/a?~p', '/a'], ['/a?q&~p.number', '/a?q=1']])('makes the parameter optional in %j', (text, url) => {
		const template = new Template(text as string)
		expect(template.errors).toEqual([])
		const request = template.parse(url)
		expect({ ...request.getParams(), ...request.getSearchParams() }).not.toHaveProperty('p')
	})

	it('reads many of them', () => {
		const template = new Template('/~'.repeat(20_000) as string)
		expect(template.errors.length).toBeGreaterThan(1)
		expect(template.getPathname()).toBe('/~'.repeat(20_000))
	})
})
