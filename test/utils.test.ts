import { expect, describe, it } from 'bun:test'
import { Analyze, AST, ErrorLog, Node } from '../src'

const template = new Analyze('/:value')
const decode = (text: string) => new Analyze(`/${text}`, template).getParams().value
const stripAnsi = (text: string) => Bun.stripANSI(text)

describe('Decoding of escapes', () => {
  it('should keep the text of invalid hex characters', () => {
    expect(decode('%ZZ')).toBe('%ZZ')
  })

  it('should decode 2-byte UTF-8 sequences', () => {
    expect(decode('%C2%A2')).toBe('¢')
  })

  it('should decode 3-byte UTF-8 sequences', () => {
    expect(decode('%E2%82%AC')).toBe('€')
  })

  it('should decode 4-byte UTF-8 sequences', () => {
    expect(decode('%F0%90%8D%88')).toBe('𐍈')
  })

  it('should keep the text of invalid UTF-8 sequences', () => {
    // Invalid start byte
    expect(decode('%FF')).toBe('%FF')
    // Incomplete sequence
    expect(decode('%C2')).toBe('%C2')
  })

  it('should keep the text when a sequence is interrupted', () => {
    // %C2 followed by something not %
    expect(decode('%C2abc')).toBe('%C2abc')
  })
})

describe('Text for a terminal', () => {
  it('should color an error only when the input is given', () => {
    const error = new ErrorLog('E_TEST', 'wrong', 1, 3)
    expect(error.toString()).toBe('ErrorLog [E_TEST]: wrong')
    expect(error.toString('/ab')).toBe('\x1b[31mError [E_TEST] at col 1: wrong\n/ab\n ^^\x1b[0m')
  })

  it('should align the columns of a table without counting the colors', () => {
    const [table] = stripAnsi(new AST('/a-much-longer-segment/b').toString()).split('\n\n')
    expect(new Set(table!.split('\n').map((line) => line.length)).size).toBe(1)
  })

  it('should show "-" for a node that is not optional', () => {
    expect(stripAnsi(new AST('/a').toString())).toContain('-')
  })

  it('should print nodes with unknown expressions', () => {
    const printed = stripAnsi(new AST('abc', { nodes: [new Node(0, 999 as never, 0, 3)] }).toString())
    expect(printed).toContain('Unknown')
    expect(printed).toEndWith('Path: abc')
  })
})
