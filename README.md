# url-ast

[![npm version](https://img.shields.io/npm/v/url-ast)](https://www.npmjs.com/package/url-ast)
[![license](https://img.shields.io/npm/l/url-ast)](https://github.com/AsterFlow/url-ast/blob/main/LICENSE)

Parser of route templates and URLs. Write the types in the template, and get the parameters
of a URL casted at run time and inferred by TypeScript.

```ts
import { Analyze } from 'url-ast'

const template = new Analyze('/users/:id.number/posts?page.number=1&tags.array')
const url = new Analyze('/users/42/posts?tags=a,b', template)

console.log(url.getParams()) // { id: 42 }
console.log(url.getSearchParams()) // { tags: ["a", "b"], page: 1 }

const { id } = url.getParams()
console.log(id + 1) // 43
```

- **One declaration, two results.** `:id.number` is a `number` at run time and in the type.
- **Safe with any URL.** A request is never parsed as a template, so brackets, colons and
  wildcards in it are plain text. Hostile input costs linear time and cannot stop the parser.
- **A syntax tree**, with positions, for editors, linters and code generators.
- **No dependencies and one file.** The engine is Rust compiled to WebAssembly, inside the Node bundle:
  <!-- BUNDLE_SIZE_START -->`121.39 KB` (Minified) / `58.41 KB` (Gzipped)<!-- BUNDLE_SIZE_END -->.

url-ast extracts values and **does not match routes**. `getParams()` does not compare the static text, so
`/other/1` read with `/users/:id.number` gives `{ id: 1 }`. Let a router choose the template first, such as
[reminist](https://www.npmjs.com/package/reminist). For a single template, `getStaticProps()` gives `{}` when
the path does not match.

## Install

```bash
npm install url-ast
```

Node 20 or newer, or Bun. TypeScript is optional, with no version requirement. An application bundled
into one file for Node needs no setup. For browsers and edge runtimes see [Browser](#browser-and-edge).

Coming from `@asterflow/url-parser` or from url-ast 4? Read [MIGRATION.md](https://github.com/AsterFlow/url-ast/blob/main/MIGRATION.md).

## Templates and URLs

An input is read in one of two modes:

| Mode | When | What it accepts |
| :--- | :--- | :--- |
| `'template'` | `new Analyze(input)` | The syntax below. Mistakes are listed in `errors`. |
| `'url'` | `new Analyze(input, template)`, `.setParser(template)`, or `{ mode: 'url' }` | Any URL. Only `/`, `?`, `&`, `=` and `#` have a meaning. |

Use `{ mode: 'url' }` to read a URL that has no template, such as a raw request target:

```ts
import { Analyze } from 'url-ast'

const url = new Analyze('/search?next=/home&ids[]=1&ids[]=2', { mode: 'url' })

console.log(url.getPathname()) // "/search"
console.log(url.getSearchParams().get('next')) // "/home"
console.log(url.getSearchParams().get('ids[]')) // ["1", "2"]
console.log(url.hasErrors()) // false
```

## Template syntax

| Segment | Example | Value |
| :--- | :--- | :--- |
| Static | `/about` | none |
| Parameter | `/:id` or `/[id]` | one segment |
| With a type | `/:id.number` or `/[id.number]` | the casted segment |
| With a default | `/:id.number=1` or `/[id.number=1]` | the default when the segment is missing |
| Optional | `/:~id`, `/[~id]` or `/[[id]]` | one segment, or the key is absent |
| Catch-all | `/[...path]` | the remaining segments, as `string[]` |
| Optional catch-all | `/[[...path]]` | the same; a router also matches the path without it |
| Wildcard | `/*` | none |
| Query | `?q&page.number=1&~sort` | the same declarations, separated by `&` |
| Fragment | `#section` | the fragment, under the key `section` |

The type always goes **inside** the brackets: `[id.number]`. `[id].number` is an error that
shows the right form.

**A parameter is required unless it has `~` or a default.** This holds for the path and the query, and for
the types as well as the values:

| Declaration | The URL has no value | Type |
| :--- | :--- | :--- |
| `?tags.array` | throws `E_MISSING_PARAM` | `string[]` |
| `?~tags.array` | the key is absent | `string[] \| undefined` |
| `?page.number=1` | `1` | `number` |

| Type | Accepts | Result |
| :--- | :--- | :--- |
| `.string` (default) | anything | `string` |
| `.number` | finite numbers: `42`, `-1.5`, `1e3` | `number` |
| `.boolean` | `true`, `false`, `1`, `0`, in any case | `boolean` |
| `.array` | comma-separated values | `string[]` |
| `.enum[a,b]` | one or more of the listed values | `string[]` |
| `.enum` | comma-separated values | `string[]` |

A repeated key (`?tags=a&tags=b`) adds its values to a list: `["a", "b"]`. For the other types the last value wins.

The complete rules are in [docs/syntax.md](https://github.com/AsterFlow/url-ast/blob/main/docs/syntax.md).

## Errors

**Mistakes in a template** are collected, so a tool can show all of them at once. Check them when
the route is registered:

```ts
import { Analyze } from 'url-ast'

const template = new Analyze('/users/[id].number?page.number=one')

for (const error of template.errors) console.log(error.code, error.start, error.message)
// E_INVALID_SYNTAX 11 Unexpected '.number' after a bracket segment. The type goes inside the brackets: '[id.number]'.
// E_CAST_NUMBER 31 Invalid numeric value: "one".
```

**A missing value, or one with the wrong type,** throws an `ErrorLog` when it is read, because there is no
value to return. In a server, answer 400:

```ts
import { Analyze, ErrorLog } from 'url-ast'

const url = new Analyze('/users/abc', new Analyze('/users/:id.number'))

try {
  url.getParams()
} catch (error) {
  if (!(error instanceof ErrorLog)) throw error
  console.log(error.code, error.param, error.start, error.end) // E_CAST_NUMBER id 7 10
  console.log(error.message) // Invalid numeric value: "abc".
}
```

`message` is one line without the URL or control characters. It quotes the refused value, so leave it out of the
response when the value is a secret. `formatErrors()` gives the colored form, for a terminal.

The codes are listed in [docs/api.md](https://github.com/AsterFlow/url-ast/blob/main/docs/api.md#error-codes).

## Types

```ts
import type { ParsePath } from 'url-ast'

type Route = ParsePath<'/users/[id.number]/[[tab]]?sort.enum[asc,desc]'>

const params: Route['params'] = { id: 1, tab: undefined }
const search: Route['searchParams'] = { sort: ['asc'] }
console.log(params.id, search.sort) // 1 ["asc"]
```

## Syntax tree

```ts
import { parse } from 'url-ast'

const ast = parse('/users/:id.number')

console.log(ast.isDynamic) // true
console.log(ast.flatNodes.map((node) => ast.getContent(node))) // ["users", ":id.number", "id.number"]
console.log(ast.toJSON(true).path?.body[0]?.kind) // "PathSegment"
```

`ast.toString()` prints the tree as a table. `getBuffer()` and `fromBuffer()` move a tree between
processes without parsing again.

## Browser and edge

The Node entry loads the engine when it is imported. Elsewhere, use `url-ast/browser` and await
`initWasm()` once, with the location or the bytes of `wasm_bg.wasm`. Until then every call throws an error that
asks for it.

With Vite, where `?url` gives the address of a file:

```js
import { Analyze, initWasm } from 'url-ast/browser'
import wasmUrl from 'url-ast/wasm/wasm_bg.wasm?url'

await initWasm(wasmUrl)
new Analyze('/users/:id.number')
```

With any other setup, copy `node_modules/url-ast/dist/wasm/wasm_bg.wasm` to your public files and give its URL:

```js
import { Analyze, initWasm } from 'url-ast/browser'

await initWasm('/assets/wasm_bg.wasm')
new Analyze('/users/:id.number')
```

On an edge runtime that compiles the import, such as Cloudflare Workers, give it the module:

```js
import { Analyze, initWasm } from 'url-ast/browser'
import engine from 'url-ast/wasm/wasm_bg.wasm'

await initWasm(engine)
new Analyze('/users/:id.number')
```

`initWasm` also takes a `Response` or the bytes.

## Documentation

- [Syntax](https://github.com/AsterFlow/url-ast/blob/main/docs/syntax.md): every rule of templates and URLs.
- [API](https://github.com/AsterFlow/url-ast/blob/main/docs/api.md): classes, functions, types and error codes.
- [Engineering](https://github.com/AsterFlow/url-ast/blob/main/docs/engineering.md): architecture, requirements, measured numbers, build.
- [Changelog](https://github.com/AsterFlow/url-ast/blob/main/CHANGELOG.md) and [migration guide](https://github.com/AsterFlow/url-ast/blob/main/MIGRATION.md).
- [Benchmark](https://github.com/AsterFlow/url-ast/blob/main/BENCHMARK.md) against other URL and query parsers.

## License

[MIT](https://github.com/AsterFlow/url-ast/blob/main/LICENSE)
