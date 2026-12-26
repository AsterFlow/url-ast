import { readFileSync } from 'node:fs'
import { load, start } from './bridge'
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

/** `wasm_bg.wasm` in base64, written into the published bundle by `scripts/bundle.ts`. */
declare const URL_AST_ENGINE: string | undefined

/** The engine inside the bundle, or the output of `bun run build:wasm` when the sources run directly. */
function readEngine(): Uint8Array<ArrayBuffer> {
  return typeof URL_AST_ENGINE === 'string'
    ? Buffer.from(URL_AST_ENGINE, 'base64')
    : new Uint8Array(readFileSync(new URL('../dist/wasm/wasm_bg.wasm', import.meta.url)))
}

/**
 * Asynchronously initialises the engine for environments without
 * synchronous filesystem access (browsers, edge runtimes).
 *
 * Pass the location or bytes of `dist/wasm/wasm_bg.wasm`:
 * - a URL the runtime can `fetch` (in Vite, `import engine from 'url-ast/wasm/wasm_bg.wasm?url'`),
 * - a `Response`, the bytes, or a compiled `WebAssembly.Module`.
 *
 * With no argument it takes the engine inside the Node entry. In a browser, always pass it: the development server of
 * Vite and `bun build` do not serve the default file.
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
  return load(input ?? readEngine())
}

start(readEngine)
