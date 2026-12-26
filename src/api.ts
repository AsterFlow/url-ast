import { readDefaults } from '../scripts/defaults' with { type: 'macro' }
import {
  build,
  collect,
  decode,
  Field,
  Form,
  guard,
  read,
  readTemplate,
  request,
  Section,
  Template as Compiled,
  Want,
  type Answer,
} from './bridge'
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
import type { ASTJSON, ASTOptionalOptions, NodeJSON, ParseMode } from './types/ast'
import type { ErrorFields, Holder, LoadedTree, TreeFacts, TreeParts } from './types/engine'
import type { AllValues, ContentTypes, InternalExpression } from './types/node'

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

/** Type of a node built without one, by expression. The bundler reads it from the engine, because a `Node` may be built before the engine starts. */
const defaultTypes = readDefaults() as Record<number, ContentTypes>

export class Node {
  static readonly SIZE = 10 as const

  public body: Node[] = []

  constructor(
    /**
     * 1 Byte
     */
    public readonly id: number,
    /**
     * 1 Byte
     */
    public expression: AllValues = 0,
    /**
     * 2 Bytes
     */
    public start: number = 0,
    /**
     * 2 Bytes
     */
    public end: number = 0,
    /**
     * String value carried by the node.
     */
    public value: string = '',
    /**
     * 1 Byte
     */
    public type: ContentTypes | InternalExpression.None = defaultTypes[expression] ?? 0,
    /**
     * 1 Byte
     */
    public optional: boolean = false
  ) {}

  setExpression(expression: AllValues) {
    this.expression = expression
    return this
  }

  setType(type: ContentTypes) {
    this.type = type
    return this
  }

  setPosition(start: number, end: number) {
    this.start = start
    this.end = end

    return this
  }

  setValue(value: string) {
    this.value = value

    return this
  }

  setBody(body: Node[]) {
    this.body = body

    return this
  }

  setOptional(isOptional: boolean) {
    this.optional = isOptional
    return this
  }

  toJSON(humanReadable: boolean = false): NodeJSON {
    return guard((engine) => engine.json(flatten([this]), '', false, humanReadable)) as NodeJSON
  }

  /**
   * Recursively writes this node and its descendants into a binary buffer.
   *
   * @param {Uint8Array} buffer Target buffer (a Node `Buffer` is also accepted).
   * @param {number} currentOffset Current write offset.
   * @returns {number} Next offset after this subtree has been written.
   */
  writeToBuffer(buffer: Uint8Array, currentOffset: number): number {
    const bytes = guard((engine) => engine.save(flatten([this]), '', Form.nodes))
    buffer.set(bytes, currentOffset)
    return currentOffset + bytes.length
  }

  /**
   * Recursively reads nodes and their children from a binary buffer.
   *
   * @param {Uint8Array} buffer Source buffer (a Node `Buffer` is also accepted).
   * @param {number} currentOffset Starting offset.
   * @param {number} nodeCount Number of sibling nodes to read at this level.
   * @returns {{ nodes: Node[], newOffset: number }} Parsed nodes and the offset after them.
   */
  static fromBuffer(buffer: Uint8Array, currentOffset: number = 0, nodeCount: number): { nodes: Node[], newOffset: number } {
    const loaded = whole(guard((engine) => engine.loadNodes(view(buffer), currentOffset, nodeCount)))
    return { nodes: build(loaded.records, makeNode), newOffset: loaded.end }
  }
}

const makeNode: Parameters<typeof build>[1] = (id, expression, start, end, type, isOptional) =>
  new Node(id, expression, start, end, '', type, isOptional)

/** Nodes in document order. */
function flatten(nodes: Node[], list: Node[] = []): Node[] {
  for (const node of nodes) {
    list.push(node)
    if (node.body.length > 0) flatten(node.body, list)
  }
  return list
}

function view(buffer: Uint8Array): Uint8Array {
  return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
}

/** @throws {RangeError} When the buffer ended too soon. */
function whole(loaded: LoadedTree | undefined): LoadedTree {
  if (loaded === undefined) throw new RangeError('url-ast: the buffer ends before its tree does')
  return loaded
}

/**
 * Scannerless parsing: there is no separate lexer; lexing and parsing happen together
 * while the AST is constructed.
 */
export class AST<const Path extends string> {
  readonly expressions: Set<number> = new Set()
  readonly input: Path
  readonly errors: ErrorLog[] = []
  readonly nodes: Node[]
  /** Every node in document order. */
  readonly flatNodes: Node[]
  /** `true` when the template has `:var`, `[id]`, `[...slug]`, `[[...slug]]` or `*`. Always `false` for a concrete URL. */
  readonly isDynamic: boolean

