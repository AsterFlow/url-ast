/* eslint-disable @typescript-eslint/no-unused-vars */
import type { AST, ErrorLog, Node } from '../api'
import type { ParseMode } from './ast'

/**
 * Maps a 'number', 'boolean', 'string' string or '1,2,3' lists to the corresponding type
 */
export type TypeMap<T extends string> =
  T extends 'string'   ? string :
  T extends 'number'   ? number :
  T extends 'boolean'  ? boolean :
  T extends 'array'    ? string[] :
  T extends `enum[${string}]` ? string[] :
  T extends `enums[${string}]` ? string[] :
  T extends 'enum' | 'enums' ? string[] :
  T extends `${infer First},${infer _Rest}` ? TypeMap<First>[] :
  string

/**
 * Splits S by a delimiter D into a tuple of strings
 */
export type Split<S extends string, D extends string> =
  S extends `${infer Head}${D}${infer Tail}`
    ? [Head, ...Split<Tail, D>]
    : S extends '' 
      ? []
      : [S]

/**
 * Removes the query ('?…') and fragment ('#…') part, and the leading slash
 */
export type ExtractPath<S extends string> =
  S extends `${infer P}?${string}` ? P :
  S extends `${infer P}#${string}` ? P :
  S extends `/${infer Rest}`     ? Rest
  : S

/**
 * Extracts only the query part, without the fragment
 */
export type ExtractQuery<S extends string> =
  S extends `${string}?${infer Q}` 
    ? Q extends `${infer QnoFrag}#${string}` 
      ? QnoFrag 
      : Q
    : ''

/**
 * Extracts only the fragment part
 */
export type ExtractFrag<S extends string> =
  S extends `${string}#${infer F}` ? F : ''

/**
 * Checks if the segment is marked as optional with '~'.
 */
type IsOptional<S extends string> = S extends `~${string}` ? true : false

/**
 * Removes the '~' prefix if present.
 */
type StripOptional<S extends string> = S extends `~${infer Rest}` ? Rest : S

/** Text of `S` before the first `Delimiter`, or all of it. */
type Before<S extends string, Delimiter extends string> =
  S extends `${infer Head}${Delimiter}${string}` ? Head : S

/**
 * Name of a declaration: the text before the first `.` or `=`, as the parser reads it.
 * A default may hold dots (`host=example.com`).
 */
type StripAnnotations<S extends string> = Before<Before<StripOptional<S>, '='>, '.'>

/**
 * Type of a declaration: what follows `name.`, without the default. Falls back to 'string'.
 * The list of an enum may hold `=`, which does not start a default.
 */
type ExtractType<S extends string> =
  StripOptional<S> extends `${StripAnnotations<S>}.${infer Annotation}`
    ? Annotation extends `enum[${string}` ? 'enum' : Before<Annotation, '='>
    : 'string'

/**
 * Parameter name inside a catch-all segment `[...slug]`.
 */
type CatchAllParamName<Inner extends string> =
  Inner extends `...${infer Name}` ? Name : never

/**
 * Declaration inside a bracket segment. The optional forms `[[name]]` and
 * `[[name.type]]` are read as `~name` and `~name.type`. `never` for any other
 * segment, including a type written outside the brackets (`[id].number`).
 */
type BracketDeclaration<Seg extends string> =
  Seg extends `[[${infer Inner}]]`
    ? Inner extends `...${string}` ? Inner : `~${StripOptional<Inner>}`
    : Seg extends `[${infer Inner}]` ? Inner : never

/**
 * Constructs the params object from `:key.type`, `[param]`, `[~param]`, `[[param]]`,
 * `[...slug]` and `[[...slug]]` segments.
 * The `& {}` makes editors show the object instead of this name.
 */
export type ParseParams<S extends string> = {
  [Seg in Split<ExtractPath<S>, '/'>[number] as
    Seg extends `:${infer Rest}` ? StripAnnotations<Rest> :
    BracketDeclaration<Seg> extends `...${string}` ? CatchAllParamName<BracketDeclaration<Seg>> :
    StripAnnotations<BracketDeclaration<Seg>>
  ]: Seg extends `:${infer Rest}` ? ParamValue<Rest> :
    BracketDeclaration<Seg> extends `...${string}` ? string[] :
    ParamValue<BracketDeclaration<Seg>>
} & {}

