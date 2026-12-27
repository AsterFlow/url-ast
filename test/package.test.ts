import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bundleNodeEntries, encodeEngine } from '../scripts/bundle'
import { inflate } from '../src/inflate'

const root = join(import.meta.dir, '..')
const program = 'console.log(JSON.stringify(new Analyze(\'/users/5\', new Analyze(\'/users/:id.number\')).getParams()))'

// `bun run build` writes the declarations; `bun run build:wasm` does not.
const isBuilt = await Bun.file(join(root, 'dist/cjs/index.d.ts')).exists()

let project: string

function node(file: string) {
  const { stdout, stderr } = Bun.spawnSync(['node', file])
  return { stdout: stdout.toString().trim(), stderr: stderr.toString() }
}

/** A project that installed the package, with nothing but the Node entries and their engine inside. */
beforeAll(async () => {
  project = await mkdtemp(join(tmpdir(), 'url-ast-'))
  const installed = join(project, 'node_modules/url-ast')
  await bundleNodeEntries(join(installed, 'dist'))
  await writeFile(join(installed, 'dist/cjs/package.json'), '{"type":"commonjs"}')
  await cp(join(root, 'package.json'), join(installed, 'package.json'))
  await writeFile(join(project, 'app.mjs'), `import { Analyze } from 'url-ast'\n${program}`)
  await writeFile(join(project, 'app.cjs'), `const { Analyze } = require('url-ast')\n${program}`)
})

afterAll(() => rm(project, { recursive: true }))

describe('The Node entry', () => {
  it.each(['app.mjs', 'app.cjs'])('runs %s without `wasm_bg.wasm`', (file) => {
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

  it('loads both entries in one process', async () => {
    const file = join(project, 'both.mjs')
    await writeFile(file, `import { createRequire } from 'node:module'\nimport { Analyze } from 'url-ast'\n${program}\n` +
      `{ const { Analyze } = createRequire(import.meta.url)('url-ast')\n${program} }`)
    expect(node(file)).toEqual({ stdout: '{"id":5}\n{"id":5}', stderr: '' })
  })

  // An ES module has no `require`, and Node before 20.16 and 22.3 has no `process.getBuiltinModule`.
  it.each(['app.mjs', 'app.cjs'])('runs %s bundled as ESM in a Node that cannot give `node:zlib`', async (file) => {
    const { success, outputs } = await Bun.build({ entrypoints: [join(project, file)], target: 'node', format: 'esm' })
    expect(success).toBe(true)
    const source = await outputs[0]!.text()
    expect(source).not.toMatch(/(?:from|import|require\()\s*["'](?:node:)?zlib["']/)

    const outfile = join(project, `old-${file}.mjs`)
    await writeFile(outfile, source)
    await writeFile(join(project, `start-${file}.mjs`), `delete process.getBuiltinModule\nawait import(${JSON.stringify(outfile)})`)
    expect(node(join(project, `start-${file}.mjs`))).toEqual({ stdout: '{"id":5}', stderr: '' })
  })

  it('decompresses the engine to the same bytes without `node:zlib`', async () => {
    const engine = await readFile(join(root, 'dist/wasm/wasm_bg.wasm'))
    expect(Buffer.from(inflate(Buffer.from(encodeEngine(engine), 'base64'))).equals(engine)).toBe(true)
  })

  it('keeps a failure at import for the first call', async () => {
    const file = join(project, 'blocked.mjs')
    await writeFile(file, 'WebAssembly.Module = class { constructor() { throw new Error(\'blocked\') } }\n' +
      'const { Analyze, isWasmAvailable } = await import(\'url-ast\')\n' +
      'try { new Analyze(\'/a\').getPathname() } catch (error) { console.log(isWasmAvailable, error.message, error.cause.message) }')
    expect(node(file).stdout).toBe('false The url-ast engine is not ready. Call `await initWasm()` before the first parse; in a browser, pass it the address of `wasm_bg.wasm`. blocked')
  })
})

describe.skipIf(!isBuilt)('The published files', () => {
  it('have the engine once for both Node entries, compressed, and once as the file', async () => {
    const engine = await readFile(join(root, 'dist/wasm/wasm_bg.wasm'))
    const files = await Array.fromAsync(new Bun.Glob('**/*').scan(join(root, 'dist')))
    const contents = await Promise.all(files.map(async (file) => ({ file, bytes: await readFile(join(root, 'dist', file)) })))
    /** The files with a copy, each one listed as many times as it has copies. */
    const copies = (part: string) => contents
      .flatMap(({ file, bytes }) => Array<string>(bytes.toString('latin1').split(part).length - 1).fill(file))
      .sort()

    expect(copies(encodeEngine(engine))).toEqual(['cjs/engine.js'])
    expect(copies(engine.toString('latin1'))).toEqual(['wasm/wasm_bg.wasm'])
    // The start of the engine as plain base64, the text of 6.0.2.
    expect(copies(engine.subarray(0, 300).toString('base64'))).toEqual([])
  })

  it('have the type declarations once', async () => {
    expect(await readFile(join(root, 'dist/types/index.d.ts'), 'utf8')).toBe('export * from \'../cjs/index.js\'\n')
  })
})

describe.skipIf(!isBuilt)('The published declarations', () => {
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