  /**
   * @param input - Template or URL to parse.
   * @param options - Parse mode, or nodes that were already parsed.
   */
  constructor(input: Path, options?: ASTOptionalOptions) {
    assertInput(input)
    this.input = input

    if (options?.nodes) {
      this.nodes = options.nodes
      this.flatNodes = flatten(this.nodes)
      this.isDynamic = options.isDynamic ?? guard((engine) => engine.isDynamic(this.flatNodes))
    } else {
      const facts = options?.mode === 'url' ? guard((engine) => engine.tree(input)) : readTemplate(input)
      this.nodes = build(facts.records, makeNode)
      this.flatNodes = flatten(this.nodes)
      this.errors = facts.errors.map((fields) => new ErrorLog(...fields))
      this.isDynamic = facts.isDynamic
    }
    for (const node of this.flatNodes) this.expressions.add(node.expression)
  }

  /**
   * Finds a node by numeric index or by matching its string content.
   */
  getNode(idOrName: string | number, input?: string): Node | undefined {
    return this.flatNodes[this.position(idOrName, input)]
  }

  /**
   * Returns the nth node that matches the given expression type.
   */
  getNodeByType(type: AllValues, position: number = 0): Node | undefined {
    return this.flatNodes[guard((engine) => engine.kind(this.flatNodes, type, position))]
  }

  /**
   * Gets the declared type of the value token that follows a parameter or variable node.
   */
  getType(idOrName: string | number, input?: string) {
    return this.getNode(idOrName, input)?.type
  }

  /**
   * Returns the raw substring between a node's start and end offsets.
   */
  getContent(node: Node, input: string = this.input): string {
    return input.slice(node.start, node.end)
  }

  /**
   * Returns the raw value substring after a parameter or variable node.
   */
  getValue(idOrName: string | number, input?: string): string | undefined {
    const position = this.position(idOrName, input)
    if (!this.flatNodes[position]) return undefined
    const value = this.flatNodes[guard((engine) => engine.value(this.flatNodes, position))]
    return value && this.getContent(value, input)
  }

  /**
   * Returns nodes that belong to the origin layer (Protocol, Hostname, Port).
   */
  getOriginNodes(): { protocol?: Node, hostname?: Node, port?: Node } {
    const { nodes, parts } = this.layers()
    return { protocol: nodes[parts.protocol], hostname: nodes[parts.hostname], port: nodes[parts.port] }
  }

  /**
   * Returns nodes that belong to the path layer (static and dynamic segments).
   */
  getPathNodes(): Node[] {
    const { nodes, parts } = this.layers()
    return Array.from(parts.path, (index) => nodes[index]!)
  }

  /**
   * Returns the query delimiter node (`ParameterDelimiters.Query`, 63) whose `body` holds query parameters.
   */
  getQueryNode(): Node | undefined {
    const { nodes, parts } = this.layers()
    return nodes[parts.query]
  }

  /**
   * Returns the fragment delimiter node (`GeneralDelimiters.Hash`, 35) whose `body` holds the hash payload.
   */
  getFragmentNode(): Node | undefined {
    const { nodes, parts } = this.layers()
    return nodes[parts.fragment]
  }

  /**
   * Prints a formatted node table and colorizes the path segment of the output.
   */
  toString(nodes: Node[] = this.nodes, input: string = this.input): string {
    return guard((engine) => engine.table(flatten(nodes), input))
  }

  /**
   * Converts the AST to hierarchical JSON grouped by URL semantic layers.
   *
   * Shape:
   * - `type`: Always `"URLDeclaration"`
   * - `input`: Original input string
   * - `origin?`: `{ protocol?, hostname?, port? }` — origin components
   * - `path?`: `{ body: [...] }` — path segments
   * - `query?`: `{ body: [...] }` — query parameters
   * - `fragment?`: `{ body: [...] }` — fragment / hash
   *
   * @param {boolean} [humanReadable=false] When `true`, emits string labels for `kind` and `type` instead of numeric codes.
   *
   * @example
   * ```ts
   * ast.toJSON()             // kind: 251, type: 249
   * ast.toJSON(true)         // kind: "Path", type: "Number"
   * ```
   */
  toJSON(humanReadable: boolean = false): ASTJSON {
    return guard((engine) => engine.json(flatten(this.nodes), this.input, true, humanReadable)) as ASTJSON
  }

  /**
   * Serializes the AST to a binary buffer.
   *
   * Buffer layout:
   * 1. Root node count (2 bytes, LE): number of root nodes.
   * 2. URL byte length (4 bytes, LE): UTF-8 byte length of the input string.
   * 3. Node data (variable): binary payload for each `Node` and its children, written recursively.
   * 4. URL string (`urlLength` bytes): original input encoded as UTF-8.
   *
   * @returns {Uint8Array} Bytes containing the serialized AST.
   */
  getBuffer(): Uint8Array {
    return guard((engine) => engine.save(flatten(this.nodes), this.input, Form.tree))
  }

  /**
   * Rebuilds an AST instance from a binary buffer produced by `getBuffer()`.
   *
   * @param {Uint8Array} buffer Bytes containing serialized AST data (a Node `Buffer` is also accepted).
   * @returns {AST<string>} A new AST instance.
   */
  static fromBuffer(buffer: Uint8Array): AST<string> {
    const bytes = view(buffer)
    return restore(bytes, whole(guard((engine) => engine.load(bytes, Form.tree))))
  }

