---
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

The list of errors is not saved. TypeScript does not know the types of the values of a loaded template.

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

`parse()` returns the tree of a text, read as a template. To read the text as a URL, pass `{ mode: 'url' }` as the second argument.

```ts
import { parse } from 'url-ast'

const tree = parse('/users/:id.number?page.number=1#top')

for (const node of tree.getPathNodes()) console.log(tree.getContent(node))
// users
// :id.number
```

The results in the tables below are for this `tree`. A template and a URL have the same tree in their `ast` field.

### Fields {#ast-fields}

| Field | Content | Result |
| --- | --- | --- |
| `input` | the text | `"/users/:id.number?page.number=1#top"` |
| `isDynamic` | whether the path has a parameter or `*`; always `false` for a URL | `true` |
| `errors` | the mistakes in the text | `[]` |
| `nodes` | the outer nodes | 4 nodes |
| `flatNodes` | all the nodes, in the order of the text | 8 nodes |

### Node kinds {#node-kinds}

A kind says which part of the text a node is. Each one is a number with a name, and you import the names from `url-ast`:

| Name | Part of the text |
| --- | --- |
| `InternalExpression.Path` | static text of the path |
| `InternalExpression.Dynamic` | a parameter of the path |
| `InternalExpression.DynamicCatchAll` | `[...name]` |
| `InternalExpression.DynamicOptionalCatchAll` | `[[...name]]` |
| `InternalExpression.Wildcard` | `*` |
| `InternalExpression.Parameter` | a parameter of the query |
| `InternalExpression.Fragment` | the name of the fragment |
| `ParameterDelimiters.Query` | the whole query |
| `GeneralDelimiters.Hash` | the whole fragment |
| `InternalExpression.Variable` | the name and type inside a parameter |
| `InternalExpression.Type` | a type |
| `InternalExpression.Default` | a default value |
| `OriginExpression.Protocol` | the protocol |
| `OriginExpression.Hostname` | the host |
| `OriginExpression.Port` | the port |

### Find a node {#ast-find}

The result is `undefined` when nothing is found.

| Method | Finds | Example | Result |
| --- | --- | --- | --- |
| `getPathNodes()` | the nodes of the path | `tree.getPathNodes().length` | `2` |
| `getQueryNode()` | the node of the whole query | `tree.getQueryNode()?.body.length` | `2` |
| `getFragmentNode()` | the node of the fragment | `tree.getFragmentNode()?.start` | `31` |
| `getOriginNodes()` | the protocol, host and port | `tree.getOriginNodes().hostname` | `undefined` |
| `getNode(text)` | the node with exactly this text, type included | `tree.getNode('id.number')?.start` | `8` |
| `getNodeByType(kind)` | the first node of a [kind](#node-kinds) | `tree.getNodeByType(InternalExpression.Parameter)?.start` | `18` |
| `getContent(node)` | the text of a node | `tree.getContent(tree.nodes[0])` | `"users"` |

### Fields of a node {#node}

```ts
import { InternalExpression, parse } from 'url-ast'

const node = parse('/users/:~id').getNodeByType(InternalExpression.Dynamic)
console.log(node?.start, node?.end, node?.optional) // 7 11 true
```

| Field | Content |
| --- | --- |
| `expression` | the [kind](#node-kinds) of node |
| `start` | position of its first character in the text |
| `end` | position after its last character |
| `type` | the declared type, such as `ContentTypes.Number`, or `0`; for a path parameter, read it from the `InternalExpression.Variable` node in its `body` |
| `optional` | `true` for an optional parameter |
| `body` | the nodes inside it |

### Print the tree {#ast-tojson}

`toJSON()` returns the tree as a plain object, grouped by origin, path, query and fragment. Pass `true` to get the kinds as text.

The types of the result are `ASTJSON` and, for each node, `NodeJSON`.

`toString()` returns a coloured table for a terminal.

```ts
import { parse } from 'url-ast'

const tree = parse('/users/:id.number')
console.log(tree.toJSON(true).path?.body.map((node) => node.kind)) // [ "PathSegment", "DynamicSegment" ]
```
