# Changelog

This project follows [Semantic Versioning](https://semver.org). Each entry of 5.0.0 names its requirement
in [docs/engineering.md](docs/engineering.md#requirements-of-version-5), with the measured numbers.

## [5.0.0] - 2026-12-02

A major version because templates that were accepted are now refused, URLs are read by other rules, and the
tree of some inputs changed. [MIGRATION.md](MIGRATION.md) shows each change with its replacement.

### Security

- One request could stop the parser for the whole process: `/users/1` followed by about 2,200 `?` overflowed the stack of
  the WebAssembly engine, and every later call failed. The parsers no longer recurse. Every version from 4.0.0 is affected. (R1)
- If the engine traps for any reason, it is replaced and only the current call fails. (R2)
- The time to read a hostile input is linear, and one parse reports at most 64 errors. (R3)
- The message of a refused value no longer holds the URL, terminal colors or control characters, so logging it does not leak
  the query or let a request write escape sequences. (R9)

### Breaking

- An input with a base template is read as a concrete URL: `:`, `[`, `]`, `~`, `*`, `.`, `;` and `=` in a path
  segment are text. `/u/~me` gives `~me` and no longer `me`. (R4)
- `[id].number` is refused with `E_INVALID_SYNTAX`. Write `[id.number]`. (R6)
- Templates report mistakes that were ignored: an unknown type (`:id.foo`), a default that does not fit its type
  (`?page.number=x`), a raw `/` in a query, malformed bracket segments, `&` and `;` after a static segment, no name after `:`,
  an empty query after a parameter (`/:id?`), and a pattern (`/:id(\d+)`). Duplicated names are in `errors` from the start;
  `getParams()` used to add them.
- A declared path or query parameter without `~` and without a default is required. `getParams()` and `getSearchParams()`
  throw `E_MISSING_PARAM` when the URL has no value for it. The key was absent, although its type said otherwise. (R10)
- An empty path segment (`//`) keeps its position and has no value. The following segment used to take its place, so a
  router and this package could read two different values from one request. (R11)
- A refused value throws an `ErrorLog`, with `code`, `start`, `end` and `param`. It was an `Error` whose message held all of
  it. `ErrorLog` is now an `Error`, and its `toString()` without an input is plain text. (R9)
- A repeated query key declared as `.array` or `.enum` gives every value. Only the last one was kept.
- `new Analyze()`, `setParser()` and `parse()` throw a `TypeError` for an input that is not a string or a template that is not
  an `Analyze`.
- `getPathname()` of a URL with a base returns the path as written, with its repeated slashes.
- `.number` refuses `inf` and `infinity`.
- The fragment is one literal node, a default value is one node (`?a=b=c`), and the tree has at most two levels.
- `@asterflow/url-parser` is no longer published. Install `url-ast`.

### Added

- `mode: 'url' | 'template'` in `new Analyze()`, `new AST()` and `parse()`, and `analyze.mode`.
- `[id.number]`, `[[id.number]]` and `[id.number=1]` without false errors, with inferred types. (R6)
- IPv6 hosts and `user:password@` in URLs.
- `E_INPUT_TOO_LONG` for an input of more than 65,535 characters, whose tree was corrupt.

### Changed

- `analyze.ast` and `analyze.errors` parse the input on first access. Reading the parameters of a request does not
  build a tree. (R8)
- The `typescript` peer dependency was removed. (R7)
- The Node bundle holds the engine, so it can be bundled again into one file. It has 131.4 KB (59.6 KB gzipped) and no longer
  reads `wasm_bg.wasm`. (R12)

### Fixed

- `?next=/home`, `?url=https://x.com/a` and `?t=12:30` have no errors in a URL. (R5)
- Names with characters outside the BMP, such as emoji, inside brackets and after `:`.
- `[[...slug]]` and `[[id]]` have the right key in `ParseParams`.
- A URL shorter than a template with a catch-all aborted the engine. It now gives an empty list.
- TypeScript projects in CommonJS with `module: node16` or `node18` can import the package, and the declarations do not
  need the DOM types. (R13)
- `NormalizePath` keeps the dots of static text (`/robots.txt`), and `ParseSearch` splits on `;` as the parser does.
- The inferred type of a declaration whose default holds a dot (`?v=1.5`, `?host=example.com`, `/[b=c.d]`) has the name and
  the type that the parser reads. `?host=example.com` was typed with the key `host=example`. (R6)
- Using the package before `initWasm()` gives an error that says so.
- `flatNodes` lost nodes in trees of more than 256 nodes.
- A static segment with `,`, `=` or `~` in the middle was cut, or marked the route as dynamic.

## [4.1.3] - 2026-11-04

### Added

- `AST#isDynamic` reports whether a route contains a dynamic segment (`:var`, `[id]`, `[...slug]`, `[[...slug]]` or `*`). The flag is computed by the Rust/WASM parser during parsing — no extra tree walk — and is rebuilt from the nodes by `AST.fromBuffer` / `Analyze.fromBuffer`.

## [4.1.2] - 2026-07-06

### Fixed

- Default values declared with `=` are now applied at runtime in instance mode. When a query parameter or path variable is omitted from the concrete URL, its `=default` is cast and returned instead of the key being dropped (e.g. template `?page.number=1` against `/users` yields `{ page: 1 }`, and `/users/:id.number=42` against `/users` yields `{ id: 42 }`). This aligns the runtime with the documented behavior and the inferred TypeScript types, which already treat a defaulted key as present.

## [4.1.1] - 2026-07-06

### Fixed

- Bundlers (webpack / Turbopack) failed to build `url-ast/browser` with `Module not found: Can't resolve 'wasm_bg.wasm'`. The wasm-bindgen glue's default `new URL('wasm_bg.wasm', import.meta.url)` was resolved statically relative to `dist/browser/browser.js`, where the binary does not live. The build now retargets that default to the shared `dist/wasm/wasm_bg.wasm` — without copying the 67 KB binary next to the bundle, so the browser bundle stays lightweight (single WASM artifact).

## [4.1.0] - 2026-07-06

### Added

- **Browser & edge support.** A new `url-ast/browser` entry runs the Rust/WASM engine without any Node components, via an async `initWasm(input?)` that loads the binary from a URL, `Response`, bytes or a compiled module.
- The raw WASM binary is now reachable at `url-ast/wasm/wasm_bg.wasm` for `?url`-style asset imports.
- `initWasm` and `isWasmAvailable` are exported from the root as well.

### Changed

- Serialization moved off the Node-only `Buffer` API onto web-standard `Uint8Array` / `DataView` / `TextEncoder` / `TextDecoder`, so the engine runs anywhere. `getBuffer()` now returns `Uint8Array` (a `Buffer` is one, so most callers are unaffected); `writeToBuffer` / `fromBuffer` widen their parameter from `Buffer` to `Uint8Array`.
- `package.json` conditional exports keep Node's zero-config synchronous init while bundlers resolve the browser build.

### Compatibility

- Fully backward compatible with v4.0.0 on Node. The only behavioral change is `getBuffer()` returning `Uint8Array` instead of `Buffer`.

## [4.0.0] - 2026-07-06

### Changed

- **Parsing engine rewritten in Rust and compiled to WebAssembly.** The scanner and AST builder now run in a Rust/WASM core; the TypeScript layer became a thin bridge that decodes the shared-memory buffer the engine returns.
- The published bundle is **Node-targeted**: the WASM module (`dist/wasm/wasm_bg.wasm`) is loaded synchronously at import via `node:fs`. Node **≥ 20** is required.
- Benchmark suite replaced — it now measures the raw WASM engine instead of the old TypeScript parser.

### Added

- `dist/wasm/` component in the distribution, produced by `cargo build` → `wasm-bindgen --target web` → `wasm-opt` (see `scripts/build-wasm.sh`).
- CI compiles the WASM engine before running type-check, lint and tests.

### Removed

- Stale `PUBLISHING` guide and the obsolete `wasm` dev dependency.

### Compatibility

- **No source changes required.** Template syntax and the public API (`Analyze`, `AST`, `parse`, `parseAndAnalyze`, `ErrorLog`) are unchanged from v3.

## [3.0.1] - 2026-03-30

### Changed

- Updated the README and added a sourcemap to the published npm package.

## [3.0.0] - 2026-03-25

### Added

- Type annotation syntax using the `.` operator in path segments and query parameters (e.g., `/users/:id.number` and `?page.number`).
- `=` operator as a default value initializer for variables and query parameters (in conjunction with `.type`, when applicable).
- `~` operator to mark parameters or segments as optional (possibly `undefined`), e.g., `/posts/[~slug]`.
- Enumerated type support in inference (`enum[...]` / `enum`).
- `src/types/ast.ts` types module with AST structure and JSON formats (`NodeJSON`, `ASTJSON`, etc.) aligned with more standard AST conventions.
- Build process migrated to **esbuild** (CJS/ESM), targeting **ES2024**, with an auxiliary bundle for `decodeURL` (since `decodeURL` previously contained thousands of `\n` characters).

### Changed

- The AST has been **redesigned**: the tree now uses stronger abstractions (node types and internal expressions), rather than mirroring each operator/token in an overly granular way.
- Grammar delimiters and symbols reorganized: `Delimiters` and `EncodingSymbols` were replaced by `ParameterDelimiters`, `DynamicVariableDelimiters`, `GeneralDelimiters`, `Operators`, and `CatchAllExpression`.
- Internal expressions renamed/restructured (e.g., `Null` → `None`, `Value` → `Type`, new states for dynamic and *catch-all* segments); `ContentTypes.Array` numerically adjusted.
- TypeScript inference for `ParseParams` / `ParseSearch` / `TypeMap` updated to support the new syntax (`.type`, `=default`, `~`, and `enum`).
- Renamed the `displayErrors()` method to `formatErrors()` in the `Analyze` class and types.
- Renamed the `display()` method to `toString()` in the `AST` and `ErrorLog` classes, adopting a more language-native standard for string conversion.

### Removed

- The old syntax that **only** used `=` for type annotations in path parameters (e.g., `:id=number`); the typing role has migrated to `.`.