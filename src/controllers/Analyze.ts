import type {
  AnalyzeChain,
  AnalyzeConstructor,
  AnalyzeFragmentResult,
  AnalyzeInstance,
  AnalyzeNewOptions,
  AnalyzeParamsResult,
  AnalyzeSearchParamsResult,
} from '../types/analyze'
import {
  analyzeFragmentInstanceWasm,
  analyzeFragmentWasm,
  analyzeHostnameWasm,
  analyzeParamsInstanceWasm,
  analyzeParamsTemplateWasm,
  analyzePathnameWasm,
  analyzePortWasm,
  analyzeProtocolWasm,
  analyzeSearchInstanceWasm,
  analyzeSearchPairsWasm,
  analyzeStaticPropsWasm,
} from '../wasmBridge'
import { toView } from '../utils/binary'
import { assertInput, assertTemplate, isTemplate } from '../utils/input'
import type { ParseMode } from '../types/ast'
import { AST } from './AST'
import type { ErrorLog } from './Error'

/** Bits of the flag byte of `getBuffer()`. */
const HAS_BASE = 1
const URL_MODE = 2
const TEMPLATE_MODE = 4

/**
 * Parses and analyzes a URL template or real URL, extracting parameters, variables,
 * path segments, search params, fragment, and origin components (protocol, hostname, port).
 *
 * This class is a thin abstraction over the Rust/WASM engine: parsing and all
 * analysis run in WASM (`src/wasmBridge.ts` shared-memory bridge); the class only
 * marshals results into the JavaScript shapes (Map / Record / array) and throws an
 * {@link ErrorLog} for a value that does not fit its declaration.
 *
 * It extracts values and does not match routes: give it a template that a router
 * already matched, or check `getStaticProps()`.
 *
 * An input is read as a route template unless it has a base template or
 * `{ mode: 'url' }`; then it is a concrete URL, where `:`, `[`, `~` and `*` are text.
 *
 * @example
 * ```ts
 * import { Analyze } from 'url-ast'
 *
 * const template = new Analyze('http://example.com/users/:id.number?active.boolean')
 * console.log(template.getPathname())     // '/users/:id'
 * console.log(template.getParams())       // ['id']
 *
 * const parsed = new Analyze('http://example.com/users/42?active=true', template)
 * console.log(parsed.getParams())         // { id: 42 }
 * console.log(parsed.getSearchParams())   // { active: true }
 * ```
 */
