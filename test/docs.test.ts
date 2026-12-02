import { expect, test } from 'bun:test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const root = join(import.meta.dir, '..')

/** The `ts` examples of a document. `console.log(...) // expected`, or a block of `// expected` lines. */
async function examples(path: string) {
  const text = await Bun.file(join(root, path)).text()
  return [...text.matchAll(/^```ts\n([\s\S]*?)^```/gm)].map((match) => match[1]!)
}

function expectedOutput(code: string): string[] {
  return code.split('\n').flatMap((line) => {
    const comment = line.match(/^\/\/ (.*)|console\.log\(.*\) \/\/ (.*)$/)
    return comment ? [(comment[1] ?? comment[2])!] : []
  })
}

const compact = (text: string) => text.replace(/\s+/g, ' ').replace(/, (?=[\]}])/g, ' ').replace(/(?<=\[) | (?=\])/g, '').trim()

test.each(['README.md', 'MIGRATION.md', 'docs/api.md'])('the examples of %s compile and print what they say', async (path) => {
  const directory = await mkdtemp(join(root, 'test/docs-'))
  try {
    const files = await examples(path)
    expect(files.length).toBeGreaterThan(0)
    for (const [index, code] of files.entries()) {
      const file = join(directory, `${index}.ts`)
      await writeFile(file, code.replaceAll('from \'url-ast\'', 'from \'../../src\''))
      const { stdout, stderr } = Bun.spawnSync(['bun', file], { env: { ...process.env, NO_COLOR: '1' } })
      expect(stderr.toString()).toBe('')
      const printed = compact(stdout.toString())
      expect(printed).toBe(compact(expectedOutput(code).map((line) => line.replace(/^"(.*)"$/, '$1')).join('\n')))
    }
    await writeFile(join(directory, 'tsconfig.json'), JSON.stringify({ extends: '../../tsconfig.json', include: ['*.ts'] }))
    const check = Bun.spawnSync(['bun', 'x', 'tsc', '-p', directory], { cwd: root })
    expect(check.stdout.toString()).toBe('')
  } finally {
    await rm(directory, { recursive: true })
  }
}, 60_000)
