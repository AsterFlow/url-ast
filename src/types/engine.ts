import type { ParseMode } from './ast'

/**
 * Accepted sources for `initWasm()`: the URL of `wasm_bg.wasm` as a string, or a `URL`, `Request`,
 * `Response`, `ArrayBuffer`, typed array or `WebAssembly.Module`.
 *
 * Written without those names because they belong to the DOM types, which a Node project may not have.
 */
export type WasmInput = string | object

/** Every parameter and result of the engine is a number. */
type Call = (...values: number[]) => number

/** Exports of `engine/abi.blood`. */
export interface EngineExports {
  memory: WebAssembly.Memory
  __wasm_call_ctors?: () => void
  blood_alloc: Call
  blood_free: Call
  ua_open: Call
  ua_room: Call
  ua_compile: Call
  ua_request: Call
  ua_read: Call
  ua_tree: Call
  ua_decode: Call
  ua_save: Call
  ua_load: Call
  ua_table: Call
  ua_errors: Call
}

export type Value = string | number | boolean | string[]

/** Arguments of `ErrorLog`. */
export type ErrorFields = [code: string, message: string, start: number, end: number, param?: string]

/** Records of search parameters, and the texts that they point into. */
export interface Pairs {
  words: Int32Array
  from: number
  to: number
  input: string
  text: string
}

/** Records of nodes: four words each, from the word `from` to the word `to`. */
export interface Records {
  words: Int32Array
  from: number
  to: number
}

/** What the engine answers about a template without a URL. */
export interface TemplateFacts {
  errors: ErrorFields[]
  isDynamic: boolean
  fields: (string | undefined)[]
  names: string[]
  /** A parameter is called `__proto__`. */
  hasPrototypeName: boolean
  params: string[]
  pairs: Pairs
  searchErrors: ErrorFields[]
  /** Decoded text that the values of a request can point into. */
  text: string
}

/** A compiled template in the memory of one engine instance. */
export interface Handle {
  engine: number
  pointer: number
  words: number
  bytes: number
}

/** Who asked for the last answer, so that its next getter reads the same one. */
export interface Holder {
  serial: number
}

/** A buffer read back. Positions are bytes of that buffer. */
export interface LoadedBuffer {
  input: [from: number, to: number]
  mode: ParseMode | undefined
  base: [from: number, to: number] | undefined
}
