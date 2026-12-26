---
description: "What does each class, method and function return and throw?"
outline: [2, 3]
---

# API reference

The classes, functions and types of the package. If this is your first visit, start with [Get started](/guide/start).

## Import paths {#imports}

The engine is the WebAssembly program that reads the text. In the browser and at the edge (servers close to the user, usually without Node) you start it yourself, with [`initWasm()`](#initwasm).

| Path | Use it in | Start the engine first |
| --- | --- | --- |
| `url-ast` | Node, Bun and Deno, with `import` or `require` | no |
| `url-ast` | a bundler that builds for the browser | yes |
| `url-ast/browser` | browser and edge code, with `import` only | yes |
| `url-ast/wasm/wasm_bg.wasm` | the engine file, for bundlers that need its address | - |

`url-ast` and `url-ast/browser` export the same names.

## Template {#template}

A template that you create once and use for many URLs. `parse()` reads a URL with it.

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number?~tab')
const url = template.parse('/users/42?tab=info')

console.log(url.getParams()) // { id: 42 }
console.log(url.getSearchParams()) // { tab: "info" }
```

Create a template once: it serves any number of URLs. A value that does not fit its type is thrown when you read it, not by `parse()`. An input that is not a string throws a `TypeError`.

In a template, the methods below return the names. In a URL, they return the values.

### parseUrl() {#parseurl}

Reads a URL without a template, like `parseUrl(url)`.

```ts
import { parseUrl } from 'url-ast'

console.log(parseUrl('https://example.com/users').getHostname()) // example.com
```

### getParams() {#getparams}

Returns the values of the path, converted to their types. On a template, it returns the names.

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number/:~tab')

console.log(template.getParams()) // [ "id", "tab" ]
console.log(template.parse('/users/42').getParams()) // { id: 42 }
```

An optional parameter that is absent has no key in the result. A refused value, or a required one that is absent, throws an [`ErrorLog`](#errorlog).

### getSearchParams() {#getsearchparams}

Returns the values of the query, converted to their types. It throws in the same cases as [`getParams()`](#getparams), and each method checks only its own part of the URL.

```ts
import { Template } from 'url-ast'

const template = new Template('/search?q&page.number=1')
console.log(template.parse('/search?q=shoes').getSearchParams()) // { q: "shoes", page: 1 }
```

A template, or a URL read without one, gives a `Map`:

| Read from | Value in the `Map` |
| --- | --- |
| a template | the text of the default value, or `""` |
| a URL without a template | the text, or a list of texts when the key is repeated |

```ts
import { parseUrl } from 'url-ast'

const url = parseUrl('/search?q=shoes&tag=a&tag=b')

console.log(url.getSearchParams().get('q')) // shoes
console.log(url.getSearchParams().get('tag')) // [ "a", "b" ]
```

### getFragment() {#getfragment}

Returns the text after `#`, under the name that the template gives it. Without a template it returns only the text.

```ts
import { Template, parseUrl } from 'url-ast'

const template = new Template('/guide#section')

console.log(template.parse('/guide#install').getFragment()) // { section: "install" }
console.log(parseUrl('/guide#install').getFragment()) // install
```

### getStaticProps() {#getstaticprops}

Returns the path values as text, without conversion. The result is `{}` when the static text of the path is different.

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number')

console.log(template.parse('/users/42').getStaticProps()) // { id: "42" }
console.log(template.parse('/orders/42').getStaticProps()) // {}
```

An empty result does not always mean a different path. [Use with a router or server](/guide/server) explains why.

### Address and path {#address}

Four methods return the parts of the address as text. The first three return `undefined` when the input has no such part.

| Method | Result for `https://example.com:8443/users/42?tab=info` |
| --- | --- |
| `getProtocol()` | `"https"` |
| `getHostname()` | `"example.com"` |
| `getPort()` | `"8443"` |
| `getPathname()` | `"/users/42"` |

```ts
import { parseUrl } from 'url-ast'

const url = parseUrl('https://example.com:8443/users/42')
console.log(url.getHostname(), url.getPort()) // example.com 8443
```

On a template, `getPathname()` returns the path without types and defaults, such as `/users/:id`.

### errors {#errors}

The list of mistakes in a template, each one an [`ErrorLog`](#errorlog). It is empty when the template is valid.

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.int')

console.log(template.errors.map((error) => error.code)) // [ "E_INVALID_SYNTAX" ]
console.log(template.hasErrors()) // true
```

For a URL, only two codes can appear in the list: [`E_DECODE_URI`](/reference/codes#e_decode_uri) and [`E_INPUT_TOO_LONG`](/reference/codes#e_input_too_long). A value that does not fit the template is thrown instead.

### formatErrors() {#formaterrors}

Returns the errors as text for a terminal and points at the place of each one. Without errors, the text is `No errors found.`

```ts
import { stripVTControlCharacters } from 'node:util'
import { Template } from 'url-ast'

const template = new Template('/users/:id?')
console.log(stripVTControlCharacters(template.formatErrors()))
// Error [E_INVALID_SYNTAX] at col 10: Unexpected '?' after a parameter. An optional parameter is written ':~id'.
// /users/:id?
//           ^
```

The text always has colour codes, which the example removes. The column starts at zero.

### Save and load {#buffer}

`getBuffer()` turns a template into bytes, and `Template.fromBuffer()` builds it again. To store a URL, keep its text.

```ts
import { Template } from 'url-ast'

const saved = new Template('/users/:id.number').getBuffer()
const template = Template.fromBuffer(saved)

console.log(template.parse('/users/42').getParams()) // { id: 42 }
```

The bytes hold only the text, which is read again when you load it. So a loaded template has the same `errors` and the same tree. Bytes saved by version 5 load too, and bytes that were cut throw a `RangeError`.

TypeScript does not know the types of the values of a loaded template.

### Other members {#members}

| Member | In a template | In a URL |
| --- | --- | --- |
| `mode` | `"template"` | `"url"` |
| `input` | the text of the template | the text of the URL |
| `base` | `undefined` | the template, when there is one |
| `ast` | its [syntax tree](#ast) | its [syntax tree](#ast) |
| `hasErrors()` | `true` when `errors` is not empty | the same |

## Analyze (deprecated) {#analyze}

`Analyze` did the work of `Template` and `parse()` up to version 5. It still works in version 6, and version 7 removes it.

| Before | Now |
| --- | --- |
| `new Analyze(template)` | `new Template(template)` |
| `new Analyze(url, template)` | `template.parse(url)` |
| `new Analyze(url, { mode: 'url' })` | `parseUrl(url)` |
| `analyze.setParser(template)` | `template.parse(url)` |
| `Analyze.create()`, `parseAndAnalyze()` | `new Template(template)`, `template.parse(url)` |
| `Analyze.fromBuffer(bytes)` | `Template.fromBuffer(bytes)` |

## ErrorLog {#errorlog}

The class of every error that has a code. It extends `Error`.

```ts
import { Template, ErrorLog } from 'url-ast'

const template = new Template('/users/:id.number')
try {
	template.parse('/users/ana').getParams()
} catch (error) {
	if (error instanceof ErrorLog) console.log(JSON.stringify(error))
}
// {"message":"Invalid numeric value: \"ana\".","code":"E_CAST_NUMBER","start":7,"end":10,"param":"id"}
```

| Field | Content |
| --- | --- |
| `code` | stable name, listed in [Error codes](/reference/codes) |
| `message` | one line of text in English; it quotes the refused value, not the whole URL |
| `start` | position of the first character of the error in the input |
| `end` | position after the last character |
| `param` | name of the parameter, when a value was refused |

### toString() {#errorlog-tostring}

Returns the code and the message in one line. With the input as an argument, it returns the coloured text of [`formatErrors()`](#formaterrors) for this error.

```ts
import { Template } from 'url-ast'

const template = new Template('/users/[id')
console.log(template.errors[0]?.toString())
// ErrorLog [E_INVALID_SYNTAX]: Unclosed '['. Expected a closing bracket.
```

## initWasm() {#initwasm}

Starts the engine and resolves to `true`. You need it in the browser and at the edge.

```ts
import { initWasm } from 'url-ast'

console.log(await initWasm()) // true
```

Node, Bun and Deno start the engine with the import, so the call returns at once there.

The argument is optional and tells where the engine is. [Browser and edge](/guide/browser) shows when to pass each one.

| Argument | Content |
| --- | --- |
| text or `URL` | the address of the engine file |
| `Request` or `Response` | the download of the file |
| bytes | the content of the file |
| `WebAssembly.Module` | the engine, already compiled |

### isWasmAvailable {#iswasmavailable}

Tells whether the engine is ready. In the browser it is `false` until `initWasm()` finishes.

```ts
import { isWasmAvailable } from 'url-ast'

console.log(isWasmAvailable) // true
```

## Types {#types}

These types read a template without running it. [Types and defaults](/guide/types) shows where the type and the value differ.

```ts
import type { ParseParams, ParseSearch } from 'url-ast'

const params: ParseParams<'/users/:id.number'> = { id: 42 }
const search: ParseSearch<'/search?q&page.number=1'> = { q: 'shoes', page: 2 }

console.log(params.id, search.page) // 42 2
```

### Types of a template {#template-types}

| Type | What it is |
| --- | --- |
| `ParseParams<T>` | the result of `getParams()` for the template `T` |
| `ParseSearch<T>` | the result of `getSearchParams()` |
| `ParseFragment<T>` | the result of `getFragment()` |
| `ParsePath<T>` | the three together: `params`, `searchParams` and `fragment` |
| `NormalizePath<T>` | the path without types, defaults, query and fragment |

### Types of the API {#api-types}

| Type | What it is |
| --- | --- |
| `Template<T>` | what `new Template()` returns for the template `T` |
| `ParsedUrl<U, T>` | what `parse()` returns for the URL `U` and the template `T` |
| `ParseMode` | `'template'` or `'url'` |
| `WasmInput` | the argument of `initWasm()` |

## Syntax tree {#ast}

The syntax tree is a template or URL split into its parts. Each part is a node, and a node can have other nodes inside it. It is for tools that work on templates, such as an editor or a linter; you do not need it to read values.

Templates and URLs have it in their `ast` field:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number?~tab=posts')
const url = template.parse('/users/42?tab=info')

console.log(template.ast.root.path.segments.length) // 2
console.log(template.ast.root.query?.parameters[0]?.name) // tab
console.log(url.ast.root.query?.parameters[0]?.value?.value) // info
```

The nodes are plain objects in the style of ESTree, the format of JavaScript syntax trees, with the names of the URL standard RFC 3986. So the protocol is `scheme` and the hostname is `host`.

`parse(text)` returns the same `ast` without a `Template`. To read the text as a URL, pass `{ mode: 'url' }` as the second argument.

### Fields {#ast-fields}

| Field | Content |
| --- | --- |
| `input` | the text |
| `errors` | the mistakes in the text |
| `isDynamic` | whether the path has a parameter or `*`; always `false` for a URL |
| `root` | the first node, which holds all the others |

The tree is built when you read `root`. Reading `errors` or `isDynamic` does not build it.

### Node types {#node-kinds}

Every node has a `type`, a `start` and an `end`. `input.slice(node.start, node.end)` is the text of the node.

| `type` | Part of the text | Other fields |
| --- | --- | --- |
| `UrlTemplate` | a whole template | `raw`, `scheme`, `authority`, `path`, `query`, `fragment` |
| `Url` | a whole URL | the same |
| `Authority` | the address, such as `example.com:8443` | `userinfo`, `host`, `port` |
| `Path` | the path | `segments` |
| `PathSegment` | the text between two `/` | `parts` |
| `Query` | the text after `?` | `parameters` |
| `Parameter` | a parameter of a template, in the path or in the query | `name`, `optional`, `catchAll`, `typeAnnotation`, `default` |
| `QueryPair` | a pair in the query of a URL, such as `tab=info` | `name`, `value` |
| `TypeAnnotation` | the type of a parameter | `name`, `members` |
| `Wildcard` | `*` in the path | none |
| `Literal` | any other text | `value`, `raw` |
| `Invalid` | a part with a mistake, explained in `errors` | `raw` |

`optional` is `true` only when the template marks the parameter with `~` or `[[ ]]`. A parameter with a default has it in `default`.

`null` means that the part is not written, and an empty text or list means that it is empty: `/a` has `query: null`, and `/a?` has a `query` without parameters.

In a `Literal`, `raw` is the text as written and `value` is the text without escapes: `a%20b` has the `value` `"a b"`. The address and the values of an `enum` keep their escapes in `value`. The `userinfo` can hold a password, so do not write it to a log.

Each node has a TypeScript type with the suffix `Node`, such as `ParameterNode`. `ASTNode` is any of them, and `NodeOf<'Parameter'>` is the node of a `type`.

### Find a node {#ast-find}

`walk(node, enter)` visits a node and everything inside it, in the order of the text. Check the `type` to find what you want.

```ts
import { Template, walk } from 'url-ast'

const template = new Template('/users/:id.number/posts/:post')

walk(template.ast.root, (node) => {
	if (node.type === 'Parameter') console.log(node.name, node.start, node.end)
})
// id 7 17
// post 24 29
```

When `enter` returns `false`, `walk` skips what is inside that node. The second argument of `enter` is the parent node.

`visitorKeys` lists the fields of each `type` that hold other nodes, for tools that walk the tree on their own.

```ts
import { visitorKeys } from 'url-ast'

console.log(visitorKeys.Parameter) // [ "typeAnnotation", "default" ]
```

### Print the tree {#ast-tojson}

`toJSON()` returns `root`, so `JSON.stringify()` writes the whole tree. `toString()` returns a coloured table for a terminal, with the first 80 characters of each text.

```ts
import { Template } from 'url-ast'

const template = new Template('/*')
console.log(JSON.stringify(template.ast.root.path))
// {"type":"Path","start":0,"end":2,"segments":[{"type":"PathSegment","start":1,"end":2,"parts":[{"type":"Wildcard","start":1,"end":2}]}]}
```
