import { describe, expect, expectTypeOf, it } from 'bun:test'
import { Analyze, parse, walk, type ParsePath } from '../src'

/**
 * Template rules for the query and for bracket segments:
 * - A raw `/` in a query is refused (`?/x`, `?q=/x`); `%2F` is the escape.
 * - The type goes inside the brackets: `[id.number]` and `[[id.number]]` are
 *   accepted, `[id].number` is refused.
 * - `[:id]`, `[]`, `[[]]`, `[[...]]`, `[` and `[.number]` are refused.
 */
describe('Parser: slash em query', () => {
  it('rejeita slash imediatamente depois de ?', () => {
    const ast = parse('/users/:id.number?/teste')
    expect(ast.errors.some((error) => error.code === 'E_INVALID_SYNTAX' && error.start === 18)).toBe(true)
  })

  it('rejeita slash no começo de uma search param vazia', () => {
    const ast = parse('?/x')
    expect(ast.errors.some((error) => error.code === 'E_INVALID_SYNTAX' && error.start === 1)).toBe(true)
  })

  it('rejeita slash cru depois de =', () => {
    const ast = parse('?test=/teste')
    expect(ast.errors.some((error) => error.code === 'E_INVALID_SYNTAX')).toBe(true)
  })

  it('aceita slash escapado como %2F', () => {
    const ast = parse('?q=%2Fx')
    expect(ast.errors.length).toBe(0)
  })

  it('mantém um único erro para slash depois do nome do parâmetro', () => {
    const ast = parse('?q/')
    expect(ast.errors.filter((error) => error.code === 'E_INVALID_SYNTAX').length).toBe(1)
  })
})

describe('Parser: colchetes', () => {
  it('rejeita colon dentro do colchete', () => {
    const ast = parse('/users/[:id]')
    expect(ast.errors.some((error) => error.code === 'E_INVALID_SYNTAX')).toBe(true)
  })

  it('aceita anotação de tipo dentro do colchete', () => {
    const ast = parse('/users/[id.number]')
    expect(ast.errors.length).toBe(0)
  })

  it('aceita colchete duplo com tipo', () => {
    const ast = parse('/users/[[id.number]]')
    expect(ast.errors.length).toBe(0)
    const optional: string[] = []
    walk(ast.root, (node) => {
      if (node.type === 'Parameter' && node.optional) optional.push(node.name)
    })
    expect(optional).toEqual(['id'])
  })

  it('aceita catch-all opcional', () => {
    const ast = parse('/docs/[[...slug]]')
    expect(ast.errors.length).toBe(0)
  })

  it('rejeita tipo depois do colchete e mostra a forma certa', () => {
    expect(parse('/users/[id].number').errors.map((error) => error.message)).toEqual([
      'Unexpected \'.number\' after a bracket segment. The type goes inside the brackets: \'[id.number]\'.'
    ])
    expect(parse('/users/[[id]].number').errors[0]?.message).toContain('\'[[id.number]]\'')
  })

  it('aceita default dentro do colchete', () => {
    expect(parse('/users/[id.number=42]').errors).toEqual([])
    expect(parse('/users/[id=me]').errors).toEqual([])
    expect(parse('/users/[id.number=x]').errors[0]?.code).toBe('E_CAST_NUMBER')
  })

  it('guarda um segmento recusado como texto', () => {
    for (const segment of ['[', '[]', '[[a]', '[a b]', '[ a ]', '[:id]', '[..a]', '[...]', '[...a.number]', '[~...a]']) {
      const template = new Analyze(`/u/${segment}/x`)
      expect(template.errors).toHaveLength(1)
      expect(template.getPathname()).toBe(`/u/${segment}/x`)
      expect(template.ast.isDynamic).toBe(false)
    }
  })

  it('sugere a forma do catch-all opcional', () => {
    expect(parse('/d/[~...slug]').errors[0]?.message).toContain('[[...slug]]')
  })

  it('rejeita lista em tipo que não é enum e texto depois da lista', () => {
    expect(parse('/u/:id.number[1]').errors[0]?.message).toContain('does not accept parameters')
    expect(parse('/u/:id.enum[a]x').errors[0]?.message).toContain('Unexpected text after the enum list')
  })

  it('rejeita tipo desconhecido depois do colchete', () => {
    const ast = parse('/users/[id].teste')
    expect(ast.errors.some((error) => error.code === 'E_INVALID_SYNTAX')).toBe(true)
  })

  it('rejeita colchete vazio', () => {
    expect(parse('/users/[]').errors.length).toBeGreaterThan(0)
  })

  it('rejeita colchete duplo vazio', () => {
    expect(parse('/users/[[]]').errors.length).toBeGreaterThan(0)
  })

  it('rejeita catch-all opcional vazio', () => {
    expect(parse('/users/[[...]]').errors.length).toBeGreaterThan(0)
  })

  it('rejeita colchete não fechado', () => {
    expect(parse('/users/[').errors.length).toBeGreaterThan(0)
  })

  it('rejeita colchete que começa com tipo', () => {
    expect(parse('/users/[.number]').errors.length).toBeGreaterThan(0)
  })
})

