<div align="center">

<img src=".github/assets/banner.webp" alt="url-ast, beside a red blood cell made of routes. The template /users/:id.number gives { id: number }." width="100%">

<a href="https://www.npmjs.com/package/url-ast"><img src="https://img.shields.io/npm/v/url-ast?style=for-the-badge&amp;labelColor=1c0408&amp;color=dc1f3a&amp;logo=npm&amp;logoColor=ff3b52" alt="npm version"></a> <a href="https://github.com/AsterFlow/url-ast/blob/main/LICENSE"><img src="https://img.shields.io/npm/l/url-ast?style=for-the-badge&amp;labelColor=1c0408&amp;color=b3152b" alt="License"></a> <a href="https://github.com/AsterFlow/url-ast"><img src="https://img.shields.io/github/stars/AsterFlow/url-ast?style=for-the-badge&amp;labelColor=1c0408&amp;color=dc1f3a" alt="Stars"></a> <a href="https://github.com/AsterFlow/url-ast/commits/main"><img src="https://img.shields.io/github/last-commit/AsterFlow/url-ast?style=for-the-badge&amp;labelColor=1c0408&amp;color=b3152b" alt="Last commit"></a>
<br>
<a href="https://github.com/anomalyco/blood"><img src="https://img.shields.io/badge/made_with-Blood-dc1f3a?style=for-the-badge&amp;labelColor=1c0408&amp;color=dc1f3a&amp;logo=data:image/svg%2bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjI4MCAyODggNDY0IDQ2MyI%2BPHBhdGggZmlsbD0iI2ZmM2I1MiIgZD0iTTQ5NC43NSAzMDcuMzdhMjAgMjAgMCAwIDEgMzQuNSAwTDY0OC4yNCA1MDkuOTlhMTU4IDE1OCAwIDEgMS0yNzIuNDggMFoiLz48L3N2Zz4%3D" alt="Made with Blood"></a> <a href="https://webassembly.org"><img src="https://img.shields.io/badge/runs_on-WebAssembly-b3152b?style=for-the-badge&amp;labelColor=1c0408&amp;color=b3152b&amp;logo=webassembly&amp;logoColor=ff3b52" alt="WebAssembly"></a> <a href="https://www.typescriptlang.org"><img src="https://img.shields.io/badge/types-TypeScript-dc1f3a?style=for-the-badge&amp;labelColor=1c0408&amp;color=dc1f3a&amp;logo=typescript&amp;logoColor=ff3b52" alt="TypeScript"></a>

<p>
  <strong>Describe the URL once in a template. Read its values with their types.</strong>
  <br>
  <sub>The rules run in an engine written in <a href="https://github.com/anomalyco/blood">Blood</a> and compiled to WebAssembly.</sub>
</p>

<p>
  <a href="https://asterflow.github.io/url-ast/guide/start"><strong>Get started</strong></a> ·
  <a href="https://asterflow.github.io/url-ast/playground"><strong>Playground</strong></a> ·
  <a href="https://asterflow.github.io/url-ast/reference/api"><strong>API</strong></a> ·
  <a href="https://asterflow.github.io/url-ast/pt-BR/"><strong>Português</strong></a>
</p>

<a href="https://github.com/AsterFlow/url-ast"><img src="https://img.shields.io/badge/Leave%20a%20Star%20🩸-1c0408?style=for-the-badge" alt="Leave a star"></a>

</div>

---

## 💉 Install and read

```sh
npm install url-ast
```

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number?~tab')
const request = template.parse('/users/42?tab=orders')

request.getParams() // { id: 42 }
request.getSearchParams() // { tab: "orders" }
```

TypeScript knows that the first value is a number and that the second may be missing, because `~` marks it as optional.

A URL such as `/users/abc` is refused: the read throws an error with a code, the name of the parameter and its position. A mistake in the template does not throw; it is listed in `template.errors`.

It runs on Node 20 or later, Bun, Deno and browsers, and has no dependencies. In a browser, [start its WebAssembly part](https://asterflow.github.io/url-ast/guide/browser) before the first read.

## 🩸 Speed

Nanoseconds to read the path and the query of one request, `/users/1000/posts/hello-world?page=10&q=searchterm`. Lower is better.

| Library | Node 26 | Bun 1.4 |
| --- | ---: | ---: |
| **url-ast 6 (Blood)** | **345** | **287** |
| fast-querystring | 819 | 962 |
| Native `URL` | 1,162 | 1,150 |
| query-string | 1,954 | 1,496 |
| qs | 2,079 | 1,837 |
| url-parse | 2,838 | 2,661 |

The other libraries have no templates, so each one got the extra code that gives the same result. For only the query, or for splitting a whole URL, [some of them are faster](https://asterflow.github.io/url-ast/project/performance).

## 🧭 What it does not do

url-ast does not choose which route a URL belongs to, so [use it beside your router](https://asterflow.github.io/url-ast/guide/server). It does not build URLs either.

## 📖 Documentation

The site is in [English](https://asterflow.github.io/url-ast/) and [Brazilian Portuguese](https://asterflow.github.io/url-ast/pt-BR/).

- [Get started](https://asterflow.github.io/url-ast/guide/start)
- [Guide on one page](https://github.com/AsterFlow/url-ast/blob/main/GUIDE.md), also in the package, for people and AI agents
- [Template syntax](https://asterflow.github.io/url-ast/reference/syntax)
- [Error codes](https://asterflow.github.io/url-ast/reference/codes)
- [Playground](https://asterflow.github.io/url-ast/playground), which reads your template and URL in the page
- [Move from 5 to 6](https://asterflow.github.io/url-ast/project/upgrade)

To change the code, read [Contribute](https://asterflow.github.io/url-ast/project/contribute). [CHANGELOG.md](https://github.com/AsterFlow/url-ast/blob/main/CHANGELOG.md) lists the changes of each version.

## 📄 License

[MIT](https://github.com/AsterFlow/url-ast/blob/main/LICENSE)
