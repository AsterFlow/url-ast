# Engineering

## Architecture

```
src/controllers/Analyze.ts, AST.ts   public API, JS values, lazy tree
src/wasmBridge.ts                    one function per engine call; decodes the answer; restarts a trapped engine
dist/wasm/                           engine built from wasm/
  wasm/bridge.rs                     exports; every answer is written to one shared buffer
  wasm/controllers/ast.rs            template parser
  wasm/controllers/url.rs            URL parser
  wasm/controllers/analyze.rs        parameters, query, casts
```

The template and the URL have separate parsers because they are different languages. The URL
parser knows five delimiters, so no text in a request can become a declaration.

Both parsers are loops. The grammar has no nesting (a segment holds one declaration, a query item is
one declaration, a fragment is text), so the tree has at most two levels and no input can make
the engine recurse.

All callers of a process share one WebAssembly instance. If the engine ever traps, `runEngine` in
`src/wasmBridge.ts` replaces the instance before it throws an `Error` with the trap as `cause`: the
failure stays in one call.

## Requirements of version 5

Quality characteristics are those of ISO/IEC 25010. Numbers were measured on 2 December 2026, on
Linux x64, with Bun 1.4.0 and Node 26.7.0, against the published 4.1.3.

| # | Requirement | Characteristic | Verified by | 4.1.3 | 5.0.0 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| R1 | Any input of 16 KB is answered, and the next request is answered correctly | Reliability, security | `test/hostile-input.test.ts` | `/u/1` and 2,183 `?` disabled the parser until the process restarted | 1,000,000 random inputs and 369 inputs of 16 KB, each followed by a plain request: 0 failures |
| R2 | A trap in the engine affects one call only | Fault tolerance | `test/hostile-input.test.ts` | every later call failed | the next call works |
| R3 | Reading a hostile 16 KB input takes linear time | Performance efficiency | `test/hostile-input.test.ts`, `bun run benchmark:adversarial` | not measured | slowest of 24 repeated units, each with and without an escape at the end: 3.8 ms for a request, 6.6 ms for a template |
| R4 | A path value of a URL is returned whole, whatever characters it has | Functional correctness | `test/concrete-url.test.ts` | `/u/~me` gave `me`; `/u/a;b=1` gave `a` | the text of the segment |
| R5 | An ordinary URL has no errors | Functional correctness | `test/concrete-url.test.ts` | `?url=https://x.com/a` gave 2 errors | none |
| R6 | The inferred type of every accepted template form is its run-time value | Functional correctness, usability | `test/controller.parser.query-slash.test.ts` | `[[id.number]]` and `[[...slug]]` had a wrong key | same names and types |
| R7 | The package installs next to any TypeScript version | Compatibility | `npm install` of the packed file with TypeScript 7 | `ERESOLVE` | installs |
| R8 | No regression on the read of a request | Performance efficiency | script below | 6.5 µs | 3.0 µs |
| R9 | A refused value is identified without reading its message, which holds neither the URL nor control characters | Usability, security | `test/controller.analyze.errors.test.ts` | an `Error` without `code`, with the URL and ANSI colors in the message | `ErrorLog` with `code`, `start`, `end`, `param` |
| R10 | A value whose type is not optional is present | Functional correctness | `test/controller.analyze.errors.test.ts` | the key was absent | `E_MISSING_PARAM` |
| R11 | A parameter is read from the segment a router matched for it | Functional correctness | `test/concrete-url.test.ts` | `/users//edit` with `/users/:id/edit` gave `id: 'edit'` | refused |
| R12 | An application bundled into one file runs on Node | Portability | `test/package.test.ts` | `TypeError: Cannot read properties of undefined` at the first parse | runs alone in an empty directory, ESM and CommonJS |
| R13 | The declarations compile in ESM and CommonJS, without the DOM types | Compatibility | `test/package.test.ts` | TS1479 in CommonJS | no errors with `node16`, `node18` and `nodenext` |

R3 has one more measure, because the benchmark repeated a single unit and missed it: `/x?`, 8,000 times `a&`
and `%41`, read by `getSearchParams()` without a template on Node, best of 5. 4.1.3 takes 2.7 ms, and 5.0.0 1.8 ms.
From 4,000 to 16,000 characters the time goes from 0.5 ms to 1.8 ms.

R8 is `new Analyze(url).setParser(template).getParams()` with
`/users/:id.number/posts/:slug?page.number=1&q`, on Node, best of 15 rounds of 30,000 calls. The
same script measured `getPathname()` at 1.9 µs and 0.4 µs, `getSearchParams()` without a template
at 2.6 µs and 1.0 µs, and parsing that template at 2.1 µs and 2.7 µs: it now checks the names too, once per
route.

## Build

```bash
rustup component add rust-src
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.117
bun install
bun run build          # engine, bundles and types in dist/
```

Tests import the sources in `src/` and the engine in `dist/wasm/`: after a change in `wasm/`, run
`bun run build:wasm` before them.

| | Local | CI and npm |
| :--- | :--- | :--- |
| Rust | the active toolchain, when 1.93.1 is not installed | 1.93.1 |
| `wasm-opt` | skipped when it is not installed | `wasm-opt -Oz` |
| Engine size | 85,117 bytes (Rust 1.99, without `wasm-opt`) | smaller; 4.1.3 was published with 68,232 bytes |

The two binaries have the same behaviour and different bytes. CI builds the engine, runs the
linter, the type check, the tests and the fuzz on the binary it built.

`scripts/build-wasm.sh` passes `--experimental-reset-state-function` to wasm-bindgen, which
generates the function that replaces the instance. That function does not clear the cache the
glue uses for a returned `String`, so every export returns a view instead. Keep both in mind when
the pinned wasm-bindgen version changes; the engine restart tests cover them.

## Checks

```bash
bun run lint
bun run type-check
bun test
bun run test:fuzz              # 1,000,000 random inputs
bun run benchmark:adversarial  # time per hostile input
bun run benchmark              # rewrites BENCHMARK.md
```

## Release

Create a GitHub release with the tag `v<version>`, or run the publish workflow. A prerelease such as
`5.1.0-beta.0` is published under its own dist-tag (`beta`), never as `latest`. Running the workflow again
for a version that is already on npm does nothing.
