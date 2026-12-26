---
description: "How do I install url-ast and read my first typed value?"
---

# Get started

By the end of this page you can read typed values from the path of a URL and from its query, the part after `?`.

## Install

::: code-group

```sh [npm]
npm install url-ast
```

```sh [bun]
bun add url-ast
```

```sh [pnpm]
pnpm add url-ast
```

:::

The package runs on Node 20 or later, Bun and Deno, with `import` or `require`. It includes its TypeScript types and has no dependencies. A browser needs [one more step](/guide/browser).

These pages describe version 6, which is not on npm yet. Until it is, the command above installs 5.0.0, which has no `Template`. [What changed](/project/upgrade) compares the two.

## Read a URL

Create a template and read a URL with it:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number?~tab')
const url = template.parse('/users/42?tab=photos')

console.log(url.getParams()) // { id: 42 }
console.log(url.getSearchParams()) // { tab: "photos" }
```

## What happened

### The template

The first text is the template. It describes the shape of a URL and names the values in it. The path is made of segments, the pieces between two slashes.

| Piece | Meaning |
| --- | --- |
| `/users` | fixed text |
| `/:id` | takes the second segment and names it `id` |
| `.number` | converts that value to a number |
| `?` | starts the query |
| `~tab` | reads the key `tab`; the `~` makes it optional |

### The URL

The second text is a real URL. It comes with the template that reads it.

### The values

The path and the query are read by separate calls:

| Call | Returns |
| --- | --- |
| `getParams()` | the values of the path |
| `getSearchParams()` | the values of the query |

A value that does not fit its type makes the call throw an error. The path `/users/ana` would do that here, because `ana` is not a number. [Errors](/guide/errors) shows how to catch it.

### The types

TypeScript reads the template too. The number is ready for arithmetic, and the optional key may be `undefined`:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number?~tab')
const url = template.parse('/users/42')

const id: number = url.getParams().id
const tab: string | undefined = url.getSearchParams().tab

console.log(id + 1, tab) // 43 undefined
```

## Keep the template

Create each template once and use it for every URL, so that its text is read only once:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number')

console.log(template.parse('/users/42').getParams()) // { id: 42 }
console.log(template.parse('/users/7').getParams()) // { id: 7 }
```

url-ast does not decide which template belongs to a URL. That is the work of a router, and [the two fit together](/guide/server).

## Next steps

- [Templates](/guide/templates): optional parts, the rest of a path, the query and the fragment.
- [Types and defaults](/guide/types): what each type accepts and what an absent value gives.
- [Errors](/guide/errors): which errors exist and when they appear.
