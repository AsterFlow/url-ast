---
description: "How do I describe parameters, optional values, defaults, lists and the rest of a path?"
---

# Templates

A template describes the path, the query and the fragment of a URL. This page shows how to write each part.

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:name/posts/:post.number?~lang')
const url = template.parse('/users/ana/posts/7?lang=en')

console.log(url.getParams()) // { name: "ana", post: 7 }
console.log(url.getSearchParams()) // { lang: "en" }
```

The URL can also be a complete address, such as `https://example.com/users/ana/posts/7`. Its protocol, host and port are not compared with the template.

Start the template with a slash. Without it, the first piece is read as the host, and no error appears: `users/:id` takes the wrong segment.

A mistake in a template throws nothing. It goes to the list `template.errors`, which you can [check when your program starts](/guide/errors#check-your-templates).

## Path parameters

### Name a segment

A parameter takes one segment and gives it a name. There are two ways to write it, with the same meaning:

| Form | With a type |
| --- | --- |
| `:id` | `:id.number` |
| `[id]` | `[id.number]` |

Without a type, the value is a string.

### One parameter per segment

A segment is either fixed text or one parameter. A name followed by a dot asks for a type, so `/files/:name.json` puts an error in `template.errors`: there is no type called `json`.

To read a file name, take the whole segment and split it afterwards:

```ts
import { Template } from 'url-ast'

const template = new Template('/files/:name')

console.log(template.parse('/files/report.pdf').getParams()) // { name: "report.pdf" }
```

### Encoded text

Values are decoded, so `%20` becomes a space:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:name')

console.log(template.parse('/users/ana%20maria').getParams()) // { name: "ana maria" }
```

### Fixed text

Fixed text holds a place in the path, but it is not compared with the URL. Choosing the template is the work of a router, as [Use with a router or server](/guide/server) explains.

## Optional parts

Write `~` before the name. When the value is absent, so is its key:

```ts
import { Template } from 'url-ast'

const template = new Template('/docs/:~page')

console.log(template.parse('/docs/install').getParams()) // { page: "install" }
console.log(template.parse('/docs').getParams()) // {}
```

In brackets, `[~page]` and `[[page]]` are both optional.

### Put them last

Segments are read by position. An optional parameter before fixed text can take the wrong segment:

```ts
import { Template } from 'url-ast'

const template = new Template('/:~lang/about')

console.log(template.parse('/about').getParams()) // { lang: "about" }
```

## Take the rest of the path

A catch-all is a parameter that takes every segment that is left, as a list. Write three dots before its name, in brackets:

```ts
import { Template } from 'url-ast'

const template = new Template('/files/[...path]')

console.log(template.parse('/files/2026/report.pdf').getParams()) // { path: [ "2026", "report.pdf" ] }
console.log(template.parse('/files').getParams()) // { path: [] }
```

With nothing left, the list is empty and no error is thrown. Double brackets, as in `[[...path]]`, give the same results.

### Ignore the rest

Use `*` when more segments may follow and you do not need them. This wildcard returns nothing:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id/*')

console.log(template.parse('/users/42/photos/7').getParams()) // { id: "42" }
```

### Only at the end

A catch-all or a wildcard must be the last part of the path. Anything after it, as in `/files/[...path]/edit`, puts an error in `template.errors`.

## Query

Write the keys after `?`, separated by `&`:

```ts
import { Template } from 'url-ast'

const template = new Template('/search?q&page.number=1&~lang')

console.log(template.parse('/search?q=url').getSearchParams())
// { q: "url", page: 1 }

console.log(template.parse('/search?lang=en&page=2&q=url').getSearchParams())
// { lang: "en", page: 2, q: "url" }
```

Each key says what happens when the URL does not have it:

| Key | When it is absent |
| --- | --- |
| `q` | reading the query throws an error |
| `page.number=1` | the value is `1` |
| `~lang` | the result has no such key |

[Types and defaults](/guide/types) covers the types and the values after `=`.

### How keys are matched

The order of the keys in the URL does not matter.

| In the URL | Result |
| --- | --- |
| a key that the template does not name | ignored |
| the same name in another letter case, such as `Q` for `q` | a different key |
| a key that repeats | the last value wins; [lists](/guide/types#lists) keep all of them |

### Spaces

Only `%20` becomes a space, and a plus sign stays a plus sign:

```ts
import { Template } from 'url-ast'

const template = new Template('/search?q')

console.log(template.parse('/search?q=url%20parser').getSearchParams()) // { q: "url parser" }
console.log(template.parse('/search?q=url+parser').getSearchParams()) // { q: "url+parser" }
```

Build links with `encodeURIComponent()`, which writes a space in the form that url-ast reads.

### Spaces from a form {#spaces-from-a-form}

HTML forms and the `URLSearchParams` class write a space as `+`, and a typed plus sign as `%2B`. To read what they send, replace each `+` in the query first:

```ts
import { Template } from 'url-ast'

const template = new Template('/search?q')
const { pathname, search } = new URL('https://example.com/search?q=url+parser')

const url = template.parse(pathname + search.replaceAll('+', '%20'))
console.log(url.getSearchParams()) // { q: "url parser" }
```

## Fragment

The fragment is the part after `#`. The template gives it a name, and the value is always a string:

```ts
import { Template } from 'url-ast'

const template = new Template('/guide#section')

console.log(template.parse('/guide#install').getFragment()) // { section: "install" }
console.log(template.parse('/guide').getFragment()) // {}
```

### When it is absent

The result is an empty object, as in the last line above. The TypeScript type still says that the key is there, so check the value before you use it.

### On a server

Browsers do not send the fragment to servers. Read it in code that runs in the page, or in links that you receive as text.

## Coming from another router

Some forms from other libraries mean something else here. Several of them give no error, so check them when you copy routes.

| You have | Write | If you leave it as it is |
| --- | --- | --- |
| `:id?` | `:~id` | error in `template.errors` |
| `:id(\d+)` | `:id.number` | error in `template.errors` |
| `{id}`, `<id>`, `$id` | `:id` | no error; it is fixed text and returns nothing |
| `*path`, `{*path}` | `[...path]` | no error; returns nothing |
| `:path*` | `[...path]` | no error; reads only one segment |
| `:path+` | `[...path]` | no error; reads one segment, named `path+` |

You can [check all your templates](/guide/errors#check-your-templates) with a few lines. The full list of forms is in [Template syntax](/reference/syntax).

## Read a URL without a template

Use `parseUrl()`. Colons and brackets have no special meaning in its path.

```ts
import { parseUrl } from 'url-ast'

const url = parseUrl('https://example.com:8443/posts?tag=new&tag=url#top')

console.log(url.getHostname(), url.getPort(), url.getPathname()) // example.com 8443 /posts
console.log(url.getSearchParams().get('tag')) // [ "new", "url" ]
console.log(url.getFragment()) // top
```

### What it returns

Without a template there are no names and no types:

| Call | Returns |
| --- | --- |
| `getSearchParams()` | a `Map` of strings, with a list for a key that repeats |
| `getFragment()` | the text of the fragment |
