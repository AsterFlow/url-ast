---
description: "How do I start the engine in a browser, a bundler or an edge runtime?"
---

# Browser and edge

The rules of url-ast live in an engine, a WebAssembly (WASM) file that browsers and servers can run. In Node, Bun and Deno the engine starts at import. In a browser, your code loads it first. The same goes for some edge runtimes, servers that run close to the user, such as Cloudflare Workers.

With Vite:

```js
import { Template, initWasm } from 'url-ast'
import engine from 'url-ast/wasm/wasm_bg.wasm?url'

initWasm(engine).then(() => {
	const template = new Template('/users/:id.number')
	console.log(template.parse('/users/42').getParams()) // { id: 42 }
})
```

The `?url` at the end of the import is a Vite feature. It copies the file to the built site and gives its address. Always pass it: without the address, the development server of Vite does not find the engine. This was tested with Vite 5.

The build of Vite 5 refuses `await` outside a function, so the example uses `.then()`. To write `await initWasm(engine)` at the top of a module, set `build.target` to `'esnext'`.

## Start the engine once

Call `initWasm()` when the page starts, and wait for it before you read a value or `errors`. You can create templates before that, at the top of a module. Later calls return at once.

### Know if it is ready

`isWasmAvailable` is `true` after the engine starts.

### Code that also runs on a server

The same code works when a server renders the page. In Node the engine is already running, so `initWasm()` has nothing to do.

### Choose the browser version

A bundler is the tool that joins your files for the browser. It picks the browser version of the package by itself. To choose it yourself, change the import path; the names are the same.

| Import from | You get |
| --- | --- |
| `url-ast` | the version for the place where the code runs |
| `url-ast/browser` | always the browser version |

## Other bundlers and plain files

Copy the engine to a folder that your site serves:

```sh
cp node_modules/url-ast/dist/wasm/wasm_bg.wasm public/
```

Then pass its address:

```js
import { initWasm } from 'url-ast'

await initWasm('/wasm_bg.wasm')
```

Copy it again when you update url-ast. The code and the engine must come from the same version.

### A page without a bundler

This page also needs the code, so copy it to the same folder:

```sh
cp node_modules/url-ast/dist/browser/browser.js public/url-ast.js
```

Import it from a module script:

```html
<script type="module">
	import { Template, initWasm } from '/url-ast.js'

	await initWasm('/wasm_bg.wasm')
	const template = new Template('/users/:id.number')
	console.log(template.parse('/users/42').getParams()) // { id: 42 }
</script>
```

### The type of the file

The server should send the engine with the type `application/wasm`, so that it starts sooner. With another type it still works.

## Edge runtimes

Cloudflare Workers and Vercel Edge were not tested yet. If your runtime gives an imported `.wasm` file as a `WebAssembly.Module`, the engine already compiled, this code should work:

```js
import { Template, initWasm } from 'url-ast/browser'
import engine from 'url-ast/wasm/wasm_bg.wasm'

await initWasm(engine)
```

## When the start fails

The promise of `initWasm()` rejects when the engine cannot start. You can call it again, for example with another address.

| Message | Cause | Fix |
| --- | --- | --- |
| `The url-ast engine is not ready` | a value was read before the engine started | wait for `initWasm()` first |
| `the engine could not be fetched (HTTP 404)` | the address is wrong | open the address in the browser and correct it |
| `expected magic word 00 61 73 6d` | the server answered with an HTML page instead of the engine | correct the address; in Vite, pass the `?url` import |
| `violates the following Content Security policy directive` | the security policy of the page blocks WebAssembly | add `'wasm-unsafe-eval'` to `script-src` |

The last two texts are from Chrome. Other browsers use different words.
