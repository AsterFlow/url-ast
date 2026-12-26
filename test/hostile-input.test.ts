import { describe, expect, it } from 'bun:test'
import { Analyze, AST, ErrorLog, parse, walk, type ASTNode, type ParseMode } from '../src'
import { engineMemory, guard } from '../src/bridge'

const HEADER_LIMIT = 16 * 1024
/** Raise with `FUZZ_ITERATIONS=1000000 bun test hostile-input` for a long run. */
const ITERATIONS = Number(process.env.FUZZ_ITERATIONS ?? 5000)

const template = new Analyze('/users/:id/[...rest]?page.number=1&~role.enum[a,b]&~q#section')

/** The parser still answers a plain request correctly. */
function expectHealthy() {
  const request = new Analyze('http://h:80/users/42/x/y?page=2&q=z#top', template)
  expect(request.getParams()).toEqual({ id: '42', rest: ['x', 'y'] })
  expect(request.getSearchParams()).toEqual({ page: 2, q: 'z' } as never)
  expect([request.getProtocol(), request.getHostname(), request.getPort(), request.getPathname()]).toEqual(['http', 'h', '80', '/users/42/x/y'])
  expect(request.getFragment()).toEqual({ section: 'top' })
  let nodes = 0
  walk(request.ast.root, () => { nodes++ })
  expect(nodes).toBe(20)
}

/** Runs `read`, which may only refuse a value, and with one of `codes`. */
function readOrRefuse(read: () => unknown, codes: RegExp) {
  try {
    read()
  } catch (error) {
    if (!(error instanceof ErrorLog)) throw error
    expect(error.code).toMatch(codes)
    // eslint-disable-next-line no-control-regex
    expect(error.message).not.toMatch(/[\u0000-\u001f\u007f-\u009f]/)
  }
}

/** Reads every component of `input`, as a template, as a URL and against a template. */
function readAll(input: string) {
  for (const analyzer of [new Analyze(input), new Analyze(input, { mode: 'url' })]) {
    analyzer.getParams()
    analyzer.getSearchParams()
    analyzer.getFragment()
    analyzer.getPathname()
    analyzer.getHostname()
    analyzer.getPort()
    analyzer.getProtocol()
    expect(analyzer.errors.length).toBeLessThanOrEqual(128)
    expectTree(analyzer.ast)
  }

  const request = new Analyze(input, template)
  readOrRefuse(() => request.getParams(), /^E_MISSING_PARAM$/)
  request.getStaticProps()
  request.getFragment()
  expectTree(request.ast)
  expect(request.errors).toEqual([])
  // `page` and `role` are typed: an invalid value is refused, and nothing else is.
  readOrRefuse(() => request.getSearchParams(), /^E_CAST_(NUMBER|ENUM)$/)

  const asBase = new Analyze('/users/42', new Analyze(input))
  for (const read of [() => asBase.getParams(), () => asBase.getSearchParams(), () => asBase.getStaticProps()]) {
    readOrRefuse(read, /^E_(CAST_|MISSING_PARAM)/)
  }
}

/** Offsets are inside the input, siblings do not overlap and the depth is bounded. */
function expectTree({ input, root }: AST<string, ParseMode>) {
  /** Depth of each node, and where its last child ends. */
  const seen = new Map<ASTNode, { depth: number, end: number }>()
  walk(root, (node, parent) => {
    const above = parent && seen.get(parent)
    const depth = above ? above.depth + 1 : 0
    if (depth > 5) throw new Error(`Tree deeper than 5 levels for ${JSON.stringify(input.slice(0, 80))}`)
    if (node.start < (above?.end ?? 0) || node.end < node.start || node.end > (parent?.end ?? input.length)) {
      throw new Error(`Node out of order at ${node.start}-${node.end} for ${JSON.stringify(input.slice(0, 80))}`)
    }
    if (above) above.end = node.end
    seen.set(node, { depth, end: node.start })
  })
}

