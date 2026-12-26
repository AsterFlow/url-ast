import type { ParseMode } from './types/ast'
import type { EngineExports, ErrorFields, Handle, Holder, LoadedBuffer, Pairs, Records, TemplateFacts, Value, WasmInput } from './types/engine'

/** What a request can ask for besides the origin and the pathname. */
export const Want = { Params: 1, Search: 2, Static: 4, Fragment: 8 } as const

/** Fields of an answer. */
export const Field = { Protocol: 0, Hostname: 1, Port: 2, Pathname: 3, Fragment: 4 } as const

/** First header word of each section, as in `engine/answer.blood`. */
export const Section = { Params: 12, Search: 14, Static: 16, Errors: 18, Nodes: 20, Names: 22, Program: 24, SearchErrors: 26, Bounds: 28 } as const

const Flag = { Dynamic: 256, Fragment: 1024, ParamsRefused: 2048, SearchRefused: 4096, Narrow: 16384 } as const
const Refusal = { Params: 32, Search: 40 } as const
const Room = { Words: 0, Text: 1, CompileWords: 2, CompileText: 3, Save: 4, Load: 5, TreeWords: 6 } as const

/** Modes of a buffer, as in `engine/tree.blood`. */
const modes = { url: 2, template: 4 } as const

/** Bytes of the input buffer of a new instance. */
const FIRST_INPUT = 4096
/** Texts up to this length are copied faster by a loop than by an encoder. */
const SHORT_TEXT = 16
/** Compiled templates of one instance. Above it the instance is replaced, and those still in use compile again. */
const HANDLE_BYTES = 64 * 1024 * 1024
const NODE_WORDS = 4
/** Serial of an engine without an answer. A holder that never asked has 0. */
const NO_ANSWER = -1
const NO_WORDS = new Int32Array()

const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { ignoreBOM: true })
/** Decodes short texts in half the time of a `TextDecoder`. Browsers do not have it. */
/** Methods of `Buffer` in Node.js and Bun that its types leave out. */
interface FastBuffer extends Buffer {
  utf8Write(text: string, offset: number, length: number): number
  utf8Slice(from: number, to: number): string
  latin1Slice(from: number, to: number): string
}

const NodeBuffer = (globalThis as unknown as { Buffer?: { from(buffer: ArrayBufferLike): FastBuffer; prototype: FastBuffer } }).Buffer

/** Lengths that `utf8Write` copies faster than `encodeInto`: some in Node.js, none in Bun. */
const FAST_WRITE = 33
const fastWriteEnd = typeof NodeBuffer?.prototype.utf8Write === 'function' && !('Bun' in globalThis) ? 512 : 0

/** Asks for the text of an answer as Latin-1 when it fits, which `Buffer` reads faster than UTF-8. */
const NARROW = typeof NodeBuffer?.prototype.latin1Slice === 'function' ? 16 : 0

type Numbers = Uint8Array | Uint16Array | Uint32Array | Int32Array

/** `true` once the engine runs. */
export let isWasmAvailable = false

let engine: Engine | undefined
let compiled: WebAssembly.Module
let failure: unknown
/** Numbers engines, templates and answers. */
let count = 0

/** One answer of the engine, valid until its next call. */
export class Answer {
  flags = 0
  input = ''
  text = ''

  constructor(public words: Int32Array, public numbers: Float64Array) {}

  field(index: number): string | undefined {
    const at = 2 + 2 * index
    const from = this.words[at]!
    const to = this.words[at + 1]!
    if (from === to) return undefined
    return ((this.flags >> index) & 1 ? this.text : this.input).slice(from, to)
  }

  hasFragment(): boolean {
    return (this.flags & Flag.Fragment) !== 0
  }

  isDynamic(): boolean {
    return (this.flags & Flag.Dynamic) !== 0
  }

  /** Why a section was refused. Only path parameters and search parameters can be. */
  refusal(section: number): ErrorFields | undefined {
    if (section === Section.Params && (this.flags & Flag.ParamsRefused) !== 0) return this.refused(Refusal.Params)
    if (section === Section.Search && (this.flags & Flag.SearchRefused) !== 0) return this.refused(Refusal.Search)
    return undefined
  }

  errors(section: number): ErrorFields[] {
    const errors: ErrorFields[] = []
    const end = this.words[section]! + 8 * this.words[section + 1]!
    for (let at = this.words[section]!; at < end; at += 8) errors.push(this.error(at))
    return errors
  }

