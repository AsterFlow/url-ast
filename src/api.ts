import {
  collect,
  decode, emptyRecord,
  Field,
  guard,
  read,
  readTemplate,
  request,
  Section,
  Template as Compiled,
  Want,
  type Answer,
} from './bridge'
import { buildRoot, type UrlNode, type UrlTemplateNode } from './tree'
import type {
  AnalyzeChain,
  AnalyzeConstructor,
  AnalyzeFragmentResult,
  AnalyzeInstance,
  AnalyzeNewOptions,
  AnalyzeParamsResult,
  AnalyzeSearchParamsResult,
  ParsedUrl,
  TemplateConstructor,
  TemplateInstance,
} from './types/analyze'
import type { ParseMode } from './types/ast'
import type { ErrorFields, Holder, TemplateFacts } from './types/engine'

/**
 * A mistake in a template, listed in `errors`, or a value refused by `getParams()` and
 * `getSearchParams()`, which throw it.
 *
 * `message` is one line of plain text without the URL, so it can be logged or sent in a response.
 *
 * @example
 * ```ts
 * import { Template, ErrorLog } from 'url-ast'
 *
 * try {
 *   new Template('/users/:id.number').parse('/users/abc').getParams()
 * } catch (error) {
 *   if (!(error instanceof ErrorLog)) throw error
 *   console.log(error.code, error.param) // E_CAST_NUMBER id
 * }
 * ```
 */
export class ErrorLog extends Error {
  /** Own and enumerable, unlike in `Error`, so that `JSON.stringify` keeps it. */
  override readonly message: string

  /**
   * @param code - Stable code, such as `E_CAST_NUMBER`.
   * @param message - What is wrong.
   * @param start - Index of the first character of the input it refers to.
   * @param end - Index after the last one.
   * @param param - Name of the parameter, when a value was refused.
   */
  constructor(
    public readonly code: string,
    message: string,
    public readonly start: number,
    public readonly end: number,
    public readonly param?: string
  ) {
    super(message)
    this.message = message
  }

  /**
   * The error as text.
   *
   * @param input - The input it refers to. With it, the text is colored and points at the place, for a terminal.
   */
  override toString(input?: string): string {
    return guard((engine) => engine.print([toFields(this)], input))
  }
}

Object.defineProperty(ErrorLog.prototype, 'name', { value: 'ErrorLog', configurable: true, writable: true })

function toFields({ code, message, start, end }: ErrorLog): ErrorFields {
  return [code, message, start, end]
}

const toLog = (fields: ErrorFields) => new ErrorLog(...fields)

/** The syntax tree of a template or a URL. Nothing is parsed until a member needs it. */
export class AST<const Path extends string = string, const Mode extends ParseMode = 'template'> {
  readonly input: Path
  private readonly mode: ParseMode
  private facts: TemplateFacts | undefined
  private built: UrlNode | UrlTemplateNode | undefined
  private log: ErrorLog[] | undefined
  /** Errors reported before `errors` was read. */
  private readonly pending: ErrorLog[] = []

  /**
   * @param input - Template or URL to parse.
   * @param options - `mode`: how `input` is read (default `'template'`).
   */
  constructor(input: Path, options?: { mode?: Mode }) {
    assertInput(input)
    this.input = input
    this.mode = options?.mode ?? 'template'
  }

  /** Mistakes found in the input. Reading them does not build `root`. */
  get errors(): ErrorLog[] {
    return this.log ??= [...this.found().map(toLog), ...this.pending]
  }

  /** `true` when the path of the template has a parameter or `*`. Always `false` for a URL. */
  get isDynamic(): boolean {
    return this.mode !== 'url' && this.template.isDynamic
  }

  /** The syntax tree as plain objects, built on first access. */
  get root(): Mode extends 'url' ? UrlNode : UrlTemplateNode {
    this.built ??= guard((engine) => engine.tree(this.input, this.mode, (answer) =>
      buildRoot(answer.records(), this.input, this.mode === 'url' ? 'Url' : 'UrlTemplate', (text) => engine.unescaped(text))))
    return this.built as Mode extends 'url' ? UrlNode : UrlTemplateNode
  }

  /** `root` itself, so that `JSON.stringify` writes the tree. */
  toJSON(): Mode extends 'url' ? UrlNode : UrlTemplateNode {
    return this.root
  }

