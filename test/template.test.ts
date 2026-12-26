import { describe, expect, expectTypeOf, test } from 'bun:test'
import { Analyze, ErrorLog, parseUrl, Template } from '../src'

describe('Template', () => {
  test('parse() reads the values with their types', () => {
    const user = new Template('/users/:id.number?tab&~page.number#section')
    const url = user.parse('/users/42?tab=posts#bio')

    expectTypeOf(url.getParams()).toEqualTypeOf<{ id: number }>()
    expectTypeOf(url.getSearchParams().tab).toEqualTypeOf<string>()
    expectTypeOf(url.getSearchParams().page).toEqualTypeOf<number | undefined>()
    expect(url.getParams()).toEqual({ id: 42 })
    expect(url.getSearchParams() as object).toEqual({ tab: 'posts' })
    expect(url.getFragment()).toEqual({ section: 'bio' })
    expect(url.mode).toBe('url')
  })

  test('one template reads many URLs, each with its own answer', () => {
    const user = new Template('/users/:id.number')
    const [first, second] = [user.parse('/users/1'), user.parse('/users/2')]

    expect(first.getParams()).toEqual({ id: 1 })
    expect(second.getParams()).toEqual({ id: 2 })
    expect(first.getParams()).toEqual({ id: 1 })
  })

  test('a refused value is thrown by the getter, not by parse()', () => {
    const url = new Template('/users/:id.number').parse('/users/abc')

    expect(() => url.getParams()).toThrow(ErrorLog)
  })

  test('the template describes itself and lists its mistakes', () => {
    const user = new Template('/users/:id.number?tab')

    expect(user.getParams()).toEqual(['id'])
    expect(user.getPathname()).toBe('/users/:id')
    expect(user.hasErrors()).toBe(false)
    expect(new Template('/users/:').hasErrors()).toBe(new Analyze('/users/:').hasErrors())
  })

  test('gives the same answers as the two calls of Analyze', () => {
    const path = '/files/[...rest]?sort=name&ids.array'
    const url = '/files/a/b%20c?ids=1,2'
    const [now, before] = [new Template(path).parse(url), new Analyze(url, new Analyze(path))]

    expect(now.getParams()).toEqual(before.getParams())
    expect(now.getSearchParams()).toEqual(before.getSearchParams())
    expect(Buffer.from(now.getBuffer())).toEqual(Buffer.from(before.getBuffer()))
  })

  test('refuses what is not a string', () => {
    expect(() => new Template(1 as never)).toThrow(TypeError)
    expect(() => new Template('/a').parse(undefined as never)).toThrow(TypeError)
  })

  test('fromBuffer() gives back a template that parses', () => {
    const saved = new Template('/users/:id.number').getBuffer()
    const url = new Template('/users/:id.number').parse('/users/1').getBuffer()

    expect(Template.fromBuffer(saved).parse('/users/42').getParams()).toEqual({ id: 42 } as never)
    expect(() => Template.fromBuffer(url)).toThrow('the buffer holds a URL')
    expect(() => Template.fromBuffer(parseUrl('/users/1').getBuffer())).toThrow(TypeError)
  })
})

test('parseUrl() reads a URL without a template, where : and [ are text', () => {
  const url = parseUrl('https://example.com:8080/a/:b/[c]?tab=posts&tab=likes#top')

  expect(url.getHostname()).toBe('example.com')
  expect(url.getPort()).toBe('8080')
  expect(url.getPathname()).toBe('/a/:b/[c]')
  expect(url.getSearchParams().get('tab')).toEqual(['posts', 'likes'])
  expect(url.getFragment()).toBe('top')
})