  /** Texts between two words. */
  names(from: number, to: number): string[] {
    const names: string[] = []
    for (let at = from; at < to; at += 2) names.push(this.slice(at))
    return names
  }

  /** Valid as long as the answer. */
  pairs(): Pairs {
    const { words, input, text } = this
    return { words, from: words[Section.Search]!, to: words[Section.Search + 1]!, input, text }
  }

  /** The same in a copy, which stays valid. */
  keptPairs(): Pairs {
    const { words, from, to, input, text } = this.pairs()
    if (from === to) return { words: NO_WORDS, from: 0, to: 0, input, text }
    return { words: words.slice(from, to), from: 0, to: to - from, input, text }
  }

  /** Values of a request, under the names that the template declares. */
  values(section: number, { names, text, hasPrototypeName }: TemplateFacts): Record<string, Value> {
    const { words, input } = this
    const values: Record<string, Value> = hasPrototypeName ? emptyRecord() : {}
    const end = words[section + 1]!
    for (let at = words[section]!; at < end; at += 4) {
      const head = words[at]!
      const name = names[head >> 8]!
      const source = (head & 48) === 0 ? input : (head & 16) !== 0 ? this.text : text
      switch (head & 15) {
      case 0: values[name] = source.slice(words[at + 2], words[at + 3]); break
      case 1: values[name] = this.numbers[(at >> 1) + 1]!; break
      case 2: values[name] = words[at + 1] === 1; break
      default: {
        const list = (head & 15) === 4 ? values[name] as string[] : values[name] = []
        const last = at + 4 + 2 * words[at + 1]!
        for (let item = at + 4; item < last; item += 2) list.push(source.slice(words[item], words[item + 1]))
        at += ((words[at + 1]! + 1) >> 1) << 2
      }
      }
    }
    return values
  }

  /** The records of the nodes, valid as long as the answer. */
  records(): Records {
    const from = this.words[Section.Nodes]!
    return { words: this.words, from, to: from + NODE_WORDS * this.words[Section.Nodes + 1]! }
  }

  private slice(at: number): string {
    return this.text.slice(this.words[at], this.words[at + 1])
  }

  private refused(at: number): ErrorFields {
    return [...this.error(at), this.slice(at + 6)]
  }

  private error(at: number): [string, string, number, number] {
    return [this.slice(at), this.slice(at + 2), this.words[at + 4]!, this.words[at + 5]!]
  }
}

/** One instance of the engine with its buffers. A trap ends it; see `recover`. */
class Engine {
  readonly id = ++count
  /** The last answer, who it is for and what it holds. */
  readonly answer = new Answer(new Int32Array(), new Float64Array())
  serial = NO_ANSWER
  template = 0
  want = 0
  /** Bytes of the templates compiled here. */
  held = 0
  private memory = new Uint8Array()
  private inputView = this.memory
  private buffer: FastBuffer | undefined
  private input = 0
  private capacity = 0
  private out = 0
  private words = 0
  private text = 0
  private textBytes = 0
  private wordBound = 0
  private textBound = 0
  private written = 0
  private lent: number[] = []
  /** A URL cannot be made of names that collide in the engine without this number. */
  private readonly secret = Math.random() * 0x100000000

  constructor(readonly exports: EngineExports) {
    exports.__wasm_call_ctors?.()
    this.resize(FIRST_INPUT)
  }

  request(template: Template, handle: Handle, input: string, want: number): void {
    this.put(input)
    const { pointer, words, bytes } = handle
    const flags = this.exports.ua_request(this.input, this.capacity, this.written, input.length, pointer, words, pointer + words * 4, bytes,
      want | NARROW, this.out, this.words, this.text, this.textBytes)
    this.keep(flags, input, template.id, want)
  }

  read(input: string, want: number): void {
    this.put(input)
    const flags = this.exports.ua_read(this.input, this.capacity, this.written, input.length, want | NARROW, this.out, this.words, this.text, this.textBytes)
    this.keep(flags, input, 0, want)
  }

