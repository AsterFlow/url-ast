import { expect, describe, it } from 'bun:test'
import * as published from 'url-ast-v5'
import { Analyze } from '../src'

const TEMPLATE = '/usuários/:id.number//posts?page.number=2'
const URL_TEXT = '/usuários/42//posts?page=3'
const EXPLICIT = '/a//:b?x=%zz&y=1'

const bytes = (base64: string) => new Uint8Array(Buffer.from(base64, 'base64'))

/** Buffers of a URL with its template, and of a text with an explicit mode. The old formats hold the nodes of the tree. */
const saved = [
  [
    '5.0.0',
    new published.Analyze(URL_TEXT, new published.Analyze(TEMPLATE)).getBuffer(),
    new published.Analyze(EXPLICIT, { mode: 'url' }).getBuffer(),
  ],
  [
    '6.0.0-beta.0',
    bytes('XQAAAAQAGwAAAAD7AQAJAAAAAAAB+woADAAAAAAAAvsOABMAAAAAAAM/EwAaAAAAAgAE/hQAGAD4AAAABcsZABoAAAAAAC91c3XDoXJpb3MvNDIvL3Bvc3RzP3BhZ2U9MwF7AAAAdgAAAAQAKgAAAAD7AQAJAAAAAAAByAoAFAAAAAEAAvwLABQA+QAAAAP7FgAbAAAAAAAEPxsAKQAAAAIABf4cACcA+QAAAAbLKAApAAAAAAAvdXN1w6FyaW9zLzppZC5udW1iZXIvL3Bvc3RzP3BhZ2UubnVtYmVyPTIA'),
    bytes('XAAAAAMAEAAAAAD7AQACAAAAAAAB+wQABgAAAAAAAj8GABAAAAAEAAP+BwAIAPgAAAAEywkADAAAAAAABf4NAA4A+AAAAAbLDwAQAAAAAAAvYS8vOmI/eD0lenomeT0xAg=='),
  ],
] as const

describe('Controller: Analyze (Buffer Serialization)', () => {
  it('should return a Uint8Array with the correct structure', () => {
    const analyzer = new Analyze('/some/path')
    const buffer = analyzer.getBuffer()
    expect(buffer).toBeInstanceOf(Uint8Array)

    // Format: 4 (astLength) + astBuffer + 1 (hasBase)
    const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
    const astBufferLength = view.getUint32(0, true)
    expect(buffer.length).toBe(4 + astBufferLength + 1)
  })

  it('should serialize and reconstruct a basic static URL', () => {
    const original = new Analyze('https://example.com/path/to/page')
    const buffer = original.getBuffer()
    const reconstructed = Analyze.fromBuffer(buffer)

    expect(reconstructed.input).toBe(original.input)
    expect(reconstructed.getProtocol()).toBe('https')
    expect(reconstructed.getHostname()).toBe('example.com')
    expect(reconstructed.getPathname()).toBe('/path/to/page')
    expect(reconstructed.ast.root).toEqual(original.ast.root)
  })

  it('should serialize and reconstruct a template with path parameters', () => {
    const original = new Analyze('/users/:id.number/posts/:postId')
    const buffer = original.getBuffer()
    const reconstructed = Analyze.fromBuffer(buffer)

    expect(reconstructed.input).toBe(original.input)
    expect(reconstructed.getParams()).toEqual(['id', 'postId'])
    expect(reconstructed.getPathname()).toBe('/users/:id/posts/:postId')
  })

  it('should serialize and reconstruct an instance with a base parser (Recursive)', () => {
    const template = new Analyze('http://localhost:3000/api/:version/users/:id.number?active.boolean')
    const original = new Analyze('http://localhost:3000/api/v1/users/42?active=true', template)
    
    const buffer = original.getBuffer()
    const reconstructed = Analyze.fromBuffer(buffer)

    expect(reconstructed.input).toBe(original.input)
    expect(reconstructed.base).toBeDefined()
    expect(reconstructed.base?.input).toBe(template.input)
    expect(reconstructed.getParams()).toEqual({ version: 'v1', id: 42 })
    expect(reconstructed.getSearchParams()).toEqual({ active: true })
  })

  it('should serialize and reconstruct URLs with fragments', () => {
    const template = new Analyze('/docs#section')
    const original = new Analyze('/docs#introduction', template)
    
    const buffer = original.getBuffer()
    const reconstructed = Analyze.fromBuffer(buffer)

    expect(reconstructed.getFragment()).toEqual({ section: 'introduction' })
  })

  it('should handle complex URLs with nested base parsers', () => {
    const deepBase = new Analyze('https://:sub.example.com')
    const midBase = new Analyze('https://api.example.com/:resource', deepBase)
    const original = new Analyze('https://api.example.com/users', midBase)

    const buffer = original.getBuffer()
    const reconstructed = Analyze.fromBuffer(buffer)

    expect(reconstructed.base?.input).toBe(midBase.input)
    expect(reconstructed.base?.base?.input).toBe(deepBase.input)
    expect(reconstructed.getParams()).toEqual({ resource: 'users' })
  })

  it('should find the errors again after loading', () => {
    const original = new Analyze('/invalid/path/consecutive//slashes')
    expect(original.errors.length).toBeGreaterThan(0)

    const buffer = original.getBuffer()
    const reconstructed = Analyze.fromBuffer(buffer)

    expect(reconstructed.input).toBe(original.input)
    expect(reconstructed.errors).toEqual(original.errors)
  })

  it('should serialize and reconstruct catch-all segments', () => {
    const template = new Analyze('/files/[...path]')
    const original = new Analyze('/files/images/vacation/summer.jpg', template)
    
    const buffer = original.getBuffer()
    const reconstructed = Analyze.fromBuffer(buffer)

    expect(reconstructed.getStaticProps()).toEqual({
      path: ['images', 'vacation', 'summer.jpg']
    })
  })

  it.each(saved)('should load a URL and its template saved by %s', (_, request) => {
    const template = new Analyze(TEMPLATE)
    const loaded = Analyze.fromBuffer(request)

    expect(loaded.input).toBe(URL_TEXT)
    expect(loaded.mode).toBe('url')
    expect(loaded.getParams()).toEqual({ id: 42 })
    expect(loaded.getSearchParams()).toEqual({ page: 3 })
    expect(loaded.errors).toEqual([])
    expect(loaded.base?.input).toBe(TEMPLATE)
    expect(loaded.base?.mode).toBe('template')
    expect(loaded.base?.errors.map(({ code }) => code)).toEqual(['E_CONSECUTIVE_SLASHES'])
    expect(loaded.base?.errors).toEqual(template.errors)
  })

  it.each(saved)('should load an explicit mode saved by %s', (_, _request, explicit) => {
    const loaded = Analyze.fromBuffer(explicit)

    expect(loaded.input).toBe(EXPLICIT)
    expect(loaded.mode).toBe('url')
    expect(loaded.getParams()).toEqual([])
    expect(loaded.getSearchParams()).toEqual(new Map([['y', '1']]))
    expect(loaded.errors.map(({ code }) => code)).toEqual(['E_DECODE_URI'])
  })

  it('should throw RangeError for a truncated buffer', () => {
    const current = new Analyze(URL_TEXT, new Analyze(TEMPLATE)).getBuffer()
    for (const buffer of [current, saved[0][1], saved[1][1]]) {
      for (let length = 0; length < buffer.length; length++) {
        expect(() => Analyze.fromBuffer(buffer.slice(0, length))).toThrow(RangeError)
      }
    }
  })
})
