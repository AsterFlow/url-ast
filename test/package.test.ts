import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bundleNodeEntry } from '../scripts/bundle'

const root = join(import.meta.dir, '..')
const program = 'console.log(JSON.stringify(new Analyze(\'/users/5\', new Analyze(\'/users/:id.number\')).getParams()))'

let project: string

function node(file: string) {
  const { stdout, stderr } = Bun.spawnSync(['node', file])
  return { stdout: stdout.toString().trim(), stderr: stderr.toString() }
}

/** A project that installed the package, with nothing but the Node entry inside. */
beforeAll(async () => {
  project = await mkdtemp(join(tmpdir(), 'url-ast-'))
  const installed = join(project, 'node_modules/url-ast')
  await bundleNodeEntry('esm', join(installed, 'dist/mjs'))
  await bundleNodeEntry('cjs', join(installed, 'dist/cjs'))
  await writeFile(join(installed, 'dist/cjs/package.json'), '{"type":"commonjs"}')
  await cp(join(root, 'package.json'), join(installed, 'package.json'))
  await writeFile(join(project, 'app.mjs'), `import { Analyze } from 'url-ast'\n${program}`)
  await writeFile(join(project, 'app.cjs'), `const { Analyze } = require('url-ast')\n${program}`)
})

afterAll(() => rm(project, { recursive: true }))

describe('The Node entry', () => {
  it.each(['app.mjs', 'app.cjs'])('runs %s without any other file of the package', (file) => {
    expect(node(join(project, file))).toEqual({ stdout: '{"id":5}', stderr: '' })
  })

  it.each([['app.mjs', 'esm', 'mjs'], ['app.cjs', 'cjs', 'cjs']] as const)('runs %s bundled into one file', async (file, format, extension) => {
    const outdir = join(project, 'bundled')
    const { success } = await Bun.build({ entrypoints: [join(project, file)], outdir, target: 'node', format, naming: `app.${extension}` })
    expect(success).toBe(true)

    const alone = await mkdtemp(join(tmpdir(), 'url-ast-bundle-'))
    try {
      await cp(join(outdir, `app.${extension}`), join(alone, `app.${extension}`))
      expect(node(join(alone, `app.${extension}`))).toEqual({ stdout: '{"id":5}', stderr: '' })
    } finally {
      await rm(alone, { recursive: true })
    }
  })

  it('keeps a failure at import for the first call', async () => {
    const file = join(project, 'blocked.mjs')
    await writeFile(file, 'WebAssembly.Module = class { constructor() { throw new Error(\'blocked\') } }\n' +
      'const { Analyze, isWasmAvailable } = await import(\'url-ast\')\n' +
      'try { new Analyze(\'/a\').getPathname() } catch (error) { console.log(isWasmAvailable, error.message, error.cause.message) }')
    expect(node(file).stdout).toBe('false The url-ast engine is not ready. Call `await initWasm()` before the first parse; in a browser, pass it the address of `wasm_bg.wasm`. blocked')
  })
})

// `bun run build` writes the declarations; `bun run build:wasm` does not.
describe.skipIf(!await Bun.file(join(root, 'dist/cjs/index.d.ts')).exists())('The published declarations', () => {
  beforeAll(async () => {
    const dist = join(project, 'node_modules/url-ast/dist')
    await mkdir(join(dist, 'types'), { recursive: true })
    await cp(join(root, 'dist/types/index.d.ts'), join(dist, 'types/index.d.ts'))
    await cp(join(root, 'dist/cjs/index.d.ts'), join(dist, 'cjs/index.d.ts'))
    const typed = 'import { Analyze, initWasm } from \'url-ast\'\n' +
      'export const id: number = new Analyze(\'/users/5\', new Analyze(\'/users/:id.number\')).getParams().id\n' +
      'export const ready: Promise<boolean> = initWasm(new Uint8Array())\n'
    await writeFile(join(project, 'module.mts'), typed)
    await writeFile(join(project, 'common.cts'), typed)
  })

  it.each(['node16', 'node18', 'nodenext'])('compile in ESM and CommonJS with module %s and without the DOM types', (module) => {
    const { stdout } = Bun.spawnSync([
      join(root, 'node_modules/.bin/tsc'), '--noEmit', '--strict', '--module', module, '--target', 'es2022', '--lib', 'es2022',
      join(project, 'module.mts'), join(project, 'common.cts')
    ], { cwd: project })
    expect(stdout.toString()).toBe('')
  }, 30_000)
})