  /** Compiles a template. With `isKept` its program stays in memory for requests. */
  compile(input: string, isKept: boolean): { facts: TemplateFacts; handle?: Handle } {
    this.put(input)
    const { wordBound, textBound, facts, handle } = this.apart(input, Room.CompileWords, Room.CompileText, (...buffers) =>
      this.exports.ua_compile(this.input, this.capacity, this.written, input.length, 0, ...buffers), (answer, out, text) => {
      const header = answer.words
      const wordBound = header[Section.Bounds]!
      const textBound = header[Section.Bounds + 1]!
      const names = header[Section.Names]!
      const declared = answer.names(names, names + 2 * header[Section.Names + 1]!).map(intern)
      const facts: TemplateFacts = {
        errors: answer.errors(Section.Errors),
        isDynamic: answer.isDynamic(),
        fields: Object.values(Field).map((field) => answer.field(field)),
        names: declared,
        hasPrototypeName: declared.some((name) => name === '__proto__'),
        params: answer.names(header[Section.Params]!, header[Section.Params + 1]!),
        pairs: answer.keptPairs(),
        searchErrors: answer.errors(Section.SearchErrors),
        text: answer.text,
      }
      const handle = isKept ? this.store(out + 4 * header[Section.Program]!, header[Section.Program + 1]!, text, header[1]!) : undefined
      return { wordBound, textBound, facts, handle }
    })
    if (handle && (wordBound > this.wordBound || textBound > this.textBound)) {
      this.wordBound = Math.max(this.wordBound, wordBound)
      this.textBound = Math.max(this.textBound, textBound)
      this.resize(this.capacity)
    }
    return { facts, handle }
  }

  /** Parses a URL, or a template, into the nodes that `read` finds in the answer. */
  tree<Result>(input: string, mode: ParseMode, read: (answer: Answer) => Result): Result {
    this.put(input)
    return mode === 'url'
      ? this.apart(input, Room.TreeWords, Room.Text, (...buffers) =>
        this.exports.ua_tree(this.input, this.capacity, this.written, input.length, ...buffers), read)
      : this.apart(input, Room.TreeWords, Room.CompileText, (...buffers) =>
        this.exports.ua_compile(this.input, this.capacity, this.written, input.length, 1, ...buffers), read)
  }

  /** A text without its escapes, or as it is when one is malformed. */
  unescaped(text: string): string {
    this.put(text)
    return this.decode(this.text, this.text + this.exports.ua_decode(this.input, this.written, this.text, this.textBytes))
  }

  release({ pointer, words, bytes }: Handle): void {
    this.exports.blood_free(pointer, words * 4 + bytes)
    this.held -= words * 4 + bytes
  }

  save(input: string, mode: ParseMode | undefined, base: Uint8Array = new Uint8Array()): Uint8Array {
    const source = encoder.encode(input)
    return this.lend([source, base], (text, textLength, bytes, bytesLength) =>
      this.collect(Uint8Array, this.room(Room.Save, source.length + base.length), (out, room) =>
        this.exports.ua_save(text!, textLength!, mode ? modes[mode] : 0, bytes!, bytesLength!, out, room)))
  }

  /** Positions of what a buffer holds, or `undefined` when it ends too soon. */
  load(bytes: Uint8Array): LoadedBuffer | undefined {
    const words = this.lend([bytes], (...slices) =>
      this.collect(Uint32Array, this.room(Room.Load, bytes.length), (out, length) => this.exports.ua_load(...slices, out, length)))
    if (words.length === 0) return undefined
    const mode = words[2]
    return {
      input: [words[0]!, words[1]!],
      mode: mode === modes.url ? 'url' : mode === modes.template ? 'template' : undefined,
      base: words[4] === 0 ? undefined : [words[3]!, words[4]!],
    }
  }

  /** The nodes and the input as a colored table. */
  table(records: Int32Array, input: string): string {
    return narrow(this.lend([records, widen(input), new Uint32Array(records.length / NODE_WORDS)], (...slices) =>
      this.collect(Uint16Array, 1024, (out, length) => this.exports.ua_table(...slices, out, length))))
  }

  /** Text of errors; colored and with the place in `input` when it is given. */
  print(errors: ErrorFields[], input?: string): string {
    const records = new Uint32Array(errors.flatMap(([code, message, start, end]) => [code.length, message.length, start, end]))
    const texts = widen(errors.map(([code, message]) => code + message).join(''))
    return narrow(this.lend([records, texts, widen(input ?? '')], (...slices) =>
      this.collect(Uint16Array, 1024, (out, length) => this.exports.ua_errors(...slices, input === undefined ? 0 : 1, out, length))))
  }

