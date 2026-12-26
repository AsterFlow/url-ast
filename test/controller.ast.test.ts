import { expect, describe, it } from 'bun:test'
import { AST } from '../src'

describe('Controller: AST', () => {
  it('should build root once and return it from toJSON()', () => {
    const ast = new AST('/users/[id]')
    expect(ast.root.type).toBe('UrlTemplate')
    expect(ast.toJSON()).toBe(ast.root)
    expect(JSON.parse(JSON.stringify(ast))).toEqual(ast.root)
  })

  it('should fill every layer of the URL in root', () => {
    const input = 'https://example.com:8080/users/1?x=1&y=2#section'
    const { root } = new AST(input, { mode: 'url' })

    expect(root.raw).toBe(input)
    expect(root.scheme?.value).toBe('https')
    expect(root.authority?.host.value).toBe('example.com')
    expect(root.authority?.port?.value).toBe('8080')
    expect(root.path.segments.map(({ start, end }) => input.slice(start, end))).toEqual(['users', '1'])
    expect(root.query?.parameters.map(({ name, value }) => [name, value?.value])).toEqual([['x', '1'], ['y', '2']])
    expect(root.fragment?.value).toBe('section')
  })

  it('should have the input and its errors', () => {
    const ast = new AST('/users/[id')
    expect(ast.input).toBe('/users/[id')
    expect(ast.errors.map(({ code, start, end }) => [code, start, end])).toEqual([['E_INVALID_SYNTAX', 7, 10]])
    expect(new AST('/users/[id', { mode: 'url' }).errors).toEqual([])
  })

  it('should return a table with the names of the tree when using toString()', () => {
    const output = new AST('/users/[id]').toString()
    expect(output).toContain('Id')
    expect(output).toContain('Symbol')
    expect(output).toContain('Path:')
    expect(output).toContain('PathSegment')
    expect(output).toContain('Parameter')
  })

  it('should mark static routes as non-dynamic', () => {
    expect(new AST('/users/list').isDynamic).toBe(false)
    expect(new AST('/').isDynamic).toBe(false)
  })

  it('should mark :var, [id], [...slug], [[...slug]] and * as dynamic', () => {
    expect(new AST('/users/:id').isDynamic).toBe(true)
    expect(new AST('/users/[id]').isDynamic).toBe(true)
    expect(new AST('/users/[...slug]').isDynamic).toBe(true)
    expect(new AST('/users/[[...slug]]').isDynamic).toBe(true)
    expect(new AST('/users/*').isDynamic).toBe(true)
  })

  it('should not mark query-only templates as dynamic', () => {
    expect(new AST('/search?foo').isDynamic).toBe(false)
  })
})
