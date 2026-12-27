---
description: "How do I use it in a server or beside a router, and answer 400?"
---

# Use with a router or server

A router chooses which function answers a URL. url-ast does not do that: it reads the values once the function is chosen.

## Read a request

Servers that use the standard `Request` give you a complete URL. Pass it as it is:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number?~tab')
const request = new Request('https://example.com/users/42?tab=photos')

const url = template.parse(request.url)
console.log(url.getParams(), url.getSearchParams()) // { id: 42 } { tab: "photos" }
```

The positions in an error count from the start of the text you pass. To leave the host out of them, pass only the path and the query.

## Answer a request

Create the template outside the handler, the function that answers, and read the values inside it. In this server, the router of Bun chooses the handler:

```js
import { Template, ErrorLog } from 'url-ast'

const template = new Template('/users/:id.number')

Bun.serve({
	routes: {
		'/users/:id': (request) => {
			try {
				return Response.json(template.parse(request.url).getParams())
			} catch (error) {
				if (!(error instanceof ErrorLog)) throw error
				return Response.json({ code: error.code, param: error.param }, { status: 400 })
			}
		},
	},
})
```

The router answers the paths that it does not know:

| URL | Status | Body |
| --- | --- | --- |
| `/users/42` | 200 | `{"id":42}` |
| `/users/ana` | 400 | `{"code":"E_CAST_NUMBER","param":"id"}` |
| `/posts/42` | 404 | empty |

Limit the length of the URLs that your server accepts. A very long URL increases the memory that the process uses.

`getHostname()` does not say if an address is safe. Before your server opens a URL that came from outside, or redirects to it, compare `new URL(url).hostname` with a list of hosts that you accept.

A decoded value can hold `/`, `..` or the character zero: `/files/..%2Fkey` gives `"../key"`. Check it before you use it as the name of a file.

## Let the router choose the route

Keep the router pattern for the choice and the template for the values.

### Find the route with Reminist

[Reminist](https://asterflow.github.io/Reminist/) is a router made by the same author. Store a template in each route. Its `match` method, from version 2.1, finds the route of a URL and leaves the values for url-ast to read:

```ts
import { Reminist } from 'reminist'
import { Template } from 'url-ast'

const router = new Reminist({ keys: ['GET'] })
	.add('GET', '/users/:id', new Template('/users/:id.number?~tab'))
	.add('GET', '/files/*', new Template('/files/[...path]'))

const url = '/users/42?tab=photos'
const request = router.match('GET', url)?.store.parse(url)

request?.getParams() // { id: 42 }
request?.getSearchParams() // { tab: "photos" }
```

When no route answers, `match` returns `null` and `request` is `undefined`: answer 404. To also store the function that answers, pass an object with both, such as `{ template, handler }`.

### Write the path twice

With any router, register the path in the router, in its own syntax. In the handler, use a template for the same path, and add the types and the query.

### Keep the prefix equal

Segments are read by position, so the template must describe the path that you pass to it. If the router removes a prefix such as `/api`, leave it out of the template. If the router keeps it, the template needs it too.

## A server with `node:http`

In Node, `request.url` holds only the path and the query. Pass it as it is.

```js
import { createServer } from 'node:http'
import { Template, ErrorLog } from 'url-ast'

const template = new Template('/users/:id.number')

createServer((request, response) => {
	try {
		response.end(JSON.stringify(template.parse(request.url).getParams()))
	} catch (error) {
		const isBadUrl = error instanceof ErrorLog
		response.statusCode = isBadUrl ? 400 : 500
		response.end(isBadUrl ? JSON.stringify({ code: error.code, param: error.param }) : '')
	}
}).listen(3000)
```

This server has no router, so it also answers `/posts/42` as if it were a user. [The last section](#why-it-cannot-choose-the-route) explains why.

An error that is not an `ErrorLog` is not the fault of the request, so the answer is 500.

`Deno.serve()` has no router either. It calls your function with a `Request`, so read `request.url` as in the [first example](#read-a-request).

## Why it cannot choose the route

Reading the values does not compare the fixed text of the template with the URL. Extra segments are ignored too:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number')

console.log(template.parse('/posts/42').getParams()) // { id: 42 }
console.log(template.parse('/users/42/photos').getParams()) // { id: 42 }
```

### Compare the fixed text

`getStaticProps()` does compare it. It returns the values of the path as strings, without conversion, or `{}` when the path does not match:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number')

console.log(template.parse('/users/42').getStaticProps()) // { id: "42" }
console.log(template.parse('/posts/42').getStaticProps()) // {}
```

### An empty result is not always a mismatch

This is why the call cannot replace a router. A path that matches also gives `{}` in these cases:

| Template | URL | Reason |
| --- | --- | --- |
| `/users` | `/users` | the template has no parameters |
| `/users/:~id` | `/users` | the optional value is absent |
| `/list/:page.number=1` | `/list` | this call does not use the default |
| `/files/*` | `/files/a` | a wildcard returns nothing |
