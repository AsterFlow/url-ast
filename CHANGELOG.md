# Changelog

Versions follow [Semantic Versioning](https://semver.org). The dates are those of the npm releases, in UTC.

## 6.0.3 (2026-12-27)

- The installed package is 48% smaller: 270 KB, where 6.0.2 has 524 KB. The `import` and `require` files share one compressed engine, `dist/cjs/engine.js`, and the type declarations are no longer repeated. In exchange, the import takes some milliseconds more, to decompress the engine.

## 6.0.2 (2026-12-26)

- `getStaticProps()` accepts the rest of the path for a `*` at the end of a template. For `/:org/*` and `/acme/files/a` it gave `{}`, because it looked for a star in the URL. Now it gives `{ org: "acme" }`, like `getParams()`.
- In Node.js, URLs of 17 to 32 characters are read faster.
- The engine can read values from positions that a router already found.

## 6.0.1 (2026-12-26)

Corrections of a security test of the library. No case was found in which a URL reads or writes memory outside its place.

- `getHostname()` ends the host at a backslash, like browsers. For `http://good.com\@evil.com/` it gave `evil.com`, but a browser goes to `good.com`.
- `ast.toString()` cuts each text of the table at 80 characters. A URL of 16 KB used to give a table of 257 million characters and stop the process for about 8 seconds.
- `error.toString(url)`, `formatErrors()` and `ast.toString()` replace the control characters of the URL. They could clear a terminal or write a false line in a log.
- The messages of errors also escape the characters that reverse the direction of the text.
- A template or a URL of more than 4,194,304 characters throws a `RangeError` before it is read. A series of texts of tens of megabytes could use all the memory of the process.
- A parameter called `__proto__` is returned like the others. It used to be lost, and a list with that name replaced the prototype of the result.

## 6.0.0 (2026-12-26)

The syntax tree is new, the old one was removed, and some results changed. The engine, the WebAssembly program that reads the text, was rewritten from Rust to [Blood](https://github.com/anomalyco/blood).

One correction is in the inferred types. They now work with `exactOptionalPropertyTypes`, an option that `tsc --init` turns on. With it, 5.0.0 gave `string[]` for `getParams()` and a `Map` for `getSearchParams()`, even with a template.

These results changed. [Move from 5 to 6](https://asterflow.github.io/url-ast/project/upgrade) has an example and a fix for each one.

- A query item without a name (`?q&=1`) is an error, and its value no longer goes to the item before it.
- A value keeps an invisible character (U+FEFF) at its start, which used to be removed.
- Default values are decoded: `?next=%2Fhome` gives `/home`.
- `?` and `#` inside the `enum[...]` list of a path parameter no longer start a query or a fragment in the template.
- Percent-encoded names are decoded, in the path and in the query.
- `getSearchParams()` of a template lists `page`, where it listed `page.number`.
- A fragment with an invalid `%` is returned as it was written.
- An `enum[` list without its closing bracket accepts only the listed values.
- Empty types and invalid names, such as `/:a.` and `/pre[id]`, are reported in `errors`.
- A `~` at the start of a text segment, as in `/~x/:id`, is an error and stays in the path. It used to disappear.
- In the browser, [a few more calls](https://asterflow.github.io/url-ast/project/upgrade#in-the-browser-before-the-engine-starts) need `initWasm()` first.

### Breaking changes

All but the last affect only code that uses the syntax tree. [Replace the syntax tree](https://asterflow.github.io/url-ast/project/upgrade#syntax-tree) lists what to use for each removed name.

- `ast.root` holds the new tree: plain objects with a `type` in text, such as `Parameter`, and the names of the URL standard RFC 3986.
- The class `Node`, `ast.nodes`, `ast.flatNodes`, `ast.expressions` and the methods that found nodes, such as `getPathNodes()` and `getContent()`, were removed.
- `InternalExpression`, `ContentTypes` and the other lists of node kinds were removed, with their helper functions and the types of the old nodes.
- `ast.toJSON()` returns `ast.root` and has no argument. `ast.toString()` has no arguments either.
- `ast.getBuffer()`, `AST.fromBuffer()` and the options `nodes`, `isDynamic` and `ast`, which received a ready tree, were removed.
- `AST<string>` is the type of the tree of a template. For a template or a URL, write `AST<string, ParseMode>`.
- `getBuffer()` of a template saves only its text and mode, so the bytes are different. Bytes saved by 5.0.0 still load, and a loaded template now lists its mistakes in `errors`.

### Changed

- The package no longer has source maps, a third of its size.

### Added

- [`walk()`](https://asterflow.github.io/url-ast/reference/api#ast-find) visits the nodes of a tree, and `visitorKeys` lists the fields that hold other nodes.
- [`Template`](https://asterflow.github.io/url-ast/reference/api#template) is created once, and its `parse(url)` reads each URL.
- [`parseUrl(url)`](https://asterflow.github.io/url-ast/reference/api#parseurl) reads a URL without a template.
- `Template.fromBuffer()` loads a template saved with `getBuffer()`.
- `GUIDE.md`, in the package, explains the library on one page, for people and AI agents. The site also has [`llms.txt`](https://asterflow.github.io/url-ast/llms.txt).

### Deprecated

- `Analyze` and `parseAndAnalyze()` still work, and version 7 removes them. [How to replace them](https://asterflow.github.io/url-ast/project/upgrade#template).

## 5.0.0 (2026-12-03)

This version refuses templates that version 4 accepted and changes how URLs are read.

### Security

- A path followed by about 2,200 `?` stopped the engine of 4.x, and every later call in the process failed. Such a URL is now read normally. If the engine fails on another input, only that call fails.
- The message of a refused value no longer contains the whole URL or terminal colours.

### Breaking changes

- A URL read with a template is plain text: `/u/~me` gives `~me`. Version 4 read the `~` as template syntax and gave `me`.
- `getParams()` and `getSearchParams()` throw `E_MISSING_PARAM` when a required parameter is absent. Mark it with `~` or give it a default value if it may be absent.
- `[id].number` is refused. Write `[id.number]`.
- Unknown types (`:id.foo`), patterns (`:id(\d+)`), repeated names and default values that do not fit their type are reported in `errors`.
- A `/` in the query of a template, as in `?next=/home`, is an error. Write `?next=%2Fhome`.
- A `?` after a parameter, as in `/:id?`, is an error. Write `/:~id`.
- `getPathname()` of a URL read with a template keeps repeated slashes: `/a//b`, where version 4 gave `/a/b`.
- An empty segment (`/a//b`) keeps its position. It used to be skipped, so the next segment took its place.
- A refused value throws an `ErrorLog` with `code`, `start`, `end` and `param`. `ErrorLog` is now an `Error`.
- A repeated key declared as `.array` gives all its values. Version 4 gave the last one.
- An input that is not a string throws a `TypeError`.
- `.number` refuses `inf`.
- `@asterflow/url-parser`, the second name of this package, stopped at 4.1.3. Install `url-ast`.

### Added

- `{ mode: 'url' }` reads a URL without a template.
- URLs may have an IPv6 host and `user:password@`.
- An input of more than 65,535 characters reports `E_INPUT_TOO_LONG`.

### Changed

- The Node bundle contains the engine and no longer reads a separate file.
- TypeScript is no longer a peer dependency.

## 4.1.3 (2026-11-04)

- `ast.isDynamic` tells whether a template has a parameter or a wildcard.
- Default values are used when the parameter is absent. Earlier versions left the key out.

## 4.1.1 (2026-07-06)

- Bundlers can find the engine file of the browser version.

## 4.1.0 (2026-07-06)

- `url-ast/browser` and `initWasm()` run the package in browsers.
- `getBuffer()` returns a `Uint8Array`. It returned a Node `Buffer`.

## 4.0.0 (2026-07-06)

- The parser was rewritten in Rust and compiled to WebAssembly.

## 3.0.1 (2026-03-30)

- The package includes a source map.

## 3.0.0 (2026-03-30)

- Types are written after a dot: `:id.number` replaces `:id=number`. The `=` now sets a default value.
- `~` marks an optional parameter, and `enum[...]` lists the accepted values.
- Values are decoded: `ana%20b` gives `ana b`.
- `display()` is now `toString()`, and `displayErrors()` is now `formatErrors()`.

## 2.0.0 to 2.0.6 (2025-06-13 to 2026-03-17)

- 2.0.0 lets you import the syntax tree, the class `AST`, without `Analyze`. From this version to 4.1.3, the package was also published as `@asterflow/url-parser`.
- 2.0.2 and 2.0.3 export more TypeScript types.
- 2.0.4 reads values with characters such as `õ`, which used to lose the parameter, and reports a `/` inside brackets.
- 2.0.5 adds `Analyze.fromBuffer()`, which restores what `getBuffer()` saved.

## 1.0.0 to 1.0.3 (2025-06-10 to 2025-06-11)

- First releases: typed parameters from a template, with the type after `=`.
- 1.0.2 exports `ErrorLog`.
