import {
  __wbg_reset_state,
  analyzeFragment,
  analyzeFragmentInstance,
  analyzeHostname,
  analyzeParamsInstance,
  analyzeParamsTemplate,
  analyzePathname,
  analyzePort,
  analyzeProtocol,
  analyzeSearchInstance,
  analyzeSearchPairs,
  analyzeStaticProps,
  parsePathView,
} from 'wasm/wasm'
import { ErrorLog } from './controllers/Error'
import { Node } from './controllers/Node'
import type { ParseMode } from './types/ast'
import { decodeUtf8, toView } from './utils/binary'
import { assertWasmAvailable, isWasmAvailable } from './wasmState'

export { isWasmAvailable }

/** A casted runtime value (`string | number | boolean | string[]`). */
export type WasmValue = string | number | boolean | string[]

/** Result of {@link parsePathWasm}. */
export interface WasmParseResult {
  nodes: Node[]
  errors: ErrorLog[]
  isDynamic: boolean
}

/**
 * Runs one engine call. The instance is shared by the whole process, and a trap
 * (out-of-bounds access, abort, exhausted stack) leaves its memory in an unknown
 * state, so a trapped instance is replaced before the error reaches the caller:
 * the next call works.
 *
 * @internal
 * @throws {Error} When the engine is not ready, or with the trap as `cause` when it trapped.
 */
export function runEngine<Result>(call: () => Result): Result {
  assertWasmAvailable()
  try {
    return call()
  } catch (error) {
    if (!(error instanceof WebAssembly.RuntimeError || error instanceof RangeError)) throw error
    __wbg_reset_state()
    throw new Error('The url-ast engine failed on this input and was restarted.', { cause: error })
  }
}

interface Cursor {
  view: DataView
  offset: number
}

/**
 * Runs a call that answers with a view over the WASM memory and decodes it. The
 * view is only valid until the next engine call, so `decode` must copy what it needs.
 */
function decodeView<Result>(call: () => Uint8Array, decode: (cursor: Cursor, bytes: Uint8Array) => Result): Result {
  return runEngine(() => {
    const bytes = call()
    return decode({ view: toView(bytes), offset: 0 }, bytes)
  })
}

/**
 * Parses `input` into nodes.
 *
 * Buffer layout (see `wasm/bridge.rs`): `u16 rootCount`, node records, `u8 isDynamic`, errors.
 */
export function parsePathWasm(input: string, mode: ParseMode): WasmParseResult {
  return decodeView(() => parsePathView(input, mode === 'url'), (cursor, bytes) => {
    const rootCount = cursor.view.getUint16(0, true)
    const { nodes, newOffset } = Node.fromBuffer(bytes, 2, rootCount)
    const isDynamic = cursor.view.getUint8(newOffset) === 1
    cursor.offset = newOffset + 1
    return { nodes, errors: readErrors(cursor), isDynamic }
  })
}

function readString(cursor: Cursor): string {
  const length = cursor.view.getUint32(cursor.offset, true)
  cursor.offset += 4
  const value = decodeUtf8(cursor.view, cursor.offset, length)
  cursor.offset += length
  return value
}

function readOptionalString(cursor: Cursor): string | undefined {
  return cursor.view.byteLength === 0 ? undefined : readString(cursor)
}

function readValue(cursor: Cursor): WasmValue {
  const tag = cursor.view.getUint8(cursor.offset)
  cursor.offset += 1
  switch (tag) {
  case 0:
    return readString(cursor)
  case 1: {
    const num = cursor.view.getFloat64(cursor.offset, true)
    cursor.offset += 8
    return num
  }
  case 2: {
    const bool = cursor.view.getUint8(cursor.offset) === 1
    cursor.offset += 1
    return bool
  }
  }

  const count = cursor.view.getUint32(cursor.offset, true)
  cursor.offset += 4
  const list: string[] = []
  for (let i = 0; i < count; i++) list.push(readString(cursor))
  return list
}

function readMap(cursor: Cursor): [string, WasmValue][] {
  const count = cursor.view.getUint32(cursor.offset, true)
  cursor.offset += 4
  const entries: [string, WasmValue][] = []
  for (let i = 0; i < count; i++) {
    const key = readString(cursor)
    const value = readValue(cursor)
    entries.push([key, value])
  }
  return entries
}