  private position(idOrName: string | number, input: string = this.input): number {
    return typeof idOrName === 'number' ? idOrName : guard((engine) => engine.find(this.flatNodes, input, idOrName))
  }

  /** The nodes in document order, and which ones each layer of the URL has. */
  private layers(): { nodes: Node[], parts: TreeParts } {
    const nodes = flatten(this.nodes)
    return { nodes, parts: guard((engine) => engine.parts(nodes)) }
  }
}

function fromFacts(input: string, { records, errors, isDynamic }: TreeFacts): AST<string> {
  const ast = new AST(input, { nodes: build(records, makeNode), isDynamic })
  ast.errors.push(...errors.map((fields) => new ErrorLog(...fields)))
  return ast
}

function restore(bytes: Uint8Array, { records, input, isDynamic }: LoadedTree): AST<string> {
  return new AST(decode(bytes.subarray(...input)), { nodes: build(records, makeNode), isDynamic })
}

/**
 * Checks an argument that plain JavaScript may get wrong: a `URL`, a number or `undefined`.
 *
 * @throws {TypeError} When `input` is not a string.
 */
function assertInput(input: unknown): asserts input is string {
  if (typeof input === 'string') return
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
  ast: AST<string> | undefined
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

  constructor(input: string, options?: AnalyzeChain | AnalyzeNewOptions<string>) {
    assertInput(input)
    this.input = input
    const state = this[STATE] = new State()
    if (isTemplate(options)) {
      this.base = options as AnalyzeChain
    } else if (options) {
      if (typeof options !== 'object') assertTemplate(options)
      const { base, ast, mode } = options as AnalyzeNewOptions<string>
      if (base !== undefined) assertTemplate(base)
      this.base = base
      state.ast = ast
      state.mode = mode
    }
  }

  get mode(): ParseMode {
    return this[STATE].mode ?? (this.base ? 'url' : 'template')
  }

  get ast(): AST<string> {
    return this[STATE].ast ??= this.mode === 'url' ? new AST(this.input, { mode: 'url' }) : fromFacts(this.input, compile(this).facts)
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
    // Before `errors`, which may parse and end the answer that the pairs are in.
    const params = collect(pairs)
    const state = this[STATE]
    if (searchErrors.length > 0 && !state.isReported) {
      state.isReported = true
      this.errors.push(...searchErrors.map((fields) => new ErrorLog(...fields)))
    }
    return params
  }

  getFragment(): AnalyzeFragmentResult {
    if (!this.base) return this.field(Field.Fragment, Want.Fragment)
    const template = compile(this.base)
    const answer = request(template, this.input, Want.Fragment, this[STATE])
    const output: Record<string, string> = {}
    if (answer.hasFragment()) output[template.facts.fields[Field.Fragment]!] = answer.field(Field.Fragment)!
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

  setParser<S extends AnalyzeChain>(base: S): AnalyzeInstance<string, S> {
    assertTemplate(base)
    const mode = this.mode
    this.base = base
    if (this.mode !== mode) this[STATE].ast = undefined
    return this as unknown as AnalyzeInstance<string, S>
  }

  hasErrors(errors: ErrorLog[] = this.errors): boolean {
    return errors.length > 0
  }

  formatErrors(errors: ErrorLog[] = this.errors): string {
    return guard((engine) => engine.print(errors.map(toFields), this.input))
  }

  /**
   * Serializes the Analyze instance (its AST, mode and optional base).
   *
   * Layout: `u32 astLength`, AST data, `u8 flags` (1: has a base, 2: explicit URL mode,
   * 4: explicit template mode), then optional `u32 baseLength` + base data.
   */
  getBuffer(): Uint8Array {
    const { ast, base } = this
    const { mode } = this[STATE]
    const baseBytes = base?.getBuffer()
    return guard((engine) => engine.save(flatten(ast.nodes), ast.input, Form[mode ?? 'unset'], baseBytes))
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
    const loaded = whole(guard((engine) => engine.load(bytes, Form.unset)))
    const base = loaded.base ? Analyze.fromBuffer(bytes.subarray(...loaded.base)) : undefined
    const ast = restore(bytes, loaded)
    return new AnalyzeImpl(ast.input, { base, ast, mode: loaded.mode }) as AnalyzeChain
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
    const { input, mode, ast } = AnalyzeImpl.fromBuffer(buffer)
    if (mode === 'url') throw new TypeError('url-ast: the buffer holds a URL, not a template')
    const template = new TemplateImpl(input)
    template[STATE].ast = ast
    return template as unknown as AnalyzeChain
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
export function parseUrl<const Url extends string>(url: Url): AnalyzeInstance<Url, undefined> {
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
export function parse<const Path extends string>(input: Path, options?: { mode?: ParseMode }): AST<Path> {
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
