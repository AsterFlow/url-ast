import { build, gzipSync, spawn } from 'bun'
import { generateDtsBundle } from 'dts-bundle-generator'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { bundleNodeEntries } from './scripts/bundle'

async function cleanDistDirectory(directoryPath: string): Promise<void> {
  if (existsSync(directoryPath)) {
    await rm(directoryPath, { recursive: true })
  }
}

/** Builds the engine into `dist/wasm`. Must run after the dist clean and before the bundles that embed it. */
async function buildWasm(): Promise<void> {
  const proc = spawn(['bash', 'scripts/build-wasm.sh'], {
    stdout: 'inherit',
    stderr: 'inherit',
  })
  const exitCode = await proc.exited
  if (exitCode !== 0) {
    throw new Error(`WASM build failed (exit code ${exitCode})`)
  }
}

/**
 * Makes the default engine location of the browser bundle the shared binary in `dist/wasm`.
 *
 * Bundlers (webpack/Turbopack) resolve `new URL(..., import.meta.url)` statically relative to the
 * bundle, while the sources name the file relative to `src/`.
 */
async function pointBrowserBundleAtSharedWasm(bundlePath: string): Promise<void> {
  const source = await readFile(bundlePath, 'utf-8')
  const pattern = /new URL\((["'`])[^"'`]*wasm_bg\.wasm\1,\s*import\.meta\.url\)/g

  if (!pattern.test(source)) {
    throw new Error('dist/browser/browser.js has no `new URL(\'...wasm_bg.wasm\', import.meta.url)` to point at dist/wasm.')
  }

  await writeFile(bundlePath, source.replace(pattern, 'new URL($1../wasm/wasm_bg.wasm$1, import.meta.url)'))
}

async function writePackageJson(directoryPath: string, moduleType: 'commonjs' | 'module'): Promise<void> {
  const packageJsonPath = join(directoryPath, 'package.json')
  const packageJsonContent = JSON.stringify({ type: moduleType }, null, 2)

  await writeFile(packageJsonPath, packageJsonContent)
}

async function generateTypes(sourceFilePath: string, outputDirectory: string): Promise<void> {
  const declarationPath = join(outputDirectory, 'index.d.ts')
  const declarationCodeArray = generateDtsBundle([{
    filePath: sourceFilePath,
    output: {
      sortNodes: true,
      exportReferencedTypes: false,
      inlineDeclareExternals: true,
      inlineDeclareGlobals: true
    }
  }])

  await mkdir(dirname(declarationPath), { recursive: true })
  await writeFile(declarationPath, declarationCodeArray.join('\n'), { encoding: 'utf-8' })
}

(async () => {
  const currentWorkingDirectory = process.cwd()
  await cleanDistDirectory('dist')

  // 1. Build the engine into dist/wasm.
  await buildWasm()

  // 2. Bundle the TypeScript bridge into ESM, CJS and type declarations.
  await bundleNodeEntries('dist')

  // Browser/edge ESM bundle: no `node:fs`, engine initialised via async `initWasm`.
  await build({
    entrypoints: ['src/browser.ts'],
    outdir: 'dist/browser',
    format: 'esm',
    target: 'browser',
    minify: true,
  })

  await writePackageJson('dist/cjs', 'commonjs')
  await writePackageJson('dist/mjs', 'module')
  await writePackageJson('dist/browser', 'module')

  await pointBrowserBundleAtSharedWasm(join(currentWorkingDirectory, 'dist/browser/browser.js'))

  await generateTypes(join(currentWorkingDirectory, 'src/index.ts'), join(currentWorkingDirectory, 'dist/cjs'))
  // TypeScript reads a declaration file with the module format of the nearest package.json, so
  // `require` needs the declarations next to the CommonJS build. An ES module can read them from there,
  // but CommonJS cannot read those of an ES module.
  await mkdir('dist/types')
  await writeFile('dist/types/index.d.ts', 'export * from \'../cjs/index.js\'\n')

  const esmFilePath = join(currentWorkingDirectory, 'dist/mjs/index.js')
  if (existsSync(esmFilePath)) {
    const fileBuffer = await readFile(esmFilePath)
    const gzippedBytes = gzipSync(fileBuffer)

    const toKB = (bytesSize: number) => (bytesSize / 1024).toFixed(2) + ' KB'

    console.log(JSON.stringify({
      uncompressedSize: toKB(fileBuffer.length),
      compressedSize: toKB(gzippedBytes.length)
    }))
  }
})()