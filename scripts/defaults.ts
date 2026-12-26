import { readFileSync } from 'node:fs'
import type { EngineExports } from '../src/types/engine'

/** Asks the built engine, while the code is bundled, for the type of each expression that has one. */
export function readDefaults(): Record<number, number> {
  const module = new WebAssembly.Module(readFileSync(new URL('../dist/wasm/wasm_bg.wasm', import.meta.url)))
  const { ua_default } = new WebAssembly.Instance(module).exports as unknown as EngineExports
  const codes = Array.from({ length: 256 }, (_, code) => [code, ua_default(code)])
  return Object.fromEntries(codes.filter(([, type]) => type !== 0))
}
