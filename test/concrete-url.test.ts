import { describe, expect, it } from 'bun:test'
import { Analyze, InternalExpression, parse } from '../src'

describe('Concrete URL: path values', () => {
  const template = new Analyze('/u/:id')
  const bracket = new Analyze('/u/[id]')

  it.each([
    '[x', '[]', '[[', '[[]]', '[a.foo]', '[a,b]', 'x[]', '[:id]', '[...]', '[..a]', 'a:b', ':id', 'a;b=1', 'a=b', 'a&b',
    '~me', 'a~b', '*', 'a*b', 'a.b.c', '.number', 'a,b', '@me', 'é', '日本', '\u{1F600}'
  ])('keeps the segment %j', (segment) => {
    for (const base of [template, bracket]) {
      const request = new Analyze(`/u/${segment}`, base)
      expect(request.getParams()).toEqual({ id: segment })
      expect(request.getStaticProps()).toEqual({ id: segment })
      expect(request.errors).toEqual([])
      expect(new Analyze(`/u/${segment}`).setParser(base).getParams()).toEqual({ id: segment })
    }
  })

  it('gives different values to different URLs', () => {
    const ids = ['x', 'x[]', '[x]'].map((segment) => new Analyze(`/u/${segment}`, template).getParams().id)
    expect(new Set(ids).size).toBe(3)
  })

  it('keeps bracket segments in a catch-all and decodes them', () => {
    const request = new Analyze('/d/[a]/%5Bb%5D/c:1', new Analyze('/d/[...path]'))
    expect(request.getParams()).toEqual({ path: ['[a]', '[b]', 'c:1'] })
  })

  it('reads a URL shorter than the template without failing', () => {
    expect(new Analyze('/a', new Analyze('/a/b/c/[...x]')).getParams()).toEqual({ x: [] })
    expect(new Analyze('/a', new Analyze('/a/:~b/:c.number=3')).getParams()).toEqual({ c: 3 } as never)
  })

  it('refuses numbers that are not finite', () => {
    for (const value of ['inf', 'infinity', 'NaN', '1e999']) {
      expect(() => new Analyze(`/u/${value}`, new Analyze('/u/:id.number')).getParams()).toThrow(expect.objectContaining({ code: 'E_CAST_NUMBER' }))
    }
  })

  it('places a cast error on the UTF-16 range of the value', () => {
    const request = new Analyze('/\u{1F600}/abc', new Analyze('/:name/:id.number'))
    expect(() => request.getParams()).toThrow(expect.objectContaining({ start: 4, end: 7, param: 'id' }))
  })

  it('keeps the position of a segment after an empty one', () => {
    const optional = new Analyze('/users//edit', new Analyze('/users/:~id/:page'))
    expect(optional.getParams()).toEqual({ page: 'edit' } as never)
    expect(new Analyze('/a//b/', new Analyze('/a/[...path]')).getParams()).toEqual({ path: ['b'] })
    for (const input of ['/users//edit', '//users/1/edit', '/users/1//edit']) {
      expect(new Analyze(input, new Analyze('/users/:id/edit')).getStaticProps()).toEqual({})
    }
    expect(new Analyze('/users/1/edit/', new Analyze('/users/:id/edit')).getStaticProps()).toEqual({ id: '1' })
  })
})

