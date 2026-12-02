# API

## `new Analyze(input, options?)`

Reads a template or a URL. `Analyze.create()` and `parseAndAnalyze()` do the same as `new Analyze(input, template?)`.

| Second argument | Result |
| :--- | :--- |
| none | `input` is a template |
| an `Analyze` | `input` is a URL, and the argument is its template |
| `{ mode: 'url' }` | `input` is a URL without a template |
| `{ base, mode, ast }` | all options: the template, an explicit mode, and an AST of `input` that already exists |

| Member | Template | URL with a template | URL without a template |
| :--- | :--- | :--- | :--- |
| `getParams()` | names, `string[]` | casted values | `[]` |
| `getSearchParams()` | `Map` of the query as written | casted values of the declared keys | `Map<string, string \| string[]>` |
| `getStaticProps()` | `{}` | path values as text; `{}` when the path does not match | `{}` |
| `getFragment()` | the text after `#` | `{ [name]: value }`, or `{}` | the text after `#` |
| `getPathname()` | without types: `/users/:id` | as written | as written |
| `getProtocol()`, `getHostname()`, `getPort()` | text or `undefined` | text or `undefined` | text or `undefined` |

| Member | Description |
| :--- | :--- |
| `input` | The text given to the constructor. |
| `mode` | `'template'` or `'url'`. |
| `base` | The template, if any. |
| `ast` | The `AST`. Built on first access: reading parameters does not need it. |
| `errors`, `hasErrors()`, `formatErrors()` | Mistakes of the input. Reading them parses the input. |
| `setParser(template)` | Sets the template and returns the same object. The input is a URL from then on. |
| `getBuffer()`, `Analyze.fromBuffer(bytes)` | Serializes the input, its tree, mode and template. Errors are not serialized. |

```ts
import { Analyze } from 'url-ast'

const template = new Analyze('/files/[...path]#anchor')
const url = new Analyze('/files/a/b.txt#top').setParser(template)

console.log(template.mode, url.mode) // template url
console.log(url.getParams()) // { path: ["a", "b.txt"] }
console.log(url.getFragment()) // { anchor: "top" }
```

`getParams()` and `getSearchParams()` throw an `ErrorLog` when a declared parameter has no value or its value
cannot be casted. Neither compares the static text of the path: only `getStaticProps()` does.

## `ErrorLog`

An `Error`, both thrown and listed in `errors`.

| Member | Description |
| :--- | :--- |
| `code` | One of the [error codes](#error-codes). |
| `message` | One line, without the URL or control characters. It may quote the refused value. |
| `start`, `end` | The range it refers to, as indexes of the input. |
| `param` | Name of the parameter, when a value was refused. |
| `toString(input?)` | `ErrorLog [CODE]: message`. With the input: colored, with the place marked, for a terminal. |

## `parse(input, options?)` and `new AST(input, options?)`

Return the syntax tree. `options.mode` is `'template'` (default) or `'url'`.

| Member | Description |
| :--- | :--- |
| `nodes` | Root nodes. A node has `expression`, `start`, `end`, `type`, `optional` and `body`. |
| `flatNodes` | Every node in document order. |
| `errors` | `ErrorLog[]`. |
| `isDynamic` | Whether the template has a parameter, a catch-all or a wildcard. |
| `getNode(indexOrText)`, `getNodeByType(expression, position?)` | Find a node. |
| `getContent(node)`, `getType(node)`, `getValue(node)` | The text of a node, its declared type and its default. `getType` and `getValue` take an index or a text. |
| `getOriginNodes()`, `getPathNodes()`, `getQueryNode()`, `getFragmentNode()` | The parts of the URL. |
| `toJSON(humanReadable?)`, `toString()` | A JSON tree, or a colored table. |
| `getBuffer()`, `AST.fromBuffer(bytes)` | Binary form. |

Positions are indexes of the JS string. `Node.id` is one byte: use `flatNodes` in trees of more than 256 nodes.

## `initWasm(source?)`

Starts the engine in a browser or edge runtime. The Node entry does not need it. See the [README](../README.md#browser-and-edge).

## Types

| Type | Description |
| :--- | :--- |
| `ParsePath<T>` | `{ params, searchParams, fragment }` of a template. |
| `ParseParams<T>`, `ParseSearch<T>`, `ParseFragment<T>` | Each part. |
| `NormalizePath<T>` | The path without types, defaults, query and fragment. |
| `AnalyzeInstance<Path, Template>` | An `Analyze` object. |
| `ParseMode` | `'template' \| 'url'`. |

## Error codes

| Code | Reported by | Meaning |
| :--- | :--- | :--- |
| `E_INVALID_SYNTAX` | templates | Malformed declaration, unknown type, or a delimiter in the wrong place. |
| `E_INVALID_CATCH_ALL` | templates | Dots that are not exactly `...`. |
| `E_CONSECUTIVE_SLASHES` | templates | `//` in the path. |
| `E_DUPLICATE_PARAM` | templates | Two parameters with the same name. |
| `E_DECODE_URI` | names of a template, `getSearchParams()` without a template | Malformed percent-encoding. |
| `E_MISSING_PARAM` | thrown for a URL | A parameter without `~` and without a default has no value. |
| `E_INPUT_TOO_LONG` | the tree | More than 65,535 characters. |
| `E_CAST_NUMBER`, `E_CAST_BOOLEAN`, `E_CAST_ENUM` | templates, for a default; thrown for a URL | The value does not fit the declared type. |