const AnalyzeImpl = class Analyze {
  readonly input: string
  base?: AnalyzeChain
  #ast: AST<string> | undefined
  #mode: ParseMode | undefined
  #hasSearchErrors = false

  constructor(input: string, options?: AnalyzeChain | AnalyzeNewOptions<string>) {
    assertInput(input)
    this.input = input
    if (isTemplate(options)) {
      this.base = options as AnalyzeChain
    } else if (options) {
      if (typeof options !== 'object') assertTemplate(options)
      const { base, ast, mode } = options as AnalyzeNewOptions<string>
      if (base !== undefined) assertTemplate(base)
      this.base = base
      this.#ast = ast
      this.#mode = mode
    }
  }

  get mode(): ParseMode {
    return this.#mode ?? (this.base ? 'url' : 'template')
  }

  get ast(): AST<string> {
    this.#ast ??= new AST(this.input, { mode: this.mode })
    return this.#ast
  }

  get errors(): ErrorLog[] {
    return this.ast.errors
  }

  getParams(): AnalyzeParamsResult {
    if (this.base) {
      const result = analyzeParamsInstanceWasm(this.base.input, this.input)
      if (!result.ok) throw result.error
      const params: Record<string, string | number | boolean | string[]> = {}
      for (const [key, value] of result.entries) params[key] = value
      return params
    }

    return analyzeParamsTemplateWasm(this.input, this.mode)
  }

  getSearchParams(): AnalyzeSearchParamsResult {
    if (this.base) {
      const result = analyzeSearchInstanceWasm(this.base.input, this.input)
      if (!result.ok) throw result.error
      const params: Record<string, string | number | boolean | string[]> = {}
      for (const [key, value] of result.entries) params[key] = value
      return params
    }

    const { pairs, errors } = analyzeSearchPairsWasm(this.input, this.mode)
    if (errors.length > 0 && !this.#hasSearchErrors) {
      this.#hasSearchErrors = true
      this.errors.push(...errors)
    }
    const map = new Map<string, string | string[]>()
    for (const [key, value] of pairs) {
      const previous = map.get(key)
      if (previous === undefined) map.set(key, value)
      else if (typeof previous === 'string') map.set(key, [previous, value])
      else previous.push(value)
    }
    return map
  }

  getFragment(): AnalyzeFragmentResult {
    if (this.base) {
      const entries = analyzeFragmentInstanceWasm(this.base.input, this.input)
      const output: Record<string, string> = {}
      for (const [key, value] of entries) output[key] = value
      return output
    }

    return analyzeFragmentWasm(this.input)
  }

  getStaticProps(): Record<string, string | string[]> {
    if (!this.base) return {}

    const entries = analyzeStaticPropsWasm(this.base.input, this.input)
    const props: Record<string, string | string[]> = {}
    for (const [key, value] of entries) props[key] = value
    return props
  }

  getPathname(): string {
    return analyzePathnameWasm(this.input, this.mode)
  }

  getPort(): string | undefined {
    return analyzePortWasm(this.input, this.mode)
  }

  getHostname(): string | undefined {
    return analyzeHostnameWasm(this.input, this.mode)
  }

  getProtocol(): string | undefined {
    return analyzeProtocolWasm(this.input, this.mode)
  }

  setParser<S extends AnalyzeChain>(base: S): AnalyzeInstance<string, S> {
    assertTemplate(base)
    const mode = this.mode
    this.base = base
    if (this.mode !== mode) this.#ast = undefined
    return this as unknown as AnalyzeInstance<string, S>
  }

  hasErrors(errors: ErrorLog[] = this.errors): boolean {
    return errors.length > 0
  }

  formatErrors(errors: ErrorLog[] = this.errors): string {
    if (!this.hasErrors(errors)) return 'No errors found.'
    return errors.map(e => e.toString(this.input)).join('\n\n')
  }

  /**
   * Serializes the Analyze instance (its AST, mode and optional base).
   *
   * Layout: `u32 astLength`, AST data, `u8 flags` (1: has a base, 2: explicit URL mode,
   * 4: explicit template mode), then optional `u32 baseLength` + base data.
   */
  getBuffer(): Uint8Array {
    const astBuffer = this.ast.getBuffer()
    const baseBuffer = this.base?.getBuffer()

    const baseLength = baseBuffer?.length ?? 0
    const totalSize = 4 + astBuffer.length + 1 + (baseLength ? 4 + baseLength : 0)
    const buffer = new Uint8Array(totalSize)
    const view = toView(buffer)

    let cursor = 0
    view.setUint32(cursor, astBuffer.length, true)
    cursor += 4

    buffer.set(astBuffer, cursor)
    cursor += astBuffer.length

    const modeFlag = this.#mode === undefined ? 0 : this.#mode === 'url' ? URL_MODE : TEMPLATE_MODE
    view.setUint8(cursor, (baseBuffer ? HAS_BASE : 0) | modeFlag)
    cursor += 1

    if (baseBuffer) {
      view.setUint32(cursor, baseLength, true)
      cursor += 4
      buffer.set(baseBuffer, cursor)
    }

    return buffer
  }

  static create<const P extends string>(input: P): AnalyzeInstance<P, undefined>
  static create<const P extends string, const B extends AnalyzeChain>(input: P, base: B): AnalyzeInstance<P, B>
  static create(input: string, base?: AnalyzeChain): AnalyzeInstance<string, AnalyzeChain | undefined> {
    return new AnalyzeImpl(input, base)
  }

  static fromBuffer(buffer: Uint8Array): AnalyzeChain {
    const view = toView(buffer)
    let cursor = 0

    const astLength = view.getUint32(cursor, true)
    cursor += 4

    const ast = AST.fromBuffer(buffer.subarray(cursor, cursor + astLength))
    cursor += astLength

    const flags = view.getUint8(cursor)
    const mode = flags & URL_MODE ? 'url' : flags & TEMPLATE_MODE ? 'template' : undefined
    cursor += 1

    let base: AnalyzeChain | undefined
    if (flags & HAS_BASE) {
      const baseLength = view.getUint32(cursor, true)
      cursor += 4
      base = Analyze.fromBuffer(buffer.subarray(cursor, cursor + baseLength))
    }

    return new AnalyzeImpl(ast.input, { base, ast, mode }) as AnalyzeChain
  }
}

/** Constructor with generic call signatures; the runtime implementation class is `AnalyzeImpl`. */
export const Analyze: AnalyzeConstructor = AnalyzeImpl as unknown as AnalyzeConstructor

export type Analyze<
  Path extends string = string,
  Parser extends AnalyzeChain | undefined = undefined
> = AnalyzeInstance<Path, Parser>
