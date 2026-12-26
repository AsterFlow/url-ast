# Changelog

Versions follow [Semantic Versioning](https://semver.org). The dates are those of the npm releases, in UTC.

## 6.0.0 (not released yet)

Everything that 5.0.0 exports is still there, with the same method signatures and inferred types, but some results changed. The engine, the WebAssembly program that reads the text, was rewritten from Rust to [Blood](https://github.com/anomalyco/blood).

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
- In the browser, [a few more calls](https://asterflow.github.io/url-ast/project/upgrade#in-the-browser-before-the-engine-starts) need `initWasm()` first.

### Added

- [`Template`](https://asterflow.github.io/url-ast/reference/api#template) is created once, and its `parse(url)` reads each URL.
- [`parseUrl(url)`](https://asterflow.github.io/url-ast/reference/api#parseurl) reads a URL without a template.
- `Template.fromBuffer()` loads a template saved with `getBuffer()`.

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