/** Value type of a declaration such as `id.number` or `~id.number`. */
type ParamValue<Declaration extends string> =
  IsOptional<Declaration> extends true
    ? TypeMap<ExtractType<Declaration>> | undefined
    : TypeMap<ExtractType<Declaration>>

/**
 * Constructs the searchParams object, accepting "key.type", "key.type=default", or just "key"
 */
export type ParseSearch<S extends string> = {
  [Param in Split<Split<ExtractQuery<S>, '&'>[number], ';'>[number] as
    StripAnnotations<Param>
  ]: IsOptional<Param> extends true ? TypeMap<ExtractType<Param>> | undefined : TypeMap<ExtractType<Param>>
} & {}

/**
 * Constructs the fragment object, which will always be a string
 */
export type ParseFragment<S extends string> =
  ExtractFrag<S> extends ''
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    ? {}
    : { [K in ExtractFrag<S>]: string }

/**
 * Final type that joins everything
 */
export type ParsePath<S extends string> = {
  params:       ParseParams<S>
  searchParams: ParseSearch<S>
  fragment:     ParseFragment<S>
}

export type PathSegment = { nodes: Node[], start: number, end: number }

/** Runtime result of `getParams()` (template: names only; with base: parsed values). */
export type AnalyzeParamsResult =
  | string[]
  | Record<string, string | number | boolean | string[] | undefined>

/** Runtime result of `getSearchParams()`. */
export type AnalyzeSearchParamsResult =
  | Map<string, string | string[]>
  | Record<string, string | number | boolean | string[]>

/** Runtime result of `getFragment()`. */
export type AnalyzeFragmentResult = string | undefined | Record<string, string>

export type AnalyzeInstance<
  Path extends string = string,
  Parser = undefined,
