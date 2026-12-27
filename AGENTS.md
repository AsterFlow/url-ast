# Work on url-ast

url-ast reads typed values from URLs. The rules are in `engine/`, written in Blood and compiled to WebAssembly; `src/` is the TypeScript around it. Tools, folders and commands: [docs/project/contribute.md](docs/project/contribute.md). To use the library, read [GUIDE.md](GUIDE.md).

## Commands

| Command | When |
| --- | --- |
| `bun run build:wasm` | after each change in `engine/`; the tests read the built engine |
| `bun run build` | before you test `dist/mjs`, `dist/cjs` or the package: they read a compressed copy of the engine, `dist/cjs/engine.js` |
| `bun run test`, `bun run lint`, `bun run type-check` | before you finish |
| `bun install && bun run build`, in `docs/` | after a change in the site; it reads `dist/`, so run `bun run build` first |

## Rules

- Passing tests do not prove that the results are the same. Add a test with the exact input that you changed.
- Write syntax rules in `engine/`, never in `src/`. Only `src/types/` repeats them, for inference.
- Change the English page in `docs/` and the Portuguese one in `docs/pt-BR/` together.
- Page examples in `ts` run, and the comment after each call is compared with its result. Use `js` for a fragment.
- `Analyze` is deprecated. Write examples with `Template`, `parse()` and `parseUrl()`.

## A new value type

`test/type-names.test.ts` fails until most of these know the type: `engine/syntax.blood`, `type_of` and `cast_of` in `engine/template.blood`, `engine/cast.blood`, the short path for numbers in `store` of `engine/program.blood`, the "Allowed" texts in `engine/errors.blood`, `type_name` in `engine/render.blood`, `TypeName` and `typeNames` in `src/tree.ts`, `TypeMap` in `src/types/analyze.ts`, `GUIDE.md`, and the pages `guide/types`, `reference/syntax` and `reference/codes`.