  /** Copies a text into the input buffer as UTF-8. */
  private put(input: string): void {
    const units = input.length
    if (units <= SHORT_TEXT) {
      const { inputView } = this
      let index = 0
      for (; index < units; index++) {
        const code = input.charCodeAt(index)
        if (code > 127) break
        inputView[index] = code
      }
      if (index === units) {
        this.written = units
        return
      }
    }
    if (units >= FAST_WRITE && units <= fastWriteEnd && 3 * units <= this.capacity) {
      this.written = this.buffer!.utf8Write(input, this.input, this.capacity)
      return
    }
    let { read, written } = encoder.encodeInto(input, this.inputView)
    for (let capacity = units; read < units; capacity = 3 * units) {
      if (capacity > this.capacity) this.resize(capacity)
      ;({ read, written } = encoder.encodeInto(input, this.inputView))
    }
    this.written = written
  }

  /** Runs a call that may need larger buffers than those of the requests: with those when they suffice, else with buffers freed after `read`. */
  private apart<Result>(
    input: string,
    wordRoom: number,
    textRoom: number,
    call: (...buffers: number[]) => number,
    read: (answer: Answer, out: number, text: number) => Result
  ): Result {
    const { exports } = this
    const words = this.room(wordRoom, this.written)
    const bytes = this.room(textRoom, this.written)
    if (words <= this.words && bytes <= this.textBytes) {
      this.serial = NO_ANSWER
      const flags = call(this.out, this.words, this.text, this.textBytes)
      this.refresh()
      this.fill(this.answer, flags, input, this.text)
      return read(this.answer, this.out, this.text)
    }
    const out = this.allocate(words * 4)
    const text = this.allocate(bytes)
    exports.ua_open(out, words, this.secret)
    const flags = call(out, words, text, bytes)
    this.refresh()
    const answer = new Answer(new Int32Array(this.memory.buffer, out, words), new Float64Array())
    this.fill(answer, flags, input, text)
    const result = read(answer, out, text)
    exports.blood_free(out, words * 4)
    exports.blood_free(text, bytes)
    return result
  }

  /** Makes the live answer the one just written. */
  private keep(flags: number, input: string, template: number, want: number): void {
    this.serial = ++count
    this.template = template
    this.want = want
    this.fill(this.answer, flags, input, this.text)
  }

  private fill(answer: Answer, flags: number, input: string, text: number): void {
    const bytes = answer.words[1]!
    answer.flags = flags
    answer.input = this.written === input.length ? input : input.toWellFormed()
    answer.text = bytes === 0 ? '' : (flags & Flag.Narrow) !== 0 ? this.buffer!.latin1Slice(text, text + bytes) : this.decode(text, text + bytes)
  }

  /** A text that the engine wrote, which is always well-formed UTF-8. */
  private decode(from: number, to: number): string {
    return NARROW !== 0 ? this.buffer!.utf8Slice(from, to) : decoder.decode(this.memory.subarray(from, to))
  }

  /** Copies a program and its text into one block that stays. */
  private store(program: number, words: number, text: number, bytes: number): Handle {
    const size = words * 4 + bytes
    const pointer = this.allocate(size)
    this.memory.copyWithin(pointer, program, program + words * 4)
    this.memory.copyWithin(pointer + words * 4, text, text + bytes)
    this.held += size
    return { engine: this.id, pointer, words, bytes }
  }

  /** Replaces the buffers of the requests. The engine knows the sizes. */
  private resize(capacity: number): void {
    const { exports } = this
    if (this.input !== 0) {
      exports.blood_free(this.input, this.capacity)
      exports.blood_free(this.out, this.words * 4)
      exports.blood_free(this.text, this.textBytes)
    }
    const words = this.room(Room.Words, capacity, this.wordBound)
    this.textBytes = this.room(Room.Text, capacity, this.textBound)
    // The memory may grow meanwhile, and `map` cannot make views of sizes that are not allocated yet.
    this.capacity = this.words = 0
    this.input = this.allocate(capacity)
    this.out = this.allocate(words * 4)
    this.text = this.allocate(this.textBytes)
    this.capacity = capacity
    this.words = words
    exports.ua_open(this.out, this.words, this.secret)
    this.serial = NO_ANSWER
    this.map()
  }

  /** Size that the engine gives to a buffer. */
  private room(kind: number, bytes: number, bound = 0): number {
    return this.exports.ua_room(kind, bytes, bound) >>> 0
  }

  private allocate(bytes: number): number {
    const pointer = bytes > 0x7fffffff ? 0 : this.exports.blood_alloc(bytes, 16) >>> 0
    if (pointer === 0) throw new RangeError(`No memory for ${bytes} bytes`)
    this.refresh()
    return pointer
  }