/** Deterministic generator (mulberry32). */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('Hostile input', () => {
  const runs = ['?', ':', '#', '[', ']', '~', '/', '&', ';', '=', '.', '*', ',', '%', '[[', ']]', '[a', '[a]', '[[a]]', '[a].',
    ':a', ':a.', '/:a', '/[', '/[a]', '?a', '#a', '&a', '&a=b', ';a', '=?', '?/', '.enum[', ':a.enum[', '[a.enum[', '%f0', '%41', 'é', '\u{1F600}', '\uD800', '\0']

  it.each(runs)('reads 16 KB of %j and the next request', (unit) => {
    for (const prefix of ['', '/', '/users/1', '/users/1?', '/users/1?page=1&', '/users/1#', 'http://h/', '/:', '/[']) {
      readAll((prefix + unit.repeat(Math.ceil(HEADER_LIMIT / unit.length))).slice(0, HEADER_LIMIT))
      expectHealthy()
    }
  })

  it('reads a request with thousands of "?" as one query', () => {
    const request = new Analyze('/users/1/a' + '?'.repeat(4000), template)
    expect(request.getParams()).toEqual({ id: '1', rest: ['a'] })
    expect(request.ast.root.query?.parameters).toHaveLength(1)
  })

  it(`reads ${ITERATIONS} random inputs, each one followed by a plain request`, () => {
    const next = random(20261202)
    const pieces = [...'?&;:[]/#,*.=~%\\@ \0', 'a', 'id', 'page', 'role', 'q', '1', 'é', '日本', '\u{1F600}', '\uD83D', '%20', '%C3%A9', '%ff', '%zz',
      '.number', '.enum[a,b]', '.enum[', '...', '[[', ']]', '//', '://', 'http', 'localhost:3000', '/users/', '=a', '?page=1']
    for (let i = 0; i < ITERATIONS; i++) {
      let input = next() < 0.5 ? '/' : ''
      for (let length = next() * 40; length > 0; length--) input += pieces[Math.floor(next() * pieces.length)]
      try {
        readAll(input)
      } catch (error) {
        throw new Error(`Input ${JSON.stringify(input)}`, { cause: error })
      }
      expectHealthy()
    }
  }, 600_000)

  it('has no node tree above 65535 characters, but still extracts values', () => {
    const value = 'a'.repeat(70_000)
    const request = new Analyze(`/users/${value}?q=${value}`, template)
    expect(request.getParams()).toEqual({ id: value, rest: [] })
    expect(request.getSearchParams()).toEqual({ page: 1, q: value } as never)
    expect(request.errors.map((error) => error.code)).toEqual(['E_INPUT_TOO_LONG'])
    expect(parse(`/${value}`).root.path.segments).toEqual([])
    expect(() => new Analyze(`/${value}`, new Analyze('/:id.number')).getParams()).toThrow(/^Invalid numeric value/)
    expectHealthy()
  })

  it.each([['an escape', 'a&', '%41'], ['a malformed escape', 'a&', '%'], ['only malformed escapes', '%&', '']])(
    'reads a query of many pairs with %s in linear time',
    (_, pair, end) => {
      const time = (pairs: number) => {
        const input = '/x?' + pair.repeat(pairs) + end
        let best = Infinity
        for (let round = 0; round < 7; round++) {
          const start = Bun.nanoseconds()
          new Analyze(input, { mode: 'url' }).getSearchParams()
          best = Math.min(best, Bun.nanoseconds() - start)
        }
        return best
      }
      time(1000)
      // Linear is 8 times; quadratic is 64.
      expect(time(32_000) / time(4000)).toBeLessThan(24)
    })

  it('numbers more than 256 nodes without losing any', () => {
    const { segments } = parse('/a'.repeat(1000)).root.path
    expect(segments).toHaveLength(1000)
    expect(segments[999]).toMatchObject({ start: 1999, end: 2000 })
  })
})

describe('Engine restart', () => {
  it('replaces an instance with corrupted memory, and the next call works', () => {
    new Uint8Array(engineMemory().buffer).fill(0xff)

    expect(() => new Analyze('/users/1/x', template).getParams()).toThrow('was restarted')
    expectHealthy()
  })

  it('answers with a template that was compiled before the restart', () => {
    const typed = new Analyze('/users/:id.number?~tag.array')
    const read = () => {
      const request = new Analyze('/users/42?tag=a,b', typed)
      return [request.getParams(), request.getSearchParams()]
    }
    const pending = new Analyze('/users/7', typed)
    expect(read()).toEqual([{ id: 42 }, { tag: ['a', 'b'] }])
    expect(pending.getParams()).toEqual({ id: 7 })
    new Uint8Array(engineMemory().buffer).fill(0xff)
    expect(() => new Analyze('/users/8', typed).getParams()).toThrow('was restarted')
    expect(read()).toEqual([{ id: 42 }, { tag: ['a', 'b'] }])
    expect(pending.getParams()).toEqual({ id: 7 })
  })

  it('keeps the trap as the cause and leaves other errors alone', () => {
    const trap = new WebAssembly.RuntimeError('unreachable')
    const failure = new TypeError('not a trap')
    let caught: unknown
    try {
      guard(() => { throw trap })
    } catch (error) {
      caught = error
    }
    expect((caught as Error).cause).toBe(trap)
    expect(() => guard(() => { throw failure })).toThrow(failure)
    expectHealthy()
  })
})
