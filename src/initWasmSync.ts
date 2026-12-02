import { initSync } from 'wasm/wasm'
import { isWasmAvailable, setWasmAvailable, setWasmFailure } from './wasmState'
import { readEngine } from './engine'

/**
 * Starts the engine when the Node entry (`url-ast`) is imported. The published bundle holds the binary,
 * so it also works after an application is bundled into one file.
 *
 * A failure is kept for the first call, where it can be read. Runtimes that forbid synchronous
 * compilation can still call `initWasm()`.
 */
export { isWasmAvailable }

try {
  initSync({ module: readEngine() })
  setWasmAvailable(true)
} catch (error) {
  setWasmFailure(error)
}