  /** The nodes as a colored table, for a terminal. */
  toString(): string {
    return guard((engine) => engine.table(engine.tree(this.input, this.mode, (answer) => {
      const { words, from, to } = answer.records()
      return words.slice(from, to)
    }), this.input))
  }

  private found(): ErrorFields[] {
    return this.mode === 'url'
      ? guard((engine) => engine.tree(this.input, 'url', (answer) => answer.errors(Section.Errors)))
      : this.template.errors
  }

  /** What the compilation answers, which has no nodes. */
  private get template(): TemplateFacts {
    return this.facts ??= readTemplate(this.input)
  }

  /** Adds errors of a later read without parsing the input. */
  private report(errors: ErrorFields[]): void {
    (this.log ?? this.pending).push(...errors.map(toLog))
  }
}

/**
 * Characters of the longest input. The runtime does not count the memory of the engine as its own, so without a limit
 * a few enormous texts in a row end the process before they are freed.
 */
const LONGEST_INPUT = 4_194_304

function view(buffer: Uint8Array): Uint8Array {
  return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
}

/**
 * Checks an argument that plain JavaScript may get wrong: a `URL`, a number or `undefined`.
 *
 * @throws {TypeError} When `input` is not a string.
 * @throws {RangeError} When `input` is longer than {@link LONGEST_INPUT}.
 */
function assertInput(input: unknown): asserts input is string {
  if (typeof input === 'string') {
    if (input.length <= LONGEST_INPUT) return
    throw new RangeError(`url-ast: the input has ${input.length} characters, and the limit is ${LONGEST_INPUT}`)
  }
  const hint = input instanceof URL ? '; use url.href' : ''
  throw new TypeError(`url-ast: the input must be a string, not ${describe(input)}${hint}`)
}

/**
 * Whether `value` is a template. It may come from another copy of the package (ESM next to CommonJS),
 * where `instanceof` is false.
 */
function isTemplate(value: unknown): value is { input: string } {
  return typeof value === 'object' && value !== null && typeof (value as { input?: unknown }).input === 'string'
}

/** @throws {TypeError} When `value` is not an `Analyze`. */
function assertTemplate(value: unknown): void {
  if (isTemplate(value)) return
  const hint = typeof value === 'string' ? '; use new Analyze(template)' : ''
  throw new TypeError(`url-ast: the template must be an Analyze, not ${describe(value)}${hint}`)
}

function describe(value: unknown): string {
  if (value === null || value === undefined) return String(value)
  return typeof value === 'object' ? `an instance of ${value.constructor?.name ?? 'Object'}` : `a ${typeof value}`
}

/** Key of the state of an `Analyze`, so that neither `JSON.stringify` nor `Object.keys` shows it. */
const STATE = Symbol('state')

class State implements Holder {
  serial = 0
  ast: AST<string, ParseMode> | undefined
  mode: ParseMode | undefined
  template: Compiled | undefined
  /** Whether the errors of the query are in `errors`. */
  isReported = false
}