> = {
  readonly input: Path
  /**
   * How `input` is read: the mode given to the constructor, or `'url'` when there is
   * a base template, or `'template'`.
   */
  readonly mode: ParseMode
  /** Mistakes found in the input. Parses the input on first access. */
  readonly errors: ErrorLog[]
  /** Node tree of the input, built on first access. */
  readonly ast: AST<Path>
  base?: Parser | undefined

  /**
   * Returns an array of parameter names declared in the template (without values).
   * When called on an instance with a base parser, extracts and casts params based on the template.
   *
   * @returns {string[] | Record<string, string | number | boolean | string[] | undefined>} List of parameter names or extracted parameter values.
   * @throws {ErrorLog} With a template, when a value does not fit its type (`E_CAST_*`) or a parameter without `~`
   * and without a default has no value (`E_MISSING_PARAM`).
   * @example
   * ```ts
   * const analyzer = new Analyze('http://localhost:3000/:a/:b')
   * console.log(analyzer.getParams()) // ['a','b']
   * 
   * const template = new Analyze('/user/:id.number')
   * const instance = new Analyze('/user/123', template)
   * console.log(instance.getParams()) // { id: 123 }
   * ```
   */
  getParams(): Parser extends AnalyzeInstance<infer T extends string>
    ? ParsePath<T>['params']
    : Parser extends undefined
      ? string[]
      : AnalyzeParamsResult

  /**
   * Returns a Map of search parameters and their values (string or string[] for multiples).
   * When called on an instance with a base parser, extracts and casts search params based on the template types.
   *
   * @returns {Map<string, string | string[]> | Record<string, string | number | boolean | string[]>} The search parameters map or extracted values.
   * @throws {ErrorLog} With a template, when a value does not fit its type (`E_CAST_*`) or a parameter without `~`
   * and without a default is missing (`E_MISSING_PARAM`).
   * @example
   * ```ts
   * const analyzer = new Analyze('?a=1&a=2&b=xyz')
   * console.log(analyzer.getSearchParams().get('a')) // ['1','2']
   * console.log(analyzer.getSearchParams().get('b')) // 'xyz'
   * 
   * const template = new Analyze('?id.number&active.boolean')
   * const instance = new Analyze('?id=99&active=true', template)
   * console.log(instance.getSearchParams()) // { id: 99, active: true }
   * ```
   */
  getSearchParams(): Parser extends AnalyzeInstance<infer T extends string>
    ? ParsePath<T>['searchParams']
    : Parser extends undefined
      ? Map<string, string | string[]>
      : AnalyzeSearchParamsResult

  /**
   * Retrieves the fragment identifier from the input URL or template.
   *
   * The fragment identifier (part after '#') is not sent to the server in HTTP requests
   * because browsers strip it before sending. This method extracts and returns that fragment
   * on the client side only.
   *
   * @returns {string | undefined | Record<string, string>}
   * - Without a base: returns the fragment string (without '#'), or undefined if none.
   * - With a base: returns a record mapping the template fragment key to the instance value.
   *
   * @example
   * ```ts
   * const analyzer = new Analyze('http://localhost:3000/page#section1')
   * console.log(analyzer.getFragment()) // 'section1'
   * 
   * const template = new Analyze('/page#sectionKey')
   * const instance = new Analyze('/page#actualValue', template)
   * console.log(instance.getFragment()) // { sectionKey: 'actualValue' }
   * ```
   */
  getFragment(): Parser extends AnalyzeInstance<infer T extends string>
    ? ParsePath<T>['fragment']
    : Parser extends undefined
      ? string | undefined
      : AnalyzeFragmentResult

  /**
   * Path values as text, without casts, or `{}` when the path does not match the template. `getParams()`
   * does not compare the static segments.
   *
   * @returns {Record<string, string | string[]>} An object mapping parameter names to their extracted values.
   * @example
   * ```ts
   * const template = new Analyze('/users/[id]')
   * const instance = new Analyze('/users/abc-987', template)
   * console.log(instance.getStaticProps()) // { id: 'abc-987' }
   * ```
   */
  getStaticProps(): Record<string, string | string[]>

  /**
   * Retrieves the pathname. A template loses its type annotations (`/users/:id`);
   * a concrete URL keeps its path exactly as written.
   *
   * @returns {string} The pathname.
   * @example
   * ```ts
   * const analyzer = new Analyze('http://localhost:3000/users/:userId/profile')
   * console.log(analyzer.getPathname()) // '/users/:userId/profile'
   * ```
   */
  getPathname(): string

  /**
   * Retrieves the port from the input URL, if present.
   *
   * @returns {string | undefined} The port string, or undefined if none.
   * @example
   * ```ts
   * const analyzer = new Analyze('http://localhost:8080')
   * console.log(analyzer.getPort()) // '8080'
   * ```
   */
  getPort(): string | undefined

  /**
   * Retrieves the hostname from the input URL.
   *
   * @returns {string | undefined} The hostname, or undefined if not found.
   * @example
   * ```ts
   * const analyzer = new Analyze('https://example.com/path')
   * console.log(analyzer.getHostname()) // 'example.com'
   * ```
   */
  getHostname(): string | undefined

  /**
   * Retrieves the protocol (http or https) from the input URL.
   *
   * @returns {string | undefined} The protocol, or undefined if not found.
   * @example
   * ```ts
   * const analyzer = new Analyze('https://site.org')
   * console.log(analyzer.getProtocol()) // 'https'
   * ```
   */
  getProtocol(): string | undefined

  /**
   * Sets the base parser on this instance after construction. From then on the input
   * is read as a concrete URL, unless the constructor received an explicit `mode`.
   *
   * @param {S} base - The template Analyze instance to use as base.
   * @returns {AnalyzeInstance<Path, S>} This instance with the new parser type.
   * @example
   * ```ts
   * const template = new Analyze('/user/:id.number')
   * const instance = new Analyze('/user/123').setParser(template)
   * console.log(instance.getParams()) // { id: 123 }
   * ```
   */
  setParser<S extends AnalyzeInstance<string>>(base: S): AnalyzeInstance<Path, S>

  /**
   * Checks if any errors were found during parsing.
   *
   * @param {ErrorLog[]} [errors] - Optional error list to check (defaults to this.errors).
   * @returns {boolean} True if errors exist.
   */
  hasErrors(errors?: ErrorLog[]): boolean

  /**
   * Returns a formatted string of all parsing errors.
   *
   * @param {ErrorLog[]} [errors] - Optional error list to display (defaults to this.errors).
   * @returns {string} The formatted error report.
   */
  formatErrors(errors?: ErrorLog[]): string

  /**
   * Serializes the Analyze instance into a binary Buffer, including its AST and base parser.
   *
   * Buffer Structure:
   * 1. AST Length (4 bytes, LE): Byte size of the serialized AST.
   * 2. AST Data (variable): Binary AST data (generated by AST.getBuffer()).
   * 3. Flags (1 byte): 1 if a base parser exists, plus 2 or 4 for an explicit URL or template mode.
   * 4. Base Length (optional, 4 bytes, LE): Byte size of the serialized base parser.
   * 5. Base Data (optional, variable): Recursively serialized base parser data.
   *
   * @returns {Uint8Array} Bytes containing the serialized data.
   */
  getBuffer(): Uint8Array
}

