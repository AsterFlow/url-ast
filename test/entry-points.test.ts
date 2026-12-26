import { describe, expect, it } from 'bun:test'
import { Analyze, initWasm, isWasmAvailable, parseAndAnalyze } from '../src'

const root = `${import.meta.dir}/..`

/** Runs a program in a process where no engine started yet. */
function run(program: string) {
  const { stdout, stderr } = Bun.spawnSync(['bun', '-e', program], { cwd: root })
  expect(stderr.toString()).toBe('')
  return JSON.parse(stdout.toString())
}

describe('Entry points', () => {
  it('parseAndAnalyze reads a template, and a URL against it', () => {
    const template = parseAndAnalyze('/users/:id.number')
    expect(template.getParams()).toEqual(['id'])
    expect(parseAndAnalyze('/users/42', template).getParams()).toEqual({ id: 42 })
  })

  it('initWasm resolves when the engine is already running', async () => {
    expect(await initWasm()).toBe(true)
    expect(await initWasm(new Uint8Array())).toBe(true)
    expect(isWasmAvailable).toBe(true)
    expect(new Analyze('/a').getPathname()).toBe('/a')
  })

  it.each([
    ['bytes', 'await file.bytes()'],
    ['a module', 'new WebAssembly.Module(await file.bytes())'],
    ['a response', 'new Response(await file.bytes(), { headers: { "Content-Type": "application/wasm" } })'],
    ['a response of another type', 'Promise.resolve(new Response(await file.bytes()))'],
    ['a URL', 'Bun.pathToFileURL(file.name)'],
    ['nothing', 'undefined'],
  ])('the browser entry starts with initWasm and %s', (_, source) => {
    expect(run(`
      const url = await import('./src/browser')
      const file = Bun.file('./dist/wasm/wasm_bg.wasm')
      const before = url.isWasmAvailable
      let refused
      try { new url.Analyze('/a').getPathname() } catch (error) { refused = error.message }
      const started = await Promise.all([url.initWasm(${source}), url.initWasm(${source})])
      console.log(JSON.stringify([before, refused, started, url.isWasmAvailable, new url.Analyze('/a').getPathname()]))
    `)).toEqual([false, 'The url-ast engine is not ready. Call `await initWasm()` before the first parse; in a browser, pass it the address of `wasm_bg.wasm`.', [true, true], true, '/a'])
  })

  it('asks for initWasm() while the engine is not ready, with the failure at import as the cause', () => {
    expect(run(`
      const { Module } = WebAssembly
      WebAssembly.Module = class { constructor() { throw new Error('no synchronous compilation') } }
      const url = await import('./src')
      WebAssembly.Module = Module
      let refused
      try { new url.Analyze('/a').getPathname() } catch (error) { refused = [error.message, error.cause.message] }
      console.log(JSON.stringify([refused, await url.initWasm(), new url.Analyze('/a').getPathname()]))
    `)).toEqual([['The url-ast engine is not ready. Call `await initWasm()` before the first parse; in a browser, pass it the address of `wasm_bg.wasm`.', 'no synchronous compilation'], true, '/a'])
  })
})