/**
 * Parses and analyzes a URL template or real URL, extracting parameters, variables,
 * path segments, search params, fragment, and origin components (protocol, hostname, port).
 *
 * Every rule runs in the engine. A template is compiled once, on first use, and kept for its requests;
 * a value that does not fit its declaration is thrown as an {@link ErrorLog}.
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
  readonly [STATE]: State

  constructor(input: string, options?: AnalyzeChain | AnalyzeNewOptions) {
    assertInput(input)
    this.input = input
    const state = this[STATE] = new State()
    if (isTemplate(options)) {
      this.base = options as AnalyzeChain
    } else if (options) {
      if (typeof options !== 'object') assertTemplate(options)
      const { base, mode } = options as AnalyzeNewOptions
      if (base !== undefined) assertTemplate(base)
      this.base = base
      state.mode = mode
    }
  }

  get mode(): ParseMode {
    return this[STATE].mode ?? (this.base ? 'url' : 'template')
  }

  get ast(): AST<string, ParseMode> {
    const state = this[STATE]
    if (state.ast) return state.ast
    const { mode } = this
    const ast = new AST<string, ParseMode>(this.input, { mode })
    if (mode === 'template') ast['facts'] = compile(this).facts
    return state.ast = ast
  }

  get errors(): ErrorLog[] {
    return this.ast.errors
  }

  getParams(): AnalyzeParamsResult {
    if (this.base) return this.values(this.base, Want.Params, Section.Params) as AnalyzeParamsResult
    return this.mode === 'url' ? [] : [...compile(this).facts.params]
  }

  getSearchParams(): AnalyzeSearchParamsResult {
    if (this.base) return this.values(this.base, Want.Search, Section.Search)
    const { pairs, searchErrors } = this.mode === 'url' ? this.query() : compile(this).facts
    const state = this[STATE]
    if (searchErrors.length > 0 && !state.isReported) {
      state.isReported = true
      this.ast['report'](searchErrors)
    }
    return collect(pairs)
  }

  getFragment(): AnalyzeFragmentResult {
    if (!this.base) return this.field(Field.Fragment, Want.Fragment)
    const template = compile(this.base)
    const answer = request(template, this.input, Want.Fragment, this[STATE])
    const name = template.facts.fields[Field.Fragment]!
    const output = (name === '__proto__' ? emptyRecord() : {}) as Record<string, string>
    if (answer.hasFragment()) output[name] = answer.field(Field.Fragment)!
    return output
  }

  getStaticProps(): Record<string, string | string[]> {
    return this.base ? this.values(this.base, Want.Static, Section.Static) as Record<string, string | string[]> : {}
  }

  getPathname(): string {
    return this.field(Field.Pathname)!
  }

  getPort(): string | undefined {
    return this.field(Field.Port)
  }

  getHostname(): string | undefined {
    return this.field(Field.Hostname)
  }

  getProtocol(): string | undefined {
    return this.field(Field.Protocol)
  }

  setParser<S extends AnalyzeChain>(base: S): AnalyzeInstance<string, S, ParseMode> {
    assertTemplate(base)
    const mode = this.mode
    this.base = base
    if (this.mode !== mode) this[STATE].ast = undefined
    return this as unknown as AnalyzeInstance<string, S, ParseMode>
  }

  hasErrors(errors: ErrorLog[] = this.errors): boolean {
    return errors.length > 0
  }

  formatErrors(errors: ErrorLog[] = this.errors): string {
    return guard((engine) => engine.print(errors.map(toFields), this.input))
  }

  /**
   * Serializes the text, the mode and the optional base. The tree is not saved: the text says everything.
   *
   * Layout: `u32` size of the tree, the tree (`u16` node count, always 0, `u32` text length and the text),
   * `u8 flags` (1: has a base, 2: explicit URL mode, 4: explicit template mode), then optional `u32 baseLength` + base data.
   */
  getBuffer(): Uint8Array {
    const base = this.base?.getBuffer()
    return guard((engine) => engine.save(this.input, this[STATE].mode, base))
  }

  /** One getter of a request; the others of the same request read the same answer. */
  private values(base: AnalyzeChain, want: number, section: number) {
    const template = compile(base)
    const answer = request(template, this.input, want, this[STATE])
    const refusal = answer.refusal(section)
    if (refusal) throw new ErrorLog(...refusal)
    return answer.values(section, template.facts)
  }

  private field(field: number, want = 0): string | undefined {
    if (this.mode !== 'url') return compile(this).facts.fields[field]
    return this.answer(want).field(field)
  }

  private query() {
    const answer = this.answer(Want.Search)
    return { pairs: answer.pairs(), searchErrors: answer.errors(Section.SearchErrors) }
  }

  private answer(want: number): Answer {
    return this.base ? request(compile(this.base), this.input, want, this[STATE]) : read(this.input, want, this[STATE])
  }

  static create<const P extends string>(input: P): AnalyzeInstance<P, undefined>
  static create<const P extends string, const B extends AnalyzeChain>(input: P, base: B): AnalyzeInstance<P, B>
  static create(input: string, base?: AnalyzeChain): AnalyzeInstance<string, AnalyzeChain | undefined> {
    return new AnalyzeImpl(input, base)
  }

  static fromBuffer(buffer: Uint8Array): AnalyzeChain {
    const bytes = view(buffer)
    const loaded = guard((engine) => engine.load(bytes))
    if (loaded === undefined) throw new RangeError('url-ast: the buffer ends before its tree does')
    const base = loaded.base && Analyze.fromBuffer(bytes.subarray(...loaded.base))
    return new AnalyzeImpl(decode(bytes.subarray(...loaded.input)), { base, mode: loaded.mode }) as AnalyzeChain
  }
}

/** Templates of another copy of the package (ESM next to CommonJS). */
const foreign = new WeakMap<object, Compiled>()

