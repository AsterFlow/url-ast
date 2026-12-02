import { expect, describe, it } from 'bun:test'
import { Analyze, ErrorLog, parse } from '../src'

describe('Controller: Analyze (Errors)', () => {
  it('should have no errors for a valid URL', () => {
    const analyzer = new Analyze('/users/[id]?active=true')
    expect(analyzer.hasErrors()).toBe(false)
  })

  it('should have no errors when calling hasErrors without arguments', () => {
    const analyzer = new Analyze('/')
    expect(analyzer.hasErrors()).toBe(false)
  })

  it('should detect and report duplicate `:param` errors', () => {
    const analyzer = new Analyze('/users/:id/posts/:id')
    expect(analyzer.hasErrors()).toBe(true)
    expect(analyzer.errors.length).toBe(1)
    expect(analyzer.errors[0]?.code).toBe('E_DUPLICATE_PARAM')
  })

  it('should detect and report invalid catch-all syntax `[..slug]`', () => {
    const analyzer = new Analyze('/files/[..slug]')
    expect(analyzer.hasErrors()).toBe(true)
    expect(analyzer.errors[0]?.code).toBe('E_INVALID_CATCH_ALL')
  })

  it('should detect and report casting errors', () => {
    const template = new Analyze('?age.number')
    const instance = new Analyze('?age=twenty', template)
    expect(() => instance.getSearchParams()).toThrow(expect.objectContaining({ code: 'E_CAST_NUMBER', param: 'age' }))
  })

  it('should return a formatted error string from formatErrors()', () => {
    const analyzer = new Analyze('/:id:extra') // Erro de sintaxe no parser
    expect(analyzer.formatErrors()).toContain('Error [E_INVALID_SYNTAX]')
  })

  it('should detect unexpected tokens in the path', () => {
    const analyzer = new Analyze('/users/:id:other')
    expect(analyzer.hasErrors()).toBe(true)
    expect(analyzer.errors[0]?.code).toBe('E_INVALID_SYNTAX')
  })

  it('should detect unexpected token after catch-all', () => {
    // Current parser checks for Slash after catch-all
    const analyzer = new Analyze('/[...slug]/extra')
    expect(analyzer.hasErrors()).toBe(true)
    expect(analyzer.errors.some(e => e.code === 'E_INVALID_SYNTAX')).toBe(true)
  })

  it('should detect invalid syntax inside dynamic segment', () => {
    // Parser triggers E_INVALID_SYNTAX when it finds a delimiter inside []
    const analyzer = new Analyze('/[id/extra]')
    expect(analyzer.hasErrors()).toBe(true)
    expect(analyzer.errors.some(e => e.code === 'E_INVALID_SYNTAX')).toBe(true)
  })

  it('should detect invalid syntax after path segment', () => {
    const analyzer = new Analyze('/user&')
    expect(analyzer.hasErrors()).toBe(true)
    expect(analyzer.errors.some(e => e.code === 'E_INVALID_SYNTAX')).toBe(true)
  })

  it('should detect invalid syntax after search parameter', () => {
    const analyzer = new Analyze('?q/')
    expect(analyzer.hasErrors()).toBe(true)
    expect(analyzer.errors.some(e => e.code === 'E_INVALID_SYNTAX')).toBe(true)
  })

  it('should detect and report error when search parameter is followed by a variable (colon)', () => {
    const analyzer = new Analyze('?q:number=123')
    expect(analyzer.hasErrors()).toBe(true)
    expect(analyzer.errors.some(e => e.code === 'E_INVALID_SYNTAX' && e.message.includes("Use '.' to define a type"))).toBe(true)
  })

  it('should detect unexpected consecutive slashes in the path', () => {
    const analyzer = new Analyze('//users')
    expect(analyzer.hasErrors()).toBe(true)
    expect(analyzer.errors.some(e => e.code === 'E_CONSECUTIVE_SLASHES')).toBe(true)
  })

  it('should detect and report E_DECODE_URI errors', () => {
    const analyzer = new Analyze('/:q%ZZ')
    expect(analyzer.hasErrors()).toBe(true)
    expect(analyzer.errors.some(e => e.code === 'E_DECODE_URI')).toBe(true)
  })

  it('should detect E_DECODE_URI for incomplete 2-byte Latin sequence', () => {
    const analyzer = new Analyze('/:name%C3')
    expect(analyzer.hasErrors()).toBe(true)
    expect(analyzer.errors.some(e => e.code === 'E_DECODE_URI')).toBe(true)
  })

  it('should detect E_DECODE_URI for incomplete 3-byte CJK sequence', () => {
    const analyzer = new Analyze('/:text%E4%BD')
    expect(analyzer.hasErrors()).toBe(true)
    expect(analyzer.errors.some(e => e.code === 'E_DECODE_URI')).toBe(true)
  })

  it('should detect E_DECODE_URI for incomplete 4-byte emoji sequence', () => {
    const analyzer = new Analyze('/:emoji%F0%9F%8E')
    expect(analyzer.hasErrors()).toBe(true)
    expect(analyzer.errors.some(e => e.code === 'E_DECODE_URI')).toBe(true)
  })

  it('should detect E_DECODE_URI for invalid continuation byte in Latin', () => {
    const analyzer = new Analyze('/:word%C3%FF')
    expect(analyzer.hasErrors()).toBe(true)
    expect(analyzer.errors.some(e => e.code === 'E_DECODE_URI')).toBe(true)
  })

  describe('Enum type annotation (bracket syntax) errors', () => {
    it('should report E_INVALID_SYNTAX when enum `[` is not closed in query', () => {
      const analyzer = new Analyze('?role.enum[Admin,User')
      expect(analyzer.hasErrors()).toBe(true)
      expect(
        analyzer.errors.some(
          e =>
            e.code === 'E_INVALID_SYNTAX'
            && e.message.includes("Unclosed '[' in enum type annotation")
        )
      ).toBe(true)
    })

    it('should report E_INVALID_SYNTAX when enum `[` is not closed in path', () => {
      const analyzer = new Analyze('/items/:status.enum[active,pending')
      expect(analyzer.hasErrors()).toBe(true)
      expect(
        analyzer.errors.some(
          e =>
            e.code === 'E_INVALID_SYNTAX'
            && e.message.includes("Unclosed '[' in enum type annotation")
        )
      ).toBe(true)
    })

    it('should report E_INVALID_SYNTAX for `enum[` with no closing bracket', () => {
      const analyzer = new Analyze('?flag.enum[')
      expect(analyzer.hasErrors()).toBe(true)
      expect(
        analyzer.errors.some(
          e =>
            e.code === 'E_INVALID_SYNTAX'
            && e.message.includes("Unclosed '[' in enum type annotation")
        )
      ).toBe(true)
    })

    it('should throw E_CAST_ENUM when query value is not listed in the template enum', () => {
      const template = new Analyze('/users/?role.enum[Admin,User]')
      const instance = new Analyze('/users/?role=Guest', template)
      expect(() => instance.getSearchParams()).toThrow(expect.objectContaining({ code: 'E_CAST_ENUM' }))
    })

    it('should throw E_CAST_ENUM when path value is not listed in the template enum', () => {
      const template = new Analyze('/items/:status.enum[active,pending]')
      const instance = new Analyze('/items/archived', template)
      expect(() => instance.getParams()).toThrow(expect.objectContaining({ code: 'E_CAST_ENUM' }))
    })

    it('should throw E_CAST_ENUM when one comma-separated value is not allowed', () => {
      const template = new Analyze('?tags.enum[a,b,c]')
      const instance = new Analyze('?tags=a,z', template)
      expect(() => instance.getSearchParams()).toThrow(expect.objectContaining({ code: 'E_CAST_ENUM' }))
    })

    it('should throw E_CAST_ENUM when template declares enum[] but instance sends a value', () => {
      const template = new Analyze('?x.enum[]')
      const instance = new Analyze('?x=any', template)
      expect(() => instance.getSearchParams()).toThrow(expect.objectContaining({ code: 'E_CAST_ENUM' }))
    })
  })

  it.each([
    ['/:', 'E_INVALID_SYNTAX', 'Expected a parameter name after \':\'.'],
    ['/:.number', 'E_INVALID_SYNTAX', 'Expected a parameter name after \':\'.'],
    ['/users/:id?', 'E_INVALID_SYNTAX', 'An optional parameter is written \':~id\'.'],
    ['/users/[id]?', 'E_INVALID_SYNTAX', 'An optional parameter is written \'[~id]\'.'],
    ['/docs/[...path]?', 'E_INVALID_SYNTAX', 'An optional parameter is written \'[[...path]]\'.'],
    ['/:id(\\d+)', 'E_INVALID_SYNTAX', 'Declare a type instead, such as \':id.number\''],
    ['/[a]/:b/[a]', 'E_DUPLICATE_PARAM', 'Duplicate parameter name found: "a".'],
  ])('reports %s when the route is registered', (input, code, message) => {
    const { errors } = new Analyze(input)
    expect(errors.map((error) => error.code)).toEqual([code])
    expect(errors[0]!.message).toContain(message)
  })

  it('accepts an empty query after a static segment', () => {
    expect(new Analyze('/users?').hasErrors()).toBe(false)
  })

  describe('A refused value', () => {
    function refusal(input: string, template: string): ErrorLog {
      const url = new Analyze(input, new Analyze(template))
      try {
        url.getParams()
        url.getSearchParams()
      } catch (error) {
        return error as ErrorLog
      }
      throw new Error('nothing was refused')
    }

    it('has a code, a place, the parameter, and a message without the URL', () => {
      const error = refusal('/x/abc?token=s3cret', '/x/:id.number?token')
      expect(error).toBeInstanceOf(ErrorLog)
      expect(error).toBeInstanceOf(Error)
      expect(error.name).toBe('ErrorLog')
      expect(JSON.parse(JSON.stringify(error))).toEqual({
        code: 'E_CAST_NUMBER', message: 'Invalid numeric value: "abc".', start: 3, end: 6, param: 'id'
      })
      expect(String(error)).toBe('ErrorLog [E_CAST_NUMBER]: Invalid numeric value: "abc".')
    })

    it('never puts a control character in the message', () => {
      const error = refusal('/x/%1B%5B31m%0Aforged%C2%9B%E2%80%A8', '/x/:id.number')
      expect(error.message).toBe('Invalid numeric value: "\\u001b[31m\\u000aforged\\u009b\\u2028".')
    })

    it.each([
      ['/users', '/users/:id.number', 'id'],
      ['/users//edit', '/users/:id/edit', 'id'],
      ['/a//b/1', '/a/:x/b/:y', 'x'],
      ['/a?b=1', '/a?b&tags.array', 'tags'],
    ])('reports that %s has no value for a parameter of %s', (input, template, param) => {
      const error = refusal(input, template)
      expect([error.code, error.param]).toEqual(['E_MISSING_PARAM', param])
      expect(error.message).toBe(`Missing value for the parameter "${param}". Declare it as '~${param}' to make it optional.`)
    })
  })

  it('refuses arguments that are not a text or a template', () => {
    const make = Analyze as unknown as new (input: unknown, template?: unknown) => Analyze
    expect(() => new make(new URL('http://a/b'))).toThrow(new TypeError('url-ast: the input must be a string, not an instance of URL; use url.href'))
    expect(() => new make(42)).toThrow(new TypeError('url-ast: the input must be a string, not a number'))
    expect(() => new make(undefined)).toThrow(new TypeError('url-ast: the input must be a string, not undefined'))
    expect(() => new make('/a', '/:id')).toThrow(new TypeError('url-ast: the template must be an Analyze, not a string; use new Analyze(template)'))
    expect(() => new make('/a', { base: '/:id' })).toThrow('the template must be an Analyze')
    expect(() => new make('/a').setParser('/:id' as never)).toThrow('the template must be an Analyze')
    expect(() => parse(1 as never)).toThrow('the input must be a string')
  })
})
