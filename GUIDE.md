# url-ast 6: guide

url-ast reads the values of a URL with a route template.

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number?page.number=1&~tab')
if (template.hasErrors()) throw new Error(template.formatErrors())

const url = template.parse('/users/42?tab=posts')
url.getParams() // { id: 42 }
url.getSearchParams() // { tab: "posts", page: 1 }
```

`new Analyze(...)`, from version 5, is deprecated. Use `new Template(template)`, `template.parse(url)` and `parseUrl(url)`.

## Syntax

| To write | Use | Not |
| --- | --- | --- |
| a parameter | `/users/:id` or `/users/[id]` | `/users/{id}` |
| its type | `:id.number` (`string`, `number`, `boolean`, `array`, `enum[a,b]`) | `:id=number`, `:id(\d+)` |
| an optional value | `:~id`, `?~tab` | `:id?`, `/~v1` (only a parameter can be optional) |
| a default | `?page.number=1` | `page=number(1)` |
| the rest of the path | `/files/[...path]` | `/files/*path` |
| a literal `:`, `[` or `~` | `%3A`, `%5B`, `%7E` | `\:` |

## Rules that surprise

- A wrong template does not throw. Read `template.errors` once, or in a test. Some of the forms under "Not" are valid templates with another meaning, so test a URL that must be refused too.
- Fixed text is not compared: `/posts/42` read with `/users/:id` gives `{ id: "42" }`. Let a router choose the route, such as [Reminist](https://asterflow.github.io/Reminist/llms.txt), or answer 404 when `url.getStaticProps()`, which does compare the text, has no `id`.
- `array` and `enum` give a list, even for one value.
- An empty value is not absent: `?page=` does not take the default, and a number refuses it.
- `+` stays `+`; a space is `%20`. For the text of a form, replace each `+` with `%20` in the query before `parse()`.
- `getParams()` and `getSearchParams()` throw an `ErrorLog` when a value is refused. Its message does not name the parameter: read `error.param` and `error.code`.

## Answer 400

```js
try {
  return Response.json(template.parse(request.url).getParams())
} catch (error) {
  if (!(error instanceof ErrorLog)) throw error
  return Response.json({ code: error.code, param: error.param }, { status: 400 })
}
```

## Browser

Node, Bun and Deno need no start. In a browser, start the engine once, and always pass its address:

```js
import { initWasm } from 'url-ast'
import engine from 'url-ast/wasm/wasm_bg.wasm?url' // Vite; with other tools, copy the file and pass its address

initWasm(engine).then(() => {
  // read URLs here
})
```

Read `template.errors` and the values only after that. The build of Vite 5 refuses `await initWasm()` outside a function, unless `build.target` is `'esnext'`. Without a bundler, import from a copy of `dist/browser/browser.js`, and pass the address of a copy of `dist/wasm/wasm_bg.wasm`.

## Syntax tree

`template.ast.root` holds the parts of the template, with a `type` in text and the positions. `walk(template.ast.root, (node) => …)` visits every node, such as each `Parameter`, with its `name`, `optional` and `typeAnnotation`.

More: https://asterflow.github.io/url-ast/llms.txt