/** The input of an `Analyze` as a template, compiled on first use. */
function compile(owner: { input: string }): Compiled {
  const state = (owner as { [STATE]?: State })[STATE]
  if (state !== undefined) return state.template ??= new Compiled(owner.input)
  const known = foreign.get(owner)
  if (known?.input === owner.input) return known
  const template = new Compiled(owner.input)
  foreign.set(owner, template)
  return template
}

/**
 * Reads a template, or a URL with a template.
 *
 * @deprecated Use {@link Template} and its `parse()`, or {@link parseUrl} for a URL without a
 * template. Version 7 removes `Analyze`.
 */
export const Analyze: AnalyzeConstructor = AnalyzeImpl as unknown as AnalyzeConstructor

/** @deprecated Use {@link Template}, or `ParsedUrl` for what `parse()` returns. */
export type Analyze<
  Path extends string = string,
  Parser extends AnalyzeChain | undefined = undefined
> = AnalyzeInstance<Path, Parser>

const TemplateImpl = class Template extends AnalyzeImpl {
  constructor(input: string) {
    super(input)
  }

  parse(url: string): ParsedUrl {
    return new AnalyzeImpl(url, this as unknown as AnalyzeChain) as unknown as ParsedUrl
  }

  static override fromBuffer(buffer: Uint8Array): AnalyzeChain {
    const { input, mode } = AnalyzeImpl.fromBuffer(buffer)
    if (mode === 'url') throw new TypeError('url-ast: the buffer holds a URL, not a template')
    return new TemplateImpl(input) as unknown as AnalyzeChain
  }
}

/**
 * A route template. Create it once and call `parse()` for each URL.
 *
 * It extracts values and does not match routes: give it a URL that a router already matched,
 * or check `getStaticProps()`.
 *
 * @example
 * ```ts
 * import { Template } from 'url-ast'
 *
 * const user = new Template('/users/:id.number?tab')
 * const url = user.parse('/users/42?tab=posts')
 *
 * console.log(url.getParams()) // { id: 42 }
 * console.log(url.getSearchParams()) // { tab: "posts" }
 * ```
 */
export const Template: TemplateConstructor = TemplateImpl as unknown as TemplateConstructor

export type Template<Path extends string = string> = TemplateInstance<Path>

/**
 * Reads a URL that has no template: its host, its path and the text of its query.
 *
 * @example
 * ```ts
 * import { parseUrl } from 'url-ast'
 *
 * const url = parseUrl('https://example.com/users?tab=posts')
 *
 * console.log(url.getHostname()) // example.com
 * console.log(url.getSearchParams().get('tab')) // posts
 * ```
 */
export function parseUrl<const Url extends string>(url: Url): AnalyzeInstance<Url, undefined, 'url'> {
  return new Analyze(url, { mode: 'url' })
}

/**
 * Parses a template, or a concrete URL with `{ mode: 'url' }`, into an {@link AST}.
 *
 * @param input - Template or URL.
 * @param options - `mode`: how `input` is read (default `'template'`).
 * @example
 * ```ts
 * import { parse } from 'url-ast'
 * const ast = parse('/users/[id]')
 * ```
 */
export function parse<const Path extends string, const Mode extends ParseMode = 'template'>(
  input: Path,
  options?: { mode?: Mode }
): AST<Path, Mode> {
  return new AST(input, options)
}

/**
 * Parses and prepares analysis of a URL/template, returning an {@link Analyze}
 * instance. Pass a `base` template to extract and
 * cast values from a concrete URL.
 *
 * @example
 * ```ts
 * import { parseAndAnalyze } from 'url-ast'
 * const template = parseAndAnalyze('/users/:id.number')
 * const parsed = parseAndAnalyze('/users/42', template)
 * parsed.getParams() // { id: 42 }
 * ```
 *
 * @deprecated Use {@link Template} and its `parse()`. Version 7 removes it.
 */
export function parseAndAnalyze<const Path extends string>(input: Path): AnalyzeInstance<Path, undefined>
/** @deprecated Use {@link Template} and its `parse()`. */
export function parseAndAnalyze<const Path extends string, const Base extends AnalyzeChain>(
  input: Path,
  base: Base
): AnalyzeInstance<Path, Base>
export function parseAndAnalyze(
  input: string,
  base?: AnalyzeChain
): AnalyzeInstance<string, AnalyzeChain | undefined> {
  return base ? Analyze.create(input, base) : Analyze.create(input)
}