  /** Memory that grew has another buffer, and the views of the old one are empty. */
  private refresh(): void {
    if (this.memory.buffer !== this.exports.memory.buffer) this.map()
  }

  private map(): void {
    const { buffer } = this.exports.memory
    this.memory = new Uint8Array(buffer)
    this.buffer = NodeBuffer?.from(buffer)
    this.inputView = new Uint8Array(buffer, this.input, this.capacity)
    this.answer.words = new Int32Array(buffer, this.out, this.words)
    this.answer.numbers = new Float64Array(buffer, this.out, this.words >> 1)
  }

  /** Runs a call with copies of `data`, each given as pointer and length. */
  private lend<Result>(data: Numbers[], call: (...slices: number[]) => Result): Result {
    const slices = data.flatMap((numbers) => {
      const bytes = Math.max(1, numbers.byteLength)
      const pointer = this.allocate(bytes)
      this.memory.set(new Uint8Array(numbers.buffer, numbers.byteOffset, numbers.byteLength), pointer)
      this.lent.push(pointer, bytes)
      return [pointer, numbers.length]
    })
    const result = call(...slices)
    for (let index = 0; index < this.lent.length; index += 2) this.exports.blood_free(this.lent[index]!, this.lent[index + 1]!)
    this.lent = []
    return result
  }

  /** Runs a call that returns the size it needs, again when `length` was too small, and copies its output. */
  private collect<Output extends Numbers>(
    Type: { new(buffer: ArrayBufferLike, offset: number, length: number): Output; BYTES_PER_ELEMENT: number },
    length: number,
    call: (out: number, length: number) => number
  ): Output {
    const size = length * Type.BYTES_PER_ELEMENT
    const pointer = this.allocate(size)
    const needed = call(pointer, length) >>> 0
    this.refresh()
    const output = needed > length ? undefined : new Type(this.memory.buffer, pointer, needed).slice() as Output
    this.exports.blood_free(pointer, size)
    return output ?? this.collect(Type, needed, call)
  }
}

/** Frees a compiled template when nothing holds it, if its instance still runs. */
const handles = new FinalizationRegistry<Handle>((handle) => {
  if (engine?.id !== handle.engine) return
  try {
    engine.release(handle)
  } catch (error) {
    recover(error)
  }
})

/** A template that was parsed once. */
export class Template {
  readonly id = ++count
  /** Everything its requests were asked for, so that one crossing answers the next one. */
  want = 0
  readonly facts: TemplateFacts
  private handle: Handle | undefined

  constructor(readonly input: string) {
    this.facts = this.compile()
  }

  /** The program in the running engine: compiled again when that is another instance. */
  current(): Handle {
    if (this.handle?.engine !== engine?.id) this.compile()
    return this.handle!
  }

  private compile(): TemplateFacts {
    if (ready().held > HANDLE_BYTES) restart()
    const { facts, handle } = guard((current) => current.compile(this.input, true))
    this.handle = handle!
    handles.register(this, { ...handle! })
    return facts
  }
}

/** Parses a template without keeping it for requests. */
export function readTemplate(input: string): TemplateFacts {
  return guard((current) => current.compile(input, false).facts)
}

/** Reads a URL against a template, or the last answer when it is the same request. */
export function request(template: Template, input: string, want: number, holder: Holder): Answer {
  const last = ready()
  if (holder.serial === last.serial && last.template === template.id && (last.want & want) === want) return last.answer
  template.want |= want
  const handle = template.current()
  const current = ready()
  try {
    current.request(template, handle, input, template.want)
  } catch (error) {
    throw recover(error)
  }
  holder.serial = current.serial
  return current.answer
}

/** Reads a URL without a template, or the last answer when it is the same one. The fragment costs little, so it is always read. */
export function read(input: string, want: number, holder: Holder): Answer {
  const current = ready()
  if (holder.serial === current.serial && current.template === 0 && (current.want & want) === want) return current.answer
  try {
    current.read(input, want | Want.Fragment)
  } catch (error) {
    throw recover(error)
  }
  holder.serial = current.serial
  return current.answer
}

/**
 * Runs one engine call. The instance is shared by the whole process, and a trap leaves its memory in an
 * unknown state, so it is replaced before the error reaches the caller: the next call works.
 *
 * @throws {Error} When the engine is not ready, or with the trap as `cause` when it trapped.
 */
