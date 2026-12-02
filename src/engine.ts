import { readFileSync } from 'node:fs'

/** `wasm_bg.wasm` in base64, written into the published bundle by `scripts/bundle.ts`. */
declare const URL_AST_ENGINE: string | undefined

/**
 * Bytes of the engine: those inside the bundle, or the output of `bun run build:wasm` when the
 * sources run directly.
 */
export function readEngine(): Uint8Array<ArrayBuffer> {
  return typeof URL_AST_ENGINE === 'string'
    ? Buffer.from(URL_AST_ENGINE, 'base64')
    : new Uint8Array(readFileSync(new URL('../dist/wasm/wasm_bg.wasm', import.meta.url)))
}
