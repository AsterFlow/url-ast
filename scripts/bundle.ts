import { build } from 'bun'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const root = join(import.meta.dir, '..')

/**
 * Builds the Node entry with the engine inside, so that it has no file to look for at run time and can
 * be bundled again by an application.
 */
export async function bundleNodeEntry(format: 'cjs' | 'esm', outdir: string): Promise<void> {
  const engine = await readFile(join(root, 'dist/wasm/wasm_bg.wasm'))

  await build({
    entrypoints: [join(root, 'src/index.ts')],
    outdir,
    format,
    target: 'node',
    minify: true,
    sourcemap: 'linked',
    define: { URL_AST_ENGINE: JSON.stringify(engine.toString('base64')) },
  })
}