describe('Parser: default x tipo', () => {
  it('rejeita default não numérico', () => {
    const ast = parse('/?test.number=1tags.array')
    expect(ast.errors.some((error) => error.code === 'E_CAST_NUMBER')).toBe(true)
  })

  it('aceita decimal no default numérico', () => {
    const ast = parse('?page.number=1.5')
    expect(ast.errors.length).toBe(0)
  })

  it('rejeita default booleano inválido', () => {
    const ast = parse('?active.boolean=maybe')
    expect(ast.errors.some((error) => error.code === 'E_CAST_BOOLEAN')).toBe(true)
  })

  it('aceita default booleano válido', () => {
    const ast = parse('?active.boolean=true')
    expect(ast.errors.length).toBe(0)
  })

  it('rejeita default fora do enum', () => {
    const ast = parse('?role.enum[Admin,User]=Guest')
    expect(ast.errors.some((error) => error.code === 'E_CAST_ENUM')).toBe(true)
  })

  it('aceita default dentro do enum', () => {
    const ast = parse('?role.enum[Admin,User]=Admin')
    expect(ast.errors.length).toBe(0)
  })

  it('rejeita default numérico inválido em path', () => {
    const ast = parse('/users/:id.number=42x')
    expect(ast.errors.some((error) => error.code === 'E_CAST_NUMBER')).toBe(true)
  })

  it('aceita default numérico em path', () => {
    const ast = parse('/users/:id.number=42')
    expect(ast.errors.length).toBe(0)
  })
})

describe('Parser: slash depois do tipo de query', () => {
  it('rejeita path depois de .number sem =', () => {
    const ast = parse('/?teste.number/teste')
    expect(ast.errors.some((error) => error.code === 'E_INVALID_SYNTAX')).toBe(true)
  })

  it('rejeita path depois de .number com valor', () => {
    const ast = parse('?page.number=1/teste')
    expect(ast.errors.some((error) => error.code === 'E_INVALID_SYNTAX')).toBe(true)
  })
})

describe('Parser: & e ; em path', () => {
  it('rejeita & depois de um tipo de path', () => {
    const ast = parse('/users/:id.number&/')
    expect(ast.errors.some((error) => error.code === 'E_INVALID_SYNTAX')).toBe(true)
  })

  it('rejeita & depois de uma variável de path', () => {
    const ast = parse('/users/:id&/')
    expect(ast.errors.some((error) => error.code === 'E_INVALID_SYNTAX')).toBe(true)
  })

  it('aceita & como separador de query', () => {
    const ast = parse('?a=1&b=2')
    expect(ast.errors.length).toBe(0)
  })
})

describe('Analyzer: valores de colchete', () => {
  it('converte e tipa [id.number], [[id.number]] e o default', () => {
    const request = new Analyze('/users/42', new Analyze('/users/[id.number]'))
    expect(request.getParams()).toEqual({ id: 42 })

    const optional = new Analyze('/users/[[id.number]]')
    expect(new Analyze('/users/42', optional).getParams()).toEqual({ id: 42 })
    expect(new Analyze('/users', optional).getParams()).toEqual({} as never)

    expect(new Analyze('/users', new Analyze('/users/[id.number=7]')).getParams()).toEqual({ id: 7 })
  })

  it('infere os mesmos nomes e tipos que o runtime', () => {
    type Params<Path extends string> = ParsePath<Path>['params']
    expectTypeOf<Params<'/u/[id.number]'>>().toEqualTypeOf<{ id: number }>()
    expectTypeOf<Params<'/u/[id.number=7]'>>().toEqualTypeOf<{ id: number }>()
    expectTypeOf<Params<'/u/[[id]]'>>().toEqualTypeOf<{ id: string | undefined }>()
    expectTypeOf<Params<'/u/[[id.number]]'>>().toEqualTypeOf<{ id: number | undefined }>()
    expectTypeOf<Params<'/u/[~id.boolean]'>>().toEqualTypeOf<{ id: boolean | undefined }>()
    expectTypeOf<Params<'/u/[role.enum[a,b]]'>>().toEqualTypeOf<{ role: string[] }>()
    expectTypeOf<Params<'/d/[...slug]'>>().toEqualTypeOf<{ slug: string[] }>()
    expectTypeOf<Params<'/d/[[...slug]]'>>().toEqualTypeOf<{ slug: string[] }>()
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    expectTypeOf<Params<'/u/[id].number'>>().toEqualTypeOf<{}>()
    expect(new Analyze('/d', new Analyze('/d/[[...slug]]')).getParams()).toEqual({ slug: [] })
    expect(new Analyze('/u/a', new Analyze('/u/[role.enum[a,b]]')).getParams()).toEqual({ role: ['a'] })
  })

  it('mantém nomes com caracteres fora do BMP', () => {
    const template = new Analyze('/u/:\u{1F600}/[\u{1F680}.number]')
    expect(template.getParams()).toEqual(['\u{1F600}', '\u{1F680}'])
    expect(new Analyze('/u/1/2', template).getParams()).toEqual({ '\u{1F600}': '1', '\u{1F680}': 2 })
  })
})
