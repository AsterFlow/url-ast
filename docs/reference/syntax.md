---
description: "What does every form of a template mean, with a URL and its result?"
outline: [2, 3]
---

# Template syntax

Every form that a template accepts, with a URL and the result of each. To learn them one task at a time, read [Templates](/guide/templates).

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number?~tab#section')
const url = template.parse('/users/42?tab=info#top')

console.log(url.getParams()) // { id: 42 }
console.log(url.getSearchParams()) // { tab: "info" }
console.log(url.getFragment()) // { section: "top" }
```

The tables show the result of the method for that part of the URL. A result that starts with `E_` is the [code of the error](/reference/codes) that the method throws.

## Whole shape {#shape}

A template describes the shape of a URL and names its values. It has the parts of a URL, in the same order, and every part is optional.

```txt
https://example.com:8443 /users/:id.number ?page.number=1&~q #section
origin                   path              query             fragment
```

### Segments {#segments}

The path is made of segments, the pieces between two slashes. A segment is either plain text or one parameter, never both.

### First slash {#first-slash}

Start a path with a slash. Without it, the first piece is read as the host: `users/:id` has the host `users`.

### Origin {#origin}

A template can have a protocol, a host and a port. They are kept, but they are not compared with those of the URL.

### Order inside a parameter {#order}

Only the name is required. The other marks always come in this order:

```txt
~name.type=default
```

## Characters with a meaning {#characters}

| Character | Meaning in a template | Example |
| --- | --- | --- |
| `/` | separates segments | `/users/me` |
| `:` | starts a parameter | `/users/:id` |
| `[` `]` | enclose a parameter, or the list of an `enum` | `/users/[id]` |
| `[[` `]]` | enclose an optional parameter | `/users/[[id]]` |
| `~` | before the name: the parameter is optional | `/users/:~id` |
| `.` | after the name: starts the type | `/users/:id.number` |
| `=` | starts the default value | `/users/:id=me` |
| `...` | before the name, in brackets: takes the rest of the path | `/files/[...path]` |
| `*` | as a segment: accepts the rest of the path | `/files/*` |
| `?` | starts the query | `/search?q` |
| `&` `;` | separate query parameters | `/search?q&page` |
| `#` | starts the fragment | `/guide#section` |

## Path {#path}

The results in this section come from `getParams()`.

### Static text {#static}

Text without a mark takes one segment and gives no value. It is not compared with the URL, as the last row shows; [Use with a router or server](/guide/server) explains what to do.

| Template | URL | Result |
| --- | --- | --- |
| `/users/me` | `/users/me` | `{}` |
| `/users/:id` | `/users/42/` | `{ id: "42" }` |
| `/users/:id` | `/orders/42` | `{ id: "42" }` |

These characters are refused in static text:

| Refused | Why |
| --- | --- |
| `:` `[` | they start a parameter, which needs its own segment |
| `&` `;` | they belong to the query |
| `~`, at the start of a segment | it makes a parameter optional, as in `:~id` |
| `//` | there is an empty segment between the two slashes |

To write one of these characters as text, encode it: `%3A` for `:`, `%5B` for `[`, and `%7E` for a `~` at the start of a segment. `/a%3Ab/:id` describes the path `/a:b/42`.

### Required parameter: `:name` or `[name]` {#required}

Takes one segment. Both forms give the same result, and the call throws when the segment is absent.

| Template | URL | Result |
| --- | --- | --- |
| `/users/:id` | `/users/42` | `{ id: "42" }` |
| `/users/[id]` | `/users/42` | `{ id: "42" }` |
| `/users/:id/posts/:post` | `/users/ana/posts/7` | `{ id: "ana", post: "7" }` |
| `/users/:id` | `/users` | `E_MISSING_PARAM` |
| `/users/:id` | `/users/` | `E_MISSING_PARAM` |

### Optional parameter: `:~name`, `[~name]` or `[[name]]` {#optional}

May be absent, and then it has no key in the result. The three forms mean the same.

| Template | URL | Result |
| --- | --- | --- |
| `/users/:~id` | `/users/42` | `{ id: "42" }` |
| `/users/:~id` | `/users` | `{}` |
| `/users/[~id]` | `/users` | `{}` |
| `/users/[[id]]` | `/users` | `{}` |

Parameters are filled by position, from left to right. In the next table, the only segment goes to the optional parameter and the required one is missing:

| Template | URL | Result |
| --- | --- | --- |
| `/:~a/:b` | `/1` | `E_MISSING_PARAM` |

Only a parameter can be optional, in the path or in the [query](#query). Fixed text cannot: `/~v1/users/:id` is a mistake, listed in `template.errors`. For a prefix that may be absent, use two templates, `/v1/users/:id` and `/users/:id`, and register both paths in the router.

### Type: `:name.type` or `[name.type]` {#path-type}

Converts the text to the type after the dot. The names are in [Type names](#types).

| Template | URL | Result |
| --- | --- | --- |
| `/users/:id.number` | `/users/42` | `{ id: 42 }` |
| `/users/[id.number]` | `/users/42` | `{ id: 42 }` |
| `/users/[[id.number]]` | `/users` | `{}` |
| `/users/:id.number` | `/users/ana` | `E_CAST_NUMBER` |

### Default value: `:name=value` or `[name=value]` {#path-default}

Is used when the segment is absent. An empty default (`:id=`) is the same as none.

| Template | URL | Result |
| --- | --- | --- |
| `/users/:id=me` | `/users` | `{ id: "me" }` |
| `/list/:page.number=1` | `/list` | `{ page: 1 }` |
| `/list/[page.number=1]` | `/list/7` | `{ page: 7 }` |
| `/users/:id=` | `/users` | `E_MISSING_PARAM` |

### Catch-all: `[...name]` or `[[...name]]` {#catch-all}

Takes all the remaining segments, as a list. Both forms give the same result, and the list is empty when nothing is left.

| Template | URL | Result |
| --- | --- | --- |
| `/files/[...path]` | `/files/a/b/c` | `{ path: ["a", "b", "c"] }` |
| `/files/[...path]` | `/files/a//b` | `{ path: ["a", "b"] }` |
| `/files/[...path]` | `/files` | `{ path: [] }` |
| `/files/[[...path]]` | `/files` | `{ path: [] }` |
| `/:org/files/[...path]` | `/acme/files/a/b` | `{ org: "acme", path: ["a", "b"] }` |

A catch-all must be the last segment. It has no type and no default value.

### Wildcard: `*` {#wildcard}

Accepts the rest of the path and returns nothing. It must be the last segment too; to read the rest of the path, use a [catch-all](#catch-all).

| Template | URL | Result |
| --- | --- | --- |
| `/files/*` | `/files/a/b` | `{}` |
| `/:org/*` | `/acme/files/a` | `{ org: "acme" }` |

## Query {#query}

The results in this section come from `getSearchParams()`.

### Required key: `name` {#query-required}

The key must be in the URL, with or without a value. Names are case-sensitive, and keys that the template does not name are ignored.

| Template | URL | Result |
| --- | --- | --- |
| `/search?q` | `/search?q=shoes` | `{ q: "shoes" }` |
| `/search?q` | `/search?q=` | `{ q: "" }` |
| `/search?q` | `/search?q` | `{ q: "" }` |
| `/search?q` | `/search` | `E_MISSING_PARAM` |
| `/search?q` | `/search?Q=shoes` | `E_MISSING_PARAM` |
| `/search?q` | `/search?q=shoes&utm=x` | `{ q: "shoes" }` |

### Optional key: `~name` {#query-optional}

May be absent, and then it is not in the result.

| Template | URL | Result |
| --- | --- | --- |
| `/search?~q` | `/search?q=shoes` | `{ q: "shoes" }` |
| `/search?~q` | `/search` | `{}` |

### Type and default: `name.type=value` {#query-type}

Work as in the path. The default is used only when the key is absent, so an empty value is still converted.

| Template | URL | Result |
| --- | --- | --- |
| `/search?page.number` | `/search?page=2` | `{ page: 2 }` |
| `/search?page.number=1` | `/search` | `{ page: 1 }` |
| `/search?page.number=1` | `/search?page=` | `E_CAST_NUMBER` |
| `/search?at=12:30` | `/search` | `{ at: "12:30" }` |
| `/login?next=%2Fhome` | `/login` | `{ next: "/home" }` |

As the last row shows, a slash in a default is written `%2F`, its [percent-encoded](#encoding) form.

### Several parameters: `&` or `;` {#separators}

Both characters separate parameters in a template. In a URL, the semicolon is ordinary text.

| Template | URL | Result |
| --- | --- | --- |
| `/search?q&page.number` | `/search?q=shoes&page=2` | `{ q: "shoes", page: 2 }` |
| `/search?q;page.number` | `/search?q=shoes&page=2` | `{ q: "shoes", page: 2 }` |
| `/search?q;page.number=1` | `/search?q=a;page=2` | `{ q: "a;page=2", page: 1 }` |

### Repeated keys {#repeated}

The last value wins, except for `array` and `enum`, which join all of them. Brackets are part of the name of a key.

| Template | URL | Result |
| --- | --- | --- |
| `/search?q` | `/search?q=a&q=b` | `{ q: "b" }` |
| `/search?tags.array` | `/search?tags=a&tags=b,c` | `{ tags: ["a", "b", "c"] }` |
| `/search?ids[].array` | `/search?ids[]=1&ids[]=2` | `{ "ids[]": ["1", "2"] }` |

## Fragment {#fragment}

All the text after `#` is the name. A fragment has no type, default value or optional mark: its value is text, and it has no key when it is absent.

| Template | URL | Result of `getFragment()` |
| --- | --- | --- |
| `/guide#section` | `/guide#install` | `{ section: "install" }` |
| `/guide#section` | `/guide#first%20steps` | `{ section: "first steps" }` |
| `/guide#section` | `/guide` | `{}` |
| `/guide#section` | `/guide#` | `{}` |

## Type names {#types}

Type names are lower case. Without a type, the value is text. [Types and defaults](/guide/types) lists the values that each type accepts.

| Template | URL | Result |
| --- | --- | --- |
| `/x?v` | `/x?v=42` | `{ v: "42" }` |
| `/x?v.string` | `/x?v=42` | `{ v: "42" }` |
| `/x?v.number` | `/x?v=42` | `{ v: 42 }` |
| `/x?v.boolean` | `/x?v=true` | `{ v: true }` |
| `/x?v.array` | `/x?v=a,b` | `{ v: ["a", "b"] }` |
| `/x?v.enum[a,b]` | `/x?v=a` | `{ v: ["a"] }` |

### Forms of `enum` {#enum-forms}

The name also has a plural that means the same. Without a list, any text is accepted; an empty list accepts nothing.

| Template | URL | Result |
| --- | --- | --- |
| `/x?v.enums[a,b]` | `/x?v=a,b` | `{ v: ["a", "b"] }` |
| `/x?v.enum` | `/x?v=a` | `{ v: ["a"] }` |
| `/x?v.enum[]` | `/x?v=a` | `E_CAST_ENUM` |

## Characters allowed in names {#names}

Letters, with or without accents, digits, `_` and `-` work everywhere. These characters are not allowed:

| Where | Not part of a name |
| --- | --- |
| `:name` | white space, `(` `)` `,` `;` `~` `&` `:` `[` `]` |
| `[name]` | the same, and also `*` `/` `?` `#` |
| query | white space, `,` `*` `~` `:` `?` `/` |
| fragment | nothing is refused |

Without brackets, a `*` ends the name and gives no error: `:path*` declares a parameter called path.

Outside the fragment, a dot also ends the name and starts the type. An equals sign ends it and starts the default value.

### Names with other characters {#encoded-names}

Write the character [percent-encoded](#encoding). A dot, for example, is `%2E`.

| Template | URL | Result |
| --- | --- | --- |
| `/search?user%2Ename` | `/search?user.name=ana` | `{ "user.name": "ana" }` |
| `/menu/:café` | `/menu/1` | `{ "café": "1" }` |

The name is decoded only at run time. The TypeScript type keeps it as you wrote it.

## Percent-encoding {#encoding}

A percent-encoded character is written as a percent sign and its bytes in hexadecimal, such as `%20` for a space.

### In the URL {#encoding-url}

The URL is split first and decoded after, so an encoded slash does not start a new segment.

| Template | URL | Result |
| --- | --- | --- |
| `/users/:name` | `/users/ana%20maria` | `{ name: "ana maria" }` |
| `/files/[...path]` | `/files/a%2Fb/c` | `{ path: ["a/b", "c"] }` |
| `/search?q` | `/search?q=a+b` | `{ q: "a+b" }` |
| `/search?q` | `/search?q=100%` | `{ q: "100%" }` |

The last two rows show that a plus sign is not a space, and that an invalid percent sign stays as it was written.

### In the template {#encoding-template}

Names and default values are decoded. The list of an `enum` is not, so write its values without percent-encoding.

| Template | URL | Result |
| --- | --- | --- |
| `/x?v.enum[café]` | `/x?v=caf%C3%A9` | `{ v: ["café"] }` |
| `/x?v.enum[caf%C3%A9]` | `/x?v=caf%C3%A9` | `E_CAST_ENUM` |

## How a URL is read {#url}

In a URL, the marks of a template are plain text. The tables in this section use `parseUrl(url)`.

### Protocol, host and port {#url-origin}

They are returned as written: not checked and not changed.

| URL | Call | Result |
| --- | --- | --- |
| `https://shop.example.com:8443/orders` | `getPort()` | `"8443"` |
| `https://example.com:99999/` | `getPort()` | `"99999"` |
| `HTTPS://Shop.example.com/orders` | `getProtocol()` | `"HTTPS"` |
| `localhost:3000/orders` | `getHostname()` | `"localhost"` |
| `http://[::1]:80/orders` | `getHostname()` | `"[::1]"` |
| `users/1` | `getHostname()` | `"users"` |

### User and password {#url-user}

They are skipped and remain only in the `input` field.

| URL | Call | Result |
| --- | --- | --- |
| `https://user:pw@shop.example.com:8443/orders` | `getHostname()` | `"shop.example.com"` |
| `http://a.com\@b.com/` | `getHostname()` | `"a.com"`, where a browser goes too |

### Path {#url-path}

It is returned as written: not decoded, and `..` is not resolved. A URL that starts with two slashes is a path, not an address without a protocol.

| URL | Call | Result |
| --- | --- | --- |
| `https://example.com` | `getPathname()` | `"/"` |
| `/a//b/` | `getPathname()` | `"/a//b/"` |
| `/a/../caf%C3%A9` | `getPathname()` | `"/a/../caf%C3%A9"` |
| `/:id/[x]/*` | `getPathname()` | `"/:id/[x]/*"` |
| `//cdn.example.com/x` | `getPathname()` | `"//cdn.example.com/x"` |
| `//cdn.example.com/x` | `getHostname()` | `undefined` |

### Query and fragment {#url-query}

The first equals sign ends the key. A repeated key has a list of values, and a pair without a key is ignored.

| URL | Call | Result |
| --- | --- | --- |
| `/a?x=1=2` | `getSearchParams()` | `Map { "x" => "1=2" }` |
| `/a?x=1&x=2` | `getSearchParams()` | `Map { "x" => ["1", "2"] }` |
| `/a?x&=1` | `getSearchParams()` | `Map { "x" => "" }` |
| `/a#x?y=1` | `getFragment()` | `"x?y=1"` |

## Limits {#limits}

| Limit | Value | Above it |
| --- | --- | --- |
| characters in a template or URL | 65,535 | values are still read, but [`E_INPUT_TOO_LONG`](/reference/codes#e_input_too_long) is listed and the [syntax tree](/reference/api#ast) is empty |
| characters in a template or URL | 4,194,304 | [`RangeError`](/reference/codes#input-length) |
| errors of one template | 64 | the others are left out |
