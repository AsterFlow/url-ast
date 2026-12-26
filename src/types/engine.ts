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
  ua_dynamic: Call
  ua_find: Call
  ua_kind: Call
  ua_value: Call
  ua_parts: Call
  ua_default: Call
  ua_json: Call
  ua_label: Call
  ua_word: Call
  ua_save: Call
  ua_load: Call
  ua_load_nodes: Call
  ua_table: Call
  ua_errors: Call
}

export type Value = string | number | boolean | string[]

/** Arguments of `ErrorLog`. */
export type ErrorFields = [code: string, message: string, start: number, end: number, param?: string]

/** Records of search parameters, and the texts that they point into. */
export interface Pairs {
  words: Int32Array
  input: string
  text: string
}

/** Node records with what else a parse answers. */
export interface TreeFacts {
  records: Int32Array
  errors: ErrorFields[]
  isDynamic: boolean
}

/** What the engine answers about a template without a URL. */
export interface TemplateFacts extends TreeFacts {
  fields: (string | undefined)[]
  names: string[]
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

/** Indices into the nodes given (-1: none). */
export interface TreeParts {
  protocol: number
  hostname: number
  port: number
  query: number
  fragment: number
  path: Int32Array
}

/** A buffer read back. Positions are bytes of that buffer. */
export interface LoadedTree {
  records: Int32Array
  isDynamic: boolean
  input: [from: number, to: number]
  mode: ParseMode | undefined
  base: [from: number, to: number] | undefined
  end: number
}
