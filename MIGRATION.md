# Migration

## From `@asterflow/url-parser`

`url-ast` is the same library, by the same author, under its original name. 4.1.3 of both packages
is byte-identical. `@asterflow/url-parser` stops at 4.1.3.

```diff
- npm install @asterflow/url-parser
+ npm uninstall @asterflow/url-parser
+ npm install url-ast
```

```diff
- import { Analyze, ErrorLog } from '@asterflow/url-parser'
+ import { Analyze, ErrorLog } from 'url-ast'
```

Replace `@asterflow/url-parser/browser` with `url-ast/browser`, and
`@asterflow/url-parser/wasm/wasm_bg.wasm` with `url-ast/wasm/wasm_bg.wasm`. Then follow the next section.
Do not keep both packages: `instanceof ErrorLog` is false across them.

## From 4.x to 5

All 4.x versions can be stopped by a single request (see the [changelog](CHANGELOG.md)), so upgrade
any server that parses request URLs.

### 1. Say when an input is a URL

Nothing to do when there is a template. Without one, an input is a template unless you say otherwise:

```diff
- new Analyze(request.url)
+ new Analyze(request.url, { mode: 'url' })
```

Without the mode, `/search?next=/home` is read as a template and has an error, because a template
cannot have a raw `/` in its query.

### 2. Move types inside the brackets

| 4.x | 5 |
| :--- | :--- |
| `/users/[id].number` (key `id]`) | `/users/[id.number]` |
| `/users/[[id]].number` (key `id]]`) | `/users/[[id.number]]` |
| `/docs/[...~slug]` | `/docs/[[...slug]]` |

### 3. Check the errors of your templates

Templates with a mistake were accepted, and their parameters had an unexpected name or type. They are
now reported:

```ts
import { Analyze } from 'url-ast'

for (const route of ['/users/:id.number', '/users/:id.int', '/list?page.number=first']) {
  const template = new Analyze(route)
  if (template.hasErrors()) console.log(route, template.errors.map((error) => error.code))
}
// /users/:id.int ["E_INVALID_SYNTAX"]
// /list?page.number=first ["E_CAST_NUMBER"]
```

A default that holds a `/` must be escaped: `?next=%2Fhome`. The default is used as written, so decode it when
you read it.

### 4. Review code that depended on a changed value

| Expression | 4.x | 5 |
| :--- | :--- | :--- |
| `/u/~me` with `/u/:id` | `id: 'me'` | `id: '~me'` |
| `/u/a;b=1` with `/u/:id` | `id: 'a'` | `id: 'a;b=1'` |
| `/u/inf` with `/u/:id.number` | `id: Infinity` | throws `E_CAST_NUMBER` |
| `getPathname()` of `/a//b` with a template | `/a/b` | `/a//b` |
| `errors` of a URL with a template | errors of the template syntax | empty |
| `ast.isDynamic` of a URL with a template | `true` for `/u/a:b` | `false` |
| `?t=a&t=b` with `?t.array` | `t: ['b']` | `t: ['a', 'b']` |
| `/a//b/1` with `/a/:~x/b/:y` | `x: 'b'`, no `y` | `y: '1'`, no `x` |
| tree of `?a=b=c` | two default nodes | one, `b=c` |
| tree of `#a/b` | several nodes | one, `a/b` |
| `[...slug]` in the type of `[[...slug]]` | key `[` | key `slug` |

### 5. Mark the parameters that a URL may omit

A declared parameter without `~` and without a default was typed as always present, but its key was absent when the URL
had no value for it. It is now required, and reading it throws `E_MISSING_PARAM`.

```diff
- new Analyze('/search?q&tags.array')
+ new Analyze('/search?q&~tags.array')
```

```ts
import { Analyze, ErrorLog } from 'url-ast'

const template = new Analyze('/search?q&~tags.array')
console.log(new Analyze('/search?q=a', template).getSearchParams()) // { q: "a" }

try {
  new Analyze('/search', template).getSearchParams()
} catch (error) {
  console.log((error as ErrorLog).code, (error as ErrorLog).param) // E_MISSING_PARAM q
}
```

The same rule covers the path. An empty segment has no value, so `/users//edit` with `/users/:id/edit` is refused; 4.x
gave `{ id: 'edit' }`. [Reminist](https://www.npmjs.com/package/reminist) 2 follows the same rule: an empty segment never matches a parameter.

### 6. Read the code of a refused value, not its message

```diff
  try {
    url.getParams()
  } catch (error) {
-   if ((error as Error).message.includes('E_CAST_')) return badRequest()
+   if (error instanceof ErrorLog) return badRequest(error.code, error.param)
    throw error
  }
```

`message` is now only the sentence. `error.toString(url.input)` gives the colored text with the URL.

### 7. Remove workarounds

- `typescript` is not a peer dependency: `--legacy-peer-deps` is not needed for this package.
- A copy of `wasm_bg.wasm` next to an application bundled for Node, and `external: ['url-ast']` for that reason, are not needed.
- `analyze.ast` and `analyze.errors` are getters. Object spread (`{ ...analyze }`) does not copy them.
- The engine functions (`parsePath`, `parseAndAnalyze`, `analyzeSearchTemplate`...) of the raw
  `wasm_bg.wasm` changed. They are private: use the JS API.

Buffers from `getBuffer()` of 4.x can be read by 5.
