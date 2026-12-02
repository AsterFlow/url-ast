import { describe, expect, it } from 'bun:test'
import { Analyze, initWasm, isWasmAvailable, parseAndAnalyze } from '../src'
import { setWasmAvailable, setWasmFailure } from '../src/wasmState'

describe('Entry points', () => {
  it('parseAndAnalyze reads a template, and a URL against it', () => {
    const template = parseAndAnalyze('/users/:id.number')
    expect(template.getParams()).toEqual(['id'])
    expect(parseAndAnalyze('/users/42', template).getParams()).toEqual({ id: 42 })
  })

  it('initWasm resolves when the engine is already running', async () => {
    expect(await initWasm()).toBe(true)
    setWasmAvailable(false)
    expect(await initWasm(new Uint8Array())).toBe(true)
    expect(isWasmAvailable).toBe(true)
    expect(new Analyze('/a').getPathname()).toBe('/a')
  })

  it('asks for initWasm() while the engine is not ready, with the failure at import as the cause', () => {
    const failure = new Error('no synchronous compilation')
    setWasmAvailable(false)
    setWasmFailure(failure)
    try {
      expect(() => new Analyze('/a').getPathname()).toThrow('Call `await initWasm()` before the first parse.')
      expect(() => new Analyze('/a').getPathname()).toThrow(expect.objectContaining({ cause: failure }))
    } finally {
      setWasmAvailable(true)
      setWasmFailure(undefined)
    }
  })
})
