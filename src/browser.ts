/**
 * Browser / edge entry point.
 *
 * Unlike the default (Node) entry, this build does **not** import `node:fs` and
 * does not auto-initialise the engine. Call `initWasm()` and await it once before
 * using `Template`, `Analyze`, `AST`, `parse` or `parseAndAnalyze`.
 *
 * @example
 * ```ts
 * import { initWasm, Template } from 'url-ast/browser'
 *
 * await initWasm('/assets/wasm_bg.wasm')
 * new Template('/users/:id.number')
 * ```
 */
import { load } from './bridge'
import type { WasmInput } from './types/engine'

export { isWasmAvailable } from './bridge'
export type { WasmInput } from './types/engine'

export { Template, parseUrl, parse, parseAndAnalyze, Analyze, AST, ErrorLog } from './api'
export { visitorKeys, walk } from './tree'
export type {
  ASTNode,
  AuthorityNode,
  BaseNode,
  InvalidNode,
  ItemNode,
  LiteralNode,
  NodeOf,
  ParameterNode,
  PartNode,
  PathNode,
  PathSegmentNode,
  QueryNode,
  QueryPairNode,
  TypeAnnotationNode,
  TypeName,
  UrlNode,
  UrlTemplateNode,
  WildcardNode,
} from './tree'

export * from './types/ast'
export * from './types/parser'
export * from './types/analyze'

/**
 * Asynchronously initialises the engine for environments without
 * synchronous filesystem access (browsers, edge runtimes).
 *
 * Pass the location or bytes of `dist/wasm/wasm_bg.wasm`:
 * - a URL the runtime can `fetch` (in Vite, `import engine from 'url-ast/wasm/wasm_bg.wasm?url'`),
 * - a `Response`, the bytes, or a compiled `WebAssembly.Module`.
 *
 * Always pass it in a browser. The default is the file beside this one, which the development server of Vite and
 * `bun build` do not serve.
 *
 * Must be awaited before using `Template`, `Analyze`, `AST`, `parse` or `parseAndAnalyze`.
 * Safe to call repeatedly — subsequent calls resolve immediately.
 *
 * @example
 * ```ts
 * import { initWasm, Template } from 'url-ast'
 * import engine from 'url-ast/wasm/wasm_bg.wasm?url' // Vite
 *
 * const user = new Template('/users/:id.number')
 *
 * // `.then()`, because the build of Vite 5 refuses `await` outside a function.
 * initWasm(engine).then(() => {
 *   user.parse('/users/42').getParams() // { id: 42 }
 * })
 * ```
 */
export async function initWasm(input?: WasmInput): Promise<boolean> {
  return load(input ?? new URL('../dist/wasm/wasm_bg.wasm', import.meta.url))
}