describe('Concrete URL: query and fragment', () => {
  it.each([
    ['/u/42?next=/home', { next: '/home' }],
    ['/u?url=https://x.com/a&z=1', { url: 'https://x.com/a', z: '1' }],
    ['/u?t=12:30&e=a=b&q=what?', { t: '12:30', e: 'a=b', q: 'what?' }],
    ['/u?ids[]=1&ids[]=2&a.b=3', { 'ids[]': ['1', '2'], 'a.b': '3' }],
    ['/u?a=1;b=2&~c=*', { a: '1;b=2', '~c': '*' }],
    ['/u?&&=x&a', { a: '' }],
    ['/u#?a=1', {}],
  ])('reads %s without errors', (input, expected) => {
    const url = new Analyze(input, { mode: 'url' })
    expect(Object.fromEntries(url.getSearchParams())).toEqual(expected)
    expect(url.getParams()).toEqual([])
    expect(url.hasErrors()).toBe(false)
    expect(url.ast.isDynamic).toBe(false)
  })

  it('joins the values of a repeated key declared as a list, and keeps the last one otherwise', () => {
    const template = new Analyze('/?tags.array&~ids[].array&~role.enum[a,b]&~n.number')
    const url = new Analyze('/?tags=a,b&n=1&tags=c&ids[]=1&ids[]=2&role=a&role=b&n=2', template)
    expect(url.getSearchParams()).toEqual({ tags: ['a', 'b', 'c'], n: 2, 'ids[]': ['1', '2'], role: ['a', 'b'] } as never)
  })

  it('reports malformed escapes of a query, with their position', () => {
    const url = new Analyze('/é?ok=1&%ZZ=1&b=%ZZ', { mode: 'url' })
    expect(Object.fromEntries(url.getSearchParams())).toEqual({ ok: '1' })
    expect(url.errors.map((error) => [error.code, error.start, error.end])).toEqual([['E_DECODE_URI', 8, 13], ['E_DECODE_URI', 14, 19]])
  })

  it('reads the fragment as literal text', () => {
    const url = new Analyze('/a#/b/:c?d=1#e', { mode: 'url' })
    expect(url.getFragment()).toBe('/b/:c?d=1#e')
    expect(url.ast.getFragmentNode()?.body.map((node) => url.ast.getContent(node))).toEqual(['/b/:c?d=1#e'])
  })

  it('agrees with the platform URL on the origin and the query', () => {
    for (const href of ['https://user:pw@example.com:8443/a/b?x=1&y=/z#top', 'http://[::1]:3000/a', 'http://[::1]/', 'ws://h/?a=1']) {
      const url = new Analyze(href, { mode: 'url' })
      const platform = new URL(href)
      expect(url.getProtocol()).toBe(platform.protocol.slice(0, -1))
      expect(url.getHostname()).toBe(platform.hostname)
      expect(url.getPort() ?? '').toBe(platform.port)
      expect(url.getPathname()).toBe(platform.pathname)
      expect(Object.fromEntries(url.getSearchParams())).toEqual(Object.fromEntries(platform.searchParams))
    }
  })

  it('reads an authority without a scheme, and a path without an authority', () => {
    const url = new Analyze('localhost:3000/a', { mode: 'url' })
    expect([url.getHostname(), url.getPort(), url.getPathname()]).toEqual(['localhost', '3000', '/a'])
    const path = new Analyze('//a//b/', { mode: 'url' })
    expect([path.getHostname(), path.getPathname(), path.hasErrors()]).toEqual([undefined, '//a//b/', false])
    expect(new Analyze('http://[::1', { mode: 'url' }).getHostname()).toBe('[')
  })
})

describe('Parse mode', () => {
  it('is template without a base and url with one', () => {
    const template = new Analyze('/u/:id')
    expect(template.mode).toBe('template')
    expect(new Analyze('/u/1', template).mode).toBe('url')
    expect(new Analyze('/u/:id', { base: template, mode: 'template' }).mode).toBe('template')
  })

  it('rebuilds the tree when a base changes the mode', () => {
    const request = new Analyze('/u/[x')
    expect(request.errors).toHaveLength(1)
    request.setParser(new Analyze('/u/:id'))
    expect(request.errors).toEqual([])
    expect(request.ast.nodes.map((node) => node.expression)).toEqual([InternalExpression.Path, InternalExpression.Path])
  })

  it('is kept by getBuffer and fromBuffer', () => {
    for (const mode of ['url', 'template', undefined] as const) {
      const copy = Analyze.fromBuffer(new Analyze('/a//:b', mode ? { mode } : {}).getBuffer())
      expect(copy.mode).toBe(mode ?? 'template')
      expect(copy.getPathname()).toBe(mode === 'url' ? '/a//:b' : '/a/:b')
    }
  })

  it('is accepted by parse', () => {
    expect(parse('/a/:b').isDynamic).toBe(true)
    expect(parse('/a/:b', { mode: 'url' }).isDynamic).toBe(false)
  })
})
