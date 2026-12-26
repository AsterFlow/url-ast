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

export { Template, parseUrl, parse, parseAndAnalyze, Analyze, AST, ErrorLog, Node } from './api'

export * from './types/ast'
export * from './types/node'
export * from './types/parser'
export * from './types/analyze'

/**
 * Asynchronously initialises the engine for environments without
 * synchronous filesystem access (browsers, edge runtimes).
 *
 * Pass the location or bytes of `wasm_bg.wasm`:
 * - a URL the runtime can `fetch` (in Vite, a `?url` import),
 * - a `Response`, the bytes, or a compiled `WebAssembly.Module`.
 *
 * With no argument it defaults to the `dist/wasm/wasm_bg.wasm` of the package,
 * which bundlers and servers find from the place of this file.
 *
 * Must be awaited before using `Template`, `Analyze`, `AST`, `parse` or `parseAndAnalyze`.
 * Safe to call repeatedly — subsequent calls resolve immediately.
 *
 * @example
 * ```ts
 * import { initWasm, Template } from 'url-ast/browser'
 *
 * await initWasm('/assets/wasm_bg.wasm')
 * new Template('/users/:id.number')
 * ```
 */
export async function initWasm(input?: WasmInput): Promise<boolean> {
  return load(input ?? new URL('../dist/wasm/wasm_bg.wasm', import.meta.url))
}
