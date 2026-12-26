import { describe, expect, expectTypeOf, it } from 'bun:test'
import { Analyze, type NormalizePath, type ParsePath, type ParseSearch } from '../src'

/** Compiles only when `Type` is exactly the type of the expected value. */
const typed = <Type extends string>(value: Type): string => value

describe('NormalizePath', () => {
  it('is what getPathname() returns', () => {
    const cases = [
      ['/robots.txt', typed<NormalizePath<'/robots.txt'>>('/robots.txt')],
      ['/v1.0/:id.number', typed<NormalizePath<'/v1.0/:id.number'>>('/v1.0/:id')],
      ['/a/:~id.number=42?b=1#c', typed<NormalizePath<'/a/:~id.number=42?b=1#c'>>('/a/:id')],
      ['/a/[id.number=1]/b.c', typed<NormalizePath<'/a/[id.number=1]/b.c'>>('/a/[id]/b.c')],
      ['/a/[[id.number]]', typed<NormalizePath<'/a/[[id.number]]'>>('/a/[[id]]')],
      ['/d/[...path]', typed<NormalizePath<'/d/[...path]'>>('/d/[...path]')],
      ['/d/[[...path]]', typed<NormalizePath<'/d/[[...path]]'>>('/d/[[...path]]')],
      ['/~a/b', typed<NormalizePath<'/~a/b'>>('/~a/b')],
    ] as const
    for (const [template, pathname] of cases) expect(new Analyze(template).getPathname()).toBe(pathname)
  })
})

describe('ParseSearch', () => {
  it('splits the declarations on "&" and ";"', () => {
    const template = new Analyze('/a/:id?x;y.number&~z.boolean')
    const search: ParseSearch<'?x;y.number&~z.boolean'> = new Analyze('/a/1?x=1&y=2', template).getSearchParams()
    const { x, y, z }: { x: string, y: number, z: boolean | undefined } = search
    expect([x, y, z]).toEqual(['1', 2, undefined])
  })
})

describe('Declarations with a default', () => {
  it('a dot or an equals sign in the default is not part of the name or of the type', () => {
    const query = new Analyze('/a', new Analyze('/a?v=1.5&host=example.com&x=a.number&~o=b.c&n.number=1.5&r.enum[a,b.c]=b.c&t.string=k=v.w')).getSearchParams()
    expectTypeOf(query).toEqualTypeOf<{
      v: string, host: string, x: string, o: string | undefined, n: number, r: string[], t: string
    }>()
    expect(query).toEqual({ v: '1.5', host: 'example.com', x: 'a.number', o: 'b.c', n: 1.5, r: ['b.c'], t: 'k=v.w' })

    const colon = new Analyze('/', new Analyze('/:id=1.5')).getParams()
    expectTypeOf(colon).toEqualTypeOf<{ id: string }>()
    expect(colon).toEqual({ id: '1.5' })

    const bracket = new Analyze('/', new Analyze('/[b=c.d]')).getParams()
    expectTypeOf(bracket).toEqualTypeOf<{ b: string }>()
    expect(bracket).toEqual({ b: 'c.d' })
  })

  it('an equals sign in the list of an enum does not start the default', () => {
    expectTypeOf<ParsePath<'/a?r.enum[a=b,c]'>['searchParams']>().toEqualTypeOf<{ r: string[] }>()
    expect(new Analyze('/a?r=c', new Analyze('/a?r.enum[a=b,c]')).getSearchParams()).toEqual({ r: ['c'] })
  })
})