export function guard<Result>(call: (current: Engine) => Result): Result {
  const current = ready()
  try {
    return call(current)
  } catch (error) {
    throw recover(error)
  }
}

/** Memory of the running engine, for the tests of a restart. */
export function engineMemory(): WebAssembly.Memory {
  return ready().exports.memory
}

/** Starts the engine at import. A failure is kept for the first call, where it can be read. */
export function start(read: () => Uint8Array<ArrayBuffer>): void {
  try {
    const module = new WebAssembly.Module(read())
    adopt(module, new WebAssembly.Instance(module))
  } catch (error) {
    failure = error
  }
}

/** Starts the engine from a location, a response, bytes or a module, unless it runs already. */
export async function load(input: WasmInput): Promise<boolean> {
  if (isWasmAvailable) return true
  const isLocation = typeof input === 'string' || input instanceof URL || (typeof Request === 'function' && input instanceof Request)
  const source = await (isLocation ? fetch(input as string) : input)
  const result = await instantiate(source as Response | BufferSource | WebAssembly.Module)
  if (!isWasmAvailable) {
    if (result instanceof WebAssembly.Instance) adopt(source as WebAssembly.Module, result)
    else adopt(result.module, result.instance)
  }
  return true
}

/** Only a response with the type of WebAssembly can be compiled while it arrives. */
async function instantiate(source: Response | BufferSource | WebAssembly.Module): Promise<WebAssembly.WebAssemblyInstantiatedSource | WebAssembly.Instance> {
  if (typeof Response !== 'function' || !(source instanceof Response)) return WebAssembly.instantiate(source as BufferSource)
  if (!source.ok) throw new TypeError(`url-ast: the engine could not be fetched (HTTP ${source.status})`)
  return source.headers.get('Content-Type') === 'application/wasm' && typeof WebAssembly.instantiateStreaming === 'function'
    ? WebAssembly.instantiateStreaming(source)
    : WebAssembly.instantiate(await source.arrayBuffer())
}

function adopt(module: WebAssembly.Module, instance: WebAssembly.Instance): void {
  engine = new Engine(instance.exports as unknown as EngineExports)
  compiled = module
  isWasmAvailable = true
}

function restart(): void {
  adopt(compiled, new WebAssembly.Instance(compiled))
}

/** The error to throw for `error`. A trap or exhausted memory replaces the instance. */
function recover(error: unknown): unknown {
  if (!(error instanceof WebAssembly.RuntimeError || error instanceof RangeError)) return error
  restart()
  return new Error('The url-ast engine failed on this input and was restarted.', { cause: error })
}

function ready(): Engine {
  if (engine !== undefined) return engine
  throw new Error('The url-ast engine is not ready. Call `await initWasm()` before the first parse; in a browser, pass it the address of `wasm_bg.wasm`.', { cause: failure })
}

/** The same text as a string that runtimes already know as a key: writing it to an object is faster. */
function intern(name: string): string {
  return Object.keys({ [name]: 0 })[0]!
}

/** Search parameters by name. The engine says whether a name comes for the first time (0), the second (1) or later (2). */
export function collect({ words, from, to, input, text }: Pairs): Map<string, string | string[]> {
  const params = new Map<string, string | string[]>()
  for (let at = from; at < to; at += 5) {
    const head = words[at]!
    const name = (head & 1 ? text : input).slice(words[at + 1], words[at + 2])
    const value = (head & 2 ? text : input).slice(words[at + 3], words[at + 4])
    const turn = head >> 2
    if (turn === 0) params.set(name, value)
    else if (turn === 1) params.set(name, [params.get(name) as string, value])
    else (params.get(name) as string[]).push(value)
  }
  return params
}

/** An object where `__proto__` is a common key: writing it to `{}` would replace the prototype instead. */
export function emptyRecord(): Record<string, Value> {
  return Object.create(null) as Record<string, Value>
}

/** Decodes the text of a buffer. */
export function decode(bytes: Uint8Array): string {
  return decoder.decode(bytes)
}

/** UTF-16 units of a text. */
function widen(text: string): Uint16Array {
  const units = new Uint16Array(text.length)
  for (let index = 0; index < text.length; index++) units[index] = text.charCodeAt(index)
  return units
}

/** A decoder would replace the halves of a surrogate pair that a color code separates. */
function narrow(units: Uint16Array): string {
  let text = ''
  for (let at = 0; at < units.length; at += 4096) text += String.fromCharCode(...units.subarray(at, at + 4096))
  return text
}