/** Control characters and line separators: a message quotes decoded values, which may hold any of them. */
// eslint-disable-next-line no-control-regex
const UNPRINTABLE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g

function escapeUnprintable(text: string): string {
  return text.replace(UNPRINTABLE, (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`)
}

function readErrorLog(cursor: Cursor, withParam = false): ErrorLog {
  const code = readString(cursor)
  const message = escapeUnprintable(readString(cursor))
  const start = cursor.view.getUint32(cursor.offset, true)
  const end = cursor.view.getUint32(cursor.offset + 4, true)
  cursor.offset += 8
  return new ErrorLog(code, message, start, end, withParam ? readString(cursor) : undefined)
}

function readErrors(cursor: Cursor): ErrorLog[] {
  const count = cursor.view.getUint32(cursor.offset, true)
  cursor.offset += 4
  const errors: ErrorLog[] = []
  for (let i = 0; i < count; i++) errors.push(readErrorLog(cursor))
  return errors
}

/** Result of an extraction against a template, or the refused parameter. */
export type InstanceResult =
  | { ok: true; entries: [string, WasmValue][] }
  | { ok: false; error: ErrorLog }

function decodeInstanceResult(cursor: Cursor): InstanceResult {
  const failed = cursor.view.getUint8(cursor.offset) === 1
  cursor.offset += 1
  return failed ? { ok: false, error: readErrorLog(cursor, true) } : { ok: true, entries: readMap(cursor) }
}

function readPairs(cursor: Cursor): [string, string][] {
  const count = cursor.view.getUint32(cursor.offset, true)
  cursor.offset += 4
  const pairs: [string, string][] = []
  for (let i = 0; i < count; i++) pairs.push([readString(cursor), readString(cursor)])
  return pairs
}

export function analyzePathnameWasm(input: string, mode: ParseMode): string {
  return decodeView(() => analyzePathname(input, mode === 'url'), readString)
}

export function analyzeProtocolWasm(input: string, mode: ParseMode): string | undefined {
  return decodeView(() => analyzeProtocol(input, mode === 'url'), readOptionalString)
}

export function analyzeHostnameWasm(input: string, mode: ParseMode): string | undefined {
  return decodeView(() => analyzeHostname(input, mode === 'url'), readOptionalString)
}

export function analyzePortWasm(input: string, mode: ParseMode): string | undefined {
  return decodeView(() => analyzePort(input, mode === 'url'), readOptionalString)
}

export function analyzeFragmentWasm(input: string): string | undefined {
  return decodeView(() => analyzeFragment(input), readOptionalString)
}

export function analyzeParamsTemplateWasm(input: string, mode: ParseMode): string[] {
  return decodeView(() => analyzeParamsTemplate(input, mode === 'url'), (cursor) => {
    const count = cursor.view.getUint32(0, true)
    cursor.offset = 4
    const names: string[] = []
    for (let i = 0; i < count; i++) names.push(readString(cursor))
    return names
  })
}

/** Decoded query pairs in input order; a repeated key appears once per occurrence. */
export function analyzeSearchPairsWasm(input: string, mode: ParseMode): { pairs: [string, string][]; errors: ErrorLog[] } {
  return decodeView(() => analyzeSearchPairs(input, mode === 'url'), (cursor) => ({
    pairs: readPairs(cursor),
    errors: readErrors(cursor),
  }))
}

export function analyzeParamsInstanceWasm(baseInput: string, input: string): InstanceResult {
  return decodeView(() => analyzeParamsInstance(baseInput, input), decodeInstanceResult)
}

export function analyzeSearchInstanceWasm(baseInput: string, input: string): InstanceResult {
  return decodeView(() => analyzeSearchInstance(baseInput, input), decodeInstanceResult)
}

export function analyzeStaticPropsWasm(baseInput: string, input: string): [string, string | string[]][] {
  return decodeView(() => analyzeStaticProps(baseInput, input), readMap) as [string, string | string[]][]
}

export function analyzeFragmentInstanceWasm(baseInput: string, input: string): [string, string][] {
  return decodeView(() => analyzeFragmentInstance(baseInput, input), readPairs)
}
