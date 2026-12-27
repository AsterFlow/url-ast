import { afterAll, beforeAll, expect, test } from 'bun:test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const root = join(import.meta.dir, '..')

/** Pages of the site with no complete `ts` example. Any other page must have one. */
const withoutExamples = ['playground.md', 'guide/browser.md', 'project/contribute.md', 'project/changelog.md']

const pages = [...new Bun.Glob('**/*.md').scanSync(join(root, 'docs'))]
  .filter((page) => !page.includes('node_modules/') && !withoutExamples.includes(page.replace('pt-BR/', '')))
  .sort()

/** Prints the calls written as `request.getParams() // expected`, so that their result is checked too. */
const printCalls = (code: string) => code.replace(/^(\w+\??\.get\w+\(\)) (?=\/\/ )/gm, 'console.log($1) ')

/** `console.log(...) // expected`, or a block of `// expected` lines. */
function expectedOutput(code: string): string {
  return code.split('\n').flatMap((line) => {
    const comment = line.match(/^\/\/ (.*)|console\.log\(.*\) \/\/ (.*)$/)
    return comment ? [(comment[1] ?? comment[2])!.replace(/^"(.*)"$/, '$1')] : []
  }).join('\n')
}

const compact = (text: string) => text.replace(/\s+/g, ' ').replace(/, (?=[\]}])/g, ' ').replace(/(?<=\[) | (?=\])/g, '').trim()

let directory: string
beforeAll(async () => {
  directory = await mkdtemp(join(root, 'test/docs-'))
})
afterAll(() => rm(directory, { recursive: true }))

test.each(['README.md', 'GUIDE.md', ...pages.map((page) => `docs/${page}`)])('the examples of %s print what they say', async (path) => {
  const text = await Bun.file(join(root, path)).text()
  const examples = [...text.matchAll(/^```ts\n([\s\S]*?)^```/gm)].map((match) => match[1]!)
  expect(examples.length).toBeGreaterThan(0)
  for (const [index, example] of examples.entries()) {
    const code = printCalls(example)
    const file = join(directory, `${path.replaceAll('/', '-')}-${index}.ts`)
    await writeFile(file, code.replaceAll('from \'url-ast\'', 'from \'../../src\''))
    const { stdout, stderr } = Bun.spawnSync(['bun', file], { env: { ...process.env, NO_COLOR: '1' } })
    expect(stderr.toString()).toBe('')
    expect(compact(stdout.toString())).toBe(compact(expectedOutput(code)))
  }
}, 60_000)

test('the examples compile', async () => {
  // `tsc --init` turns on exactOptionalPropertyTypes, so the examples must compile with it too.
  await writeFile(join(directory, 'tsconfig.json'), JSON.stringify({
    extends: '../../tsconfig.json',
    compilerOptions: { exactOptionalPropertyTypes: true },
    include: ['*.ts'],
  }))
  const check = Bun.spawnSync(['bun', 'x', 'tsc', '-p', directory], { cwd: root })
  // `src/` itself is compiled without that option. Details of an error are indented.
  const errors = check.stdout.toString().split('\n').filter((line) => !/^(src\/|\s|$)/.test(line))
  expect(errors).toEqual([])
}, 60_000)

/** The level and the address of each heading. The changelog in English is the file of the package, with its own headings. A Portuguese heading carries the address of the English one. */
const outline = (text: string) => [...text.replace(/^```[\s\S]*?^```/gm, '').matchAll(/^(#{2,}) (.+?)(?: \{#([\w-]+)\})?$/gm)]
  .map(([, level, title, id]) => `${level} ${id ?? title!.toLowerCase().replace(/[^\w]+/g, '-').replace(/^-|-$/g, '')}`)

test.each([...new Bun.Glob('{guide,reference,project}/*.md').scanSync(join(root, 'docs'))].filter((page) => page !== 'project/changelog.md').sort())('%s has the same sections in Portuguese', async (page) => {
  const [english, portuguese] = await Promise.all(['docs', 'docs/pt-BR'].map((folder) => Bun.file(join(root, folder, page)).text()))
  expect(outline(portuguese!)).toEqual(outline(english!))
})
