import __wbg_init from 'wasm/wasm'
import { isWasmAvailable, setWasmAvailable } from './wasmState'

export { isWasmAvailable }

/**
 * Accepted sources for {@link initWasm}: the URL of `wasm_bg.wasm` as a string, or a `URL`, `Request`,
 * `Response`, `ArrayBuffer`, typed array or `WebAssembly.Module`.
 *
 * Written without those names because they belong to the DOM types, which a Node project may not have.
 */
export type WasmInput = string | object

/**
 * Asynchronously initialises the Rust/WASM engine for environments without
 * synchronous filesystem access (browsers, edge runtimes).
 *
 * Pass the location or bytes of `wasm_bg.wasm`:
 * - a URL the runtime can `fetch` (in Vite, a `?url` import),
 * - a `Response`, the bytes, or a compiled `WebAssembly.Module`.
 *
 * With no argument it defaults to `new URL('wasm_bg.wasm', import.meta.url)`,
 * which works when the binary is served next to the bundle.
 *
 * Must be awaited before using `Analyze`, `AST`, `parse` or `parseAndAnalyze`.
 * Safe to call repeatedly — subsequent calls resolve immediately.
 *
 * @example
 * ```ts
 * import { initWasm, Analyze } from 'url-ast/browser'
 *
 * await initWasm('/assets/wasm_bg.wasm')
 * new Analyze('/users/:id.number')
 * ```
 */
export async function initWasm(input?: WasmInput): Promise<boolean> {
  if (isWasmAvailable) return true
  await __wbg_init(input === undefined ? undefined : { module_or_path: input as string })
  setWasmAvailable(true)
  return true
}
