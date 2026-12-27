/** The order in which DEFLATE stores the lengths of the codes that describe the other codes. */
const lengthOrder = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]

/** Base value and extra bits of each length code (257 to 285) and of each distance code. */
const lengthBase: number[] = [], lengthExtra: number[] = [], distanceBase: number[] = [], distanceExtra: number[] = []
for (let code = 0, base = 3; code < 28; base += 1 << lengthExtra[code++]!) {
  lengthExtra[code] = code < 8 ? 0 : (code >> 2) - 1
  lengthBase[code] = base
}
lengthBase[28] = 258
lengthExtra[28] = 0
for (let code = 0, base = 1; code < 30; base += 1 << distanceExtra[code++]!) {
  distanceExtra[code] = code < 4 ? 0 : (code >> 1) - 1
  distanceBase[code] = base
}

/**
 * Decompresses raw DEFLATE (RFC 1951) without `node:zlib`, for the places that cannot give it synchronously.
 *
 * It reads only the engine that `scripts/bundle.ts` compressed, which has only blocks with dynamic codes.
 */
export function inflate(input: Uint8Array): Uint8Array<ArrayBuffer> {
  const output: number[] = []
  let position = 0, held = 0, heldBits = 0

  const bits = (count: number): number => {
    while (heldBits < count) {
      if (position >= input.length) throw new Error('The compressed engine is incomplete')
      held |= input[position++]! << heldBits
      heldBits += 8
    }
    const value = held & (1 << count) - 1
    held >>>= count
    heldBits -= count
    return value
  }

  /** A reader of the canonical Huffman code that has these lengths. */
  const reader = (lengths: number[]): () => number => {
    const counts = Array<number>(16).fill(0), offsets = [0, 0], symbols: number[] = []
    for (const length of lengths) if (length) counts[length]!++
    for (let length = 1; length < 15; length++) offsets[length + 1] = offsets[length]! + counts[length]!
    lengths.forEach((length, symbol) => { if (length) symbols[offsets[length]!++] = symbol })
    return () => {
      for (let length = 1, code = 0, first = 0, index = 0; length < 16; length++) {
        code |= bits(1)
        const count = counts[length]!
        if (code - count < first) return symbols[index + code - first]!
        index += count
        first = first + count << 1
        code <<= 1
      }
      throw new Error('The compressed engine has an invalid code')
    }
  }

  for (let isLast = 0; !isLast;) {
    isLast = bits(1)
    if (bits(2) !== 2) throw new Error('The compressed engine has a block without dynamic codes')

    const literalCount = bits(5) + 257, distanceCount = bits(5) + 1, orderCount = bits(4) + 4
    const orderLengths = Array<number>(19).fill(0), lengths: number[] = []
    for (let index = 0; index < orderCount; index++) orderLengths[lengthOrder[index]!] = bits(3)
    const readLength = reader(orderLengths)
    while (lengths.length < literalCount + distanceCount) {
      const symbol = readLength()
      if (symbol < 16) {
        lengths.push(symbol)
        continue
      }
      const repeated = symbol === 16 ? lengths[lengths.length - 1]! : 0
      const times = symbol === 16 ? 3 + bits(2) : symbol === 17 ? 3 + bits(3) : 11 + bits(7)
      for (let index = 0; index < times; index++) lengths.push(repeated)
    }

    const readLiteral = reader(lengths.slice(0, literalCount)), readDistance = reader(lengths.slice(literalCount))
    for (let symbol = readLiteral(); symbol !== 256; symbol = readLiteral()) {
      if (symbol < 256) {
        output.push(symbol)
        continue
      }
      const length = lengthBase[symbol - 257]! + bits(lengthExtra[symbol - 257]!)
      const code = readDistance()
      const distance = distanceBase[code]! + bits(distanceExtra[code]!)
      for (let index = 0; index < length; index++) output.push(output[output.length - distance]!)
    }
  }
  return new Uint8Array(output)
}