/**
 * Instance where `Path` is `string` (chained bases / `fromBuffer` without a fixed template literal).
 * `base` is recursive so typed chaining works (`fromBuffer`, nested templates).
 * It names `undefined` so that a template also fits here with `exactOptionalPropertyTypes`,
 * which `tsc --init` turns on.
 */
export type AnalyzeChain = Omit<AnalyzeInstance<string, unknown>, 'base'> & {
  base?: AnalyzeChain | undefined
}

export type AnalyzeNewOptions<P extends string = string> = {
  /** Template used to extract and cast the values of `input`. */
  base?: AnalyzeChain | undefined
  /** AST of `input`, when it was already parsed. */
  ast?: AST<P>
  /** How `input` is read. Default: `'url'` with a base, `'template'` without one. */
  mode?: ParseMode
}

/** A URL read with a {@link TemplateInstance}: its values have the types that the template declares. */
export type ParsedUrl<Url extends string = string, Path extends string = string> =
  AnalyzeInstance<Url, AnalyzeInstance<Path>>

/** What `new Template(path)` returns. */
export interface TemplateInstance<Path extends string = string>
  extends Omit<AnalyzeInstance<Path>, 'base' | 'setParser'> {
  /**
   * Reads a URL with this template. A value that does not fit is thrown by the getter that
   * reads it, not here.
   *
   * @param url - Full URL, or path and query.
   */
  parse<const Url extends string>(url: Url): ParsedUrl<Url, Path>
}

export interface TemplateConstructor {
  new <const Path extends string>(input: Path): TemplateInstance<Path>

  /**
   * Loads a template saved with `getBuffer()`.
   *
   * @throws {TypeError} When the buffer holds a URL.
   */
  fromBuffer(buffer: Uint8Array): TemplateInstance
}

export interface AnalyzeConstructor {
  new <const P extends string>(input: P): AnalyzeInstance<P, undefined>
  new <const P extends string, const B extends AnalyzeChain>(input: P, base: B): AnalyzeInstance<P, B>
  new <const P extends string>(input: P, options: { mode: ParseMode, base?: undefined }): AnalyzeInstance<P, undefined>
  new <const P extends string>(input: P, options: AnalyzeNewOptions<P>): AnalyzeInstance<P, unknown>

  /**
   * Factory method to create an Analyze instance with full type inference.
   *
   * @param {P} input - The URL or template string.
   * @param {B} [base] - Optional base template Analyze instance.
   * @returns {AnalyzeInstance<P, B>} A new Analyze instance.
   */
  create<const P extends string>(input: P): AnalyzeInstance<P, undefined>
  create<const P extends string, const B extends AnalyzeChain>(input: P, base: B): AnalyzeInstance<P, B>

  /**
   * Reconstructs an Analyze instance from a binary Buffer.
   *
   * Decodes the AST first, checks for a base parser flag, and if present,
   * reconstructs the base parser recursively before instantiating Analyze.
   *
   * @param {Uint8Array} buffer The bytes containing serialized data (a Node `Buffer` is also accepted).
   * @returns {AnalyzeChain} A reconstructed Analyze instance.
   */
  fromBuffer(buffer: Uint8Array): AnalyzeChain
}
