import { build } from 'bun'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { constants, deflateRawSync } from 'node:zlib'

const root = join(import.meta.dir, '..')

/** The engine as the text that the Node entries share: DEFLATE, which `src/inflate.ts` also reads, in base64. */
export function encodeEngine(engine: Uint8Array): string {
  return deflateRawSync(engine, { level: constants.Z_BEST_COMPRESSION, memLevel: 9 }).toString('base64')
}

/**
 * Builds the Node entries, `mjs/index.js` and `cjs/index.js`, and `cjs/engine.js`, the engine that both load.
 *
 * The engine file only sets a global, because that is valid in CommonJS and in an ES module: a bundler follows the
 * static `import` or `require` of it without having to convert one format into the other.
 */
export async function bundleNodeEntries(outdir: string): Promise<void> {
  const engine = await readFile(join(root, 'dist/wasm/wasm_bg.wasm'))
  // Two versions of the package in one process must not read the engine of each other.
  const key = JSON.stringify(`url-ast.engine.${createHash('sha256').update(engine).digest('hex').slice(0, 16)}`)

  for (const format of ['cjs', 'esm'] as const) {
    const { success } = await build({
      entrypoints: [join(root, 'src/index.ts')],
      outdir: join(outdir, format === 'cjs' ? 'cjs' : 'mjs'),
      format,
      target: 'node',
      minify: true,
      banner: format === 'cjs' ? 'require("./engine.js");' : 'import "../cjs/engine.js";',
      define: { URL_AST_ENGINE: key },
    })
    if (!success) throw new Error(`The ${format} bundle failed`)
  }

  await mkdir(join(outdir, 'cjs'), { recursive: true })
  await writeFile(join(outdir, 'cjs/engine.js'), `globalThis[Symbol.for(${key})]=${JSON.stringify(encodeEngine(engine))};\n`)
}
