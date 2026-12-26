# url-ast

url-ast reads typed parameters from a URL. You describe the URL once in a template, and TypeScript infers the names and types from it.

```sh
npm install url-ast
```

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number?~tab')
const request = template.parse('/users/42?tab=orders')

const { id } = request.getParams()
const { tab } = request.getSearchParams()

console.log(id + 1) // 43
console.log(tab) // orders
```

TypeScript knows that the first value is a number and that the second may be missing, because `~` marks it as optional.

A URL such as `/users/abc` is refused: the read throws an error with a code, the name of the parameter and its position.

It runs on Node 20 or later, Bun, Deno and browsers, and has no dependencies. In a browser, [start its WebAssembly part](https://asterflow.github.io/url-ast/guide/browser) before the first read.

## What it does not do

url-ast does not choose which route a URL belongs to, so [use it beside your router](https://asterflow.github.io/url-ast/guide/server). It does not build URLs either.

## Documentation

The site is in [English](https://asterflow.github.io/url-ast/) and [Brazilian Portuguese](https://asterflow.github.io/url-ast/pt-BR/).

- [Get started](https://asterflow.github.io/url-ast/guide/start)
- [Template syntax](https://asterflow.github.io/url-ast/reference/syntax)
- [Error codes](https://asterflow.github.io/url-ast/reference/codes)
- [Playground](https://asterflow.github.io/url-ast/playground), which reads your template and URL in the page
- [Move from 5 to 6](https://asterflow.github.io/url-ast/project/upgrade)

To change the code, read [Contribute](https://asterflow.github.io/url-ast/project/contribute). [CHANGELOG.md](https://github.com/AsterFlow/url-ast/blob/main/CHANGELOG.md) lists the changes of each version.

## License

[MIT](https://github.com/AsterFlow/url-ast/blob/main/LICENSE)
