/**
 * State of the engine, set by whichever initialization path runs: `initWasmSync` (Node, at import)
 * or `initWasm` (browser and edge, asynchronous). Kept in its own module so the bridge can read it
 * without importing a Node-only path.
 */
export let isWasmAvailable = false

let failure: unknown

/** Marks the engine as initialised. Called once by an init path. */
export function setWasmAvailable(value: boolean): void {
  isWasmAvailable = value
}

/** Keeps the reason why the engine did not start at import. */
export function setWasmFailure(error: unknown): void {
  failure = error
}

/**
 * @throws {Error} When no init path has finished, with the failure at import, if any, as `cause`.
 */
export function assertWasmAvailable(): void {
  if (isWasmAvailable) return
  throw new Error('The url-ast engine is not ready. Call `await initWasm()` before the first parse.', { cause: failure })
}
