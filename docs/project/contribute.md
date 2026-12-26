---
outline: [2, 3]
---

# Contribute

From a clone of the repository to a tested change. With the tools of the next section installed, these are all the commands:

```sh
git clone https://github.com/AsterFlow/url-ast.git
cd url-ast
bun install
bun run build
bun run test
```

## What you need {#what-you-need}

| Tool | Used for |
| --- | --- |
| [Bun](https://bun.sh) | installs the dependencies and runs the scripts and tests |
| Node 20 or later | some tests check the package in Node |
| [Blood 0.0.23](https://github.com/anomalyco/blood/releases/tag/v0.0.23) | the language of the engine, with its compiler |
| `clang` with the `wasm32` target | Blood calls it to produce the WebAssembly file |
| `wasm-ld`, from the LLVM project | links the engine |

### Install Blood {#install-blood}

1. Download the archive for your system from the release page.
2. Check it against `SHA256SUMS.txt`, from the same page.
3. Extract it and put that directory in your `PATH`.

Blood is pre-alpha, and a new version can change the language. For this reason the build refuses any version other than 0.0.23.

### Install clang and the linker {#install-clang}

On Ubuntu, one command installs both:

```sh
sudo apt install clang lld
```

### Tools in another place {#tool-paths}

A missing tool stops the build with a message that says how to install it. If you have the tool outside your `PATH`, give its path in an environment variable:

| Variable | Tool |
| --- | --- |
| `BLOOD` | Blood |
| `BLOOD_CC` | clang |
| `BLOOD_WASM_LD` | wasm-ld |

## Where things are {#where-things-are}

| Folder | Contents |
| --- | --- |
| `engine/` | every rule of the syntax, in Blood |
| `src/` | the public API, in TypeScript |
| `src/types/` | the inferred types |
| `test/` | tests of the public API |
| `bench/` | the [benchmark](/project/performance) |
| `docs/` | this site, in English and Portuguese |

### Main files {#main-files}

| File | What it does |
| --- | --- |
| `engine/template.blood` | reads templates |
| `engine/url.blood` | reads URLs |
| `engine/query.blood` | reads the query of a URL |
| `engine/syntax.blood` | finds the nodes of the syntax tree |
| `engine/cast.blood` | converts values to their types |
| `engine/errors.blood` | has the texts of the errors |
| `src/api.ts` | has the public classes |
| `src/tree.ts` | has the types of the nodes and builds the syntax tree |
| `src/bridge.ts` | talks to the engine |

### Change the syntax {#change-the-syntax}

A change in the template syntax needs at least two edits: the rule in the engine and the inferred type. A new value type needs more, and [AGENTS.md](https://github.com/AsterFlow/url-ast/blob/main/AGENTS.md) lists them. [How it works](/project/internals) explains how the two sides meet.

## Build {#build}

| Command | Result |
| --- | --- |
| `bun run build` | everything in `dist/`: the engine, the bundles for Node and browsers, and the type declarations |
| `bun run build:wasm` | only the engine |

Run the second one after each change in `engine/`. The tests read the built engine, so without this step they test the old one.

## Test {#test}

| Command | What it checks |
| --- | --- |
| `bun run test` | all tests |
| `bun run test:watch` | the same tests again after each change |
| `bun run test:coverage` | all tests, with a coverage report |
| `bun run test:fuzz` | 1,000,000 generated inputs, to find one that stops the engine |
| `bun run lint` | code style, and that no syntax rule is in `src/`, apart from the inferred types |
| `bun run type-check` | types |

A pull request to `main` runs all of these except the watch command, after a build.

### Results that changed {#parity}

One test, `test/parity.test.ts`, compares the values and errors with the published 5.0.0. Only the [nine changes of version 6](/project/upgrade) may differ, so it fails when your change alters another result that it covers. It does not cover every input: add a test for the one that you changed.

## This site {#this-site}

The site is made with VitePress and has its own dependencies. The playground uses the built engine, so run `bun run build` in the root first.

```sh
cd docs
bun install
bun run dev
```

To check the links, run `bun run build` in the same folder. It stops at a dead link.

### Two languages {#two-languages}

Each English page has a Portuguese page with the same path under `docs/pt-BR/`. Change both.

The changelog is different: the English page shows `CHANGELOG.md` from the root, and the Portuguese one is `docs/pt-BR/project/changelog.md`.

### Examples {#examples}

A code block marked `ts` must run as it is and state its output in comments; the tests run it. A fragment that cannot run alone uses another mark, such as `js`.

## Measurements {#measurements}

If your change can affect speed, run one of these. Install the other libraries first, with `bun install` in `bench/`.

| Command | What it measures |
| --- | --- |
| `bun run benchmark` | url-ast and the other libraries |
| `bun run benchmark:adversarial` | URLs and templates of 16 KB made to be slow; no line of the output should stand out |
| `bun run benchmark:site` | the numbers of the [Performance](/project/performance) page, which it updates |
