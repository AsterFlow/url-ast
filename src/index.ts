import { readFileSync } from 'node:fs'
import { load, start } from './bridge'
import { inflate } from './inflate'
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

/** The name of the global where `dist/cjs/engine.js` puts `wasm_bg.wasm`, set by `scripts/bundle.ts`. */
declare const URL_AST_ENGINE: string | undefined

/**
 * The engine that the published entries share, or the output of `bun run build:wasm` when the sources run directly.
 *
 * `node:zlib` is never imported: an application that bundles the CommonJS entry as ESM has no `require`, and some
 * bundlers do not provide the modules of Node. Where the process cannot give it (Node before 20.16), `inflate` does.
 */
function readEngine(): Uint8Array<ArrayBuffer> {
  if (typeof URL_AST_ENGINE !== 'string') {
    return new Uint8Array(readFileSync(new URL('../dist/wasm/wasm_bg.wasm', import.meta.url)))
  }
  const text = (globalThis as unknown as Record<symbol, string>)[Symbol.for(URL_AST_ENGINE)]!
  const compressed = Buffer.from(text, 'base64')
  const zlib = process.getBuiltinModule?.('node:zlib')
  return zlib ? new Uint8Array(zlib.inflateRawSync(compressed)) : inflate(compressed)
}

/**
 * Asynchronously initialises the engine for environments without
 * synchronous filesystem access (browsers, edge runtimes).
 *
 * Pass the location or bytes of `dist/wasm/wasm_bg.wasm`:
 * - a URL the runtime can `fetch` (in Vite, `import engine from 'url-ast/wasm/wasm_bg.wasm?url'`),
 * - a `Response`, the bytes, or a compiled `WebAssembly.Module`.
 *
 * With no argument it takes the engine of the Node entry. In a browser, always pass it: the development server of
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
