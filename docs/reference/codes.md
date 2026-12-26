---
description: "What does an error code mean, and how do I fix it?"
outline: [2, 3]
---

# Error codes

Each code below says what happened, shows an input that causes it and tells how to fix it.

## All codes {#all}

A listed error is in the `errors` of the instance. A thrown one comes from the method that reads the value. [Errors](/guide/errors) shows how to handle both.

| Code | Reported | In short |
| --- | --- | --- |
| [`E_INVALID_SYNTAX`](#e_invalid_syntax) | listed | the template is not valid |
| [`E_CONSECUTIVE_SLASHES`](#e_consecutive_slashes) | listed | `//` in the path of a template |
| [`E_INVALID_CATCH_ALL`](#e_invalid_catch_all) | listed | a catch-all without its three dots |
| [`E_DUPLICATE_PARAM`](#e_duplicate_param) | listed | two path parameters with one name |
| [`E_DECODE_URI`](#e_decode_uri) | listed | an invalid `%` |
| [`E_INPUT_TOO_LONG`](#e_input_too_long) | listed | the text has more than 65,535 characters |
| [`E_CAST_NUMBER`](#e_cast_number) | thrown, or listed for a default | the value is not a number |
| [`E_CAST_BOOLEAN`](#e_cast_boolean) | thrown, or listed for a default | the value is not a boolean |
| [`E_CAST_ENUM`](#e_cast_enum) | thrown, or listed for a default | the value is not in the list |
| [`E_MISSING_PARAM`](#e_missing_param) | thrown | a required value is absent |

## E_INVALID_SYNTAX {#e_invalid_syntax}

A piece of the template is not valid, and the message says which one. Find yours in the tables below; the parameter names in quotes come from your template. A template can have several errors at once; fix the first one and check again.

Some messages end with the English name of a character, such as Colon (:), Semicolon (;), Ampersand (&), Query (?) or Slash (/).

The last column shows the fix. The rules are in [Template syntax](/reference/syntax).

### Parameters {#syntax-parameters}

| Template | Message | Write |
| --- | --- | --- |
| `/users/:` | `Expected a parameter name after ':'.` | `/users/:id` |
| `/users/:id?` | `Unexpected '?' after a parameter. An optional parameter is written ':~id'.` | `/users/:~id` |
| `/users/:id(\d+)` | `Patterns are not supported in 'id(\d+)'. Declare a type instead, such as ':id.number' or ':id.enum[a,b]'.` | `/users/:id.number` |
| `/users/:user id` | `Unexpected delimiter in parameter name 'user id'.` | `/users/:userId` |

### Segments {#syntax-segments}

A segment is only text or only one parameter, never both. For a URL such as `/users/user-42`, read the whole segment and split the text in your code.

| Template | Message | Write |
| --- | --- | --- |
| `/users/:id-:name` | `Unexpected token ':'. A path segment or variable cannot be followed by 'Colon'.` | `/users/:id/:name` |
| `/users/user-[id]` | `Unexpected '[' inside a segment. A segment is static text or one declaration.` | `/users/[id]` |
| `/users/~id` | `Unexpected '~' at the start of a segment. An optional parameter is written ':~id', and '~' as text is written '%7E'.` | `/users/:~id` |
| `/files/[...path]/edit` | `Unexpected route segment. No further path segments are allowed after a catch-all segment.` | `/files/[...path]` |

The last message also appears after a `*`.

### Brackets {#syntax-brackets}

| Template | Message | Write |
| --- | --- | --- |
| `/users/[id` | `Unclosed '['. Expected a closing bracket.` | `/users/[id]` |
| `/users/[[id]` | `Expected ']]' to close the optional bracket segment.` | `/users/[[id]]` |
| `/users/[]` | `Empty bracket segment. Expected a parameter name.` | `/users/[id]` |
| `/users/[ id ]` | `Bracket segment cannot contain surrounding spaces.` | `/users/[id]` |
| `/users/[.number]` | `Bracket segment needs a name before the type.` | `/users/[id.number]` |
| `/users/[id].number` | `Unexpected '.number' after a bracket segment. The type goes inside the brackets: '[id.number]'.` | `/users/[id.number]` |
| `/users/[id,name]` | `Unexpected delimiter in bracket segment 'id,name'.` | `/users/[id]/[name]` |
| `/users/[id(\d+)]` | `Patterns are not supported in 'id(\d+)'. Declare a type instead, such as '[id.number]' or '[id.enum[a,b]]'.` | `/users/[id.number]` |

### Catch-all {#syntax-catch-all}

| Template | Message | Write |
| --- | --- | --- |
| `/files/[...]` | `Empty catch-all segment. Expected a parameter name after '...'.` | `/files/[...path]` |
| `/files/[~...path]` | `An optional catch-all segment is written '[[...path]]'.` | `/files/[[...path]]` |
| `/files/[...path.array]` | `Catch-all segments cannot have a type annotation or a default value.` | `/files/[...path]` |

### Types {#syntax-types}

A dot always starts a type. For a query key that has a dot, such as `user.name`, write `user%2Ename`.

| Template | Message | Write |
| --- | --- | --- |
| `/users/:id.int` | `Unknown type annotation 'int'. Allowed: string, number, boolean, array, enum[...].` | `/users/:id.number` |
| `/users/:id.` | `Expected a type after '.'. Allowed: string, number, boolean, array, enum[...].` | `/users/:id` |
| `/users/:id.number[1]` | `Type 'number[1]' does not accept parameters.` | `/users/:id.number` |
| `/users/:role.enum[admin,guest` | `Unclosed '[' in enum type annotation.` | `/users/:role.enum[admin,guest]` |
| `/users/:role.enum[admin]s` | `Unexpected text after the enum list in 'enum[admin]s'.` | `/users/:role.enum[admin]` |

### Query {#syntax-query}

| Template | Message | Write |
| --- | --- | --- |
| `/search?=1` | `Expected a search parameter name.` | `/search?page=1` |
| `/search?page:number` | `A search parameter cannot be followed by a variable (':'). Use '.' to define a type or value.` | `/search?page.number` |
| `/search?q?page` | `Unexpected token '?'. A search parameter cannot be followed by 'Query'.` | `/search?q&page` |
| `/login?next=/home` | `Unexpected token '/'. A search parameter cannot be followed by 'Slash'.` | `/login?next=%2Fhome` |
| `/search?sort by` | `Unexpected delimiter in parameter name 'sort by'.` | `/search?sort` |

## E_CONSECUTIVE_SLASHES {#e_consecutive_slashes}

The path of the template has two slashes in a row, often because two pieces of text were joined. The same slashes in a URL are not an error.

```ts
import { Template } from 'url-ast'

const template = new Template('/users//:id')
console.log(template.errors[0]?.message) // Consecutive slashes are not allowed in the path.
```

To fix it, remove one slash: `/users/:id`.

## E_INVALID_CATCH_ALL {#e_invalid_catch_all}

A catch-all, the parameter that takes the rest of the path, has fewer than three dots.

```ts
import { Template } from 'url-ast'

const template = new Template('/files/[..path]')
console.log(template.errors[0]?.message)
// Invalid catch-all syntax. Expected '...' but found an incomplete sequence.
```

To fix it, write the three dots: `/files/[...path]`.

## E_DUPLICATE_PARAM {#e_duplicate_param}

Two parameters of the path have the same name, so the result would keep only the last value.

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id/posts/:id')
console.log(template.errors[0]?.message) // Duplicate parameter name found: "id".
```

To fix it, give each one its own name: `/users/:id/posts/:post`. The path and the query may use the same name, because each has its own result.

## E_DECODE_URI {#e_decode_uri}

A percent sign does not start a valid [percent-encoded](/reference/syntax#encoding) character. To fix it, write a literal percent sign as `%25`.

### In a template {#decode-template}

| Template | Message | Write |
| --- | --- | --- |
| `/sales/:rate%` | `Failed to decode URI component for a variable.` | `/sales/:rate%25` |
| `/sales?rate%` | `Failed to decode URI component for a search parameter.` | `/sales?rate%25` |
| `/sales?rate=100%` | `Failed to decode URI component for a search parameter value.` | `/sales?rate=100%25` |

The query is checked when you read it. The last two rows are listed only after a call to `getSearchParams()` on the template.

### In a URL read without a template {#decode-url}

The invalid pair is left out of the result, and the error is listed:

```ts
import { parseUrl } from 'url-ast'

const url = parseUrl('/sales?rate=100%&year=2026')

console.log([...url.getSearchParams().keys()]) // [ "year" ]
console.log(url.errors[0]?.code) // E_DECODE_URI
```

A URL read with a template never gives this code. The invalid text stays as it was written.

## E_INPUT_TOO_LONG {#e_input_too_long}

The template or URL has more than 65,535 characters. The values are still read, but the [syntax tree](/reference/api#ast), which editors and linters use, is empty.

```ts
import { Template } from 'url-ast'

const template = new Template('/files/:name')
const url = template.parse('/files/' + 'a'.repeat(70_000))

console.log(url.getParams().name.length) // 70000
console.log(url.errors[0]?.message) // The input is longer than 65535 characters and has no node tree.
```

If you do not expect URLs of this size, refuse them in your server before reading them.

## E_CAST_NUMBER {#e_cast_number}

A value declared as `number` is not a decimal number.

| Template | URL | Message |
| --- | --- | --- |
| `/users/:id.number` | `/users/ana` | `Invalid numeric value: "ana".` |
| `/products?price.number` | `/products?price=1,5` | `Invalid numeric value: "1,5".` |
| `/search?page.number=1` | `/search?page=` | `Invalid numeric value: "".` |

To fix it, send a number in the URL. If other text is a valid value, remove the type from the template. The last row shows that an empty value is refused even when there is a default.

### Wrong default {#number-default}

When the default itself is not a number, the error is listed in the template. It is also thrown when the default is used.

| Template | Message | Write |
| --- | --- | --- |
| `/search?page.number=first` | `Invalid numeric value: "first".` | `/search?page.number=1` |

## E_CAST_BOOLEAN {#e_cast_boolean}

A value declared as `boolean` is not one of the four accepted texts. Letter case does not matter.

| Accepted text | Value |
| --- | --- |
| `true` or `1` | `true` |
| `false` or `0` | `false` |

| Template | URL | Message |
| --- | --- | --- |
| `/users?active.boolean` | `/users?active=yes` | `Invalid boolean value: "yes". Expected 'true', 'false', '1', or '0'.` |
| `/users?active.boolean` | `/users?active` | `Invalid boolean value: "". Expected 'true', 'false', '1', or '0'.` |

To fix it, send one of the four texts. A key without a value, as in the last row, does not mean `true`.

### Wrong default {#boolean-default}

| Template | Message | Write |
| --- | --- | --- |
| `/users?active.boolean=yes` | `Invalid boolean value: "yes". Expected 'true', 'false', '1', or '0'.` | `/users?active.boolean=true` |

## E_CAST_ENUM {#e_cast_enum}

A value is not in the list of its `enum`. The message shows the allowed values.

| Template | URL | Message |
| --- | --- | --- |
| `/products?sort.enum[price,name]` | `/products?sort=age` | `Value "age" is not allowed. Allowed: "price", "name".` |
| `/products?sort.enum[price,name]` | `/products?sort=Price` | `Value "Price" is not allowed. Allowed: "price", "name".` |
| `/products?sort.enum[price,name]` | `/products?sort=` | `Empty segment is not allowed. Allowed: "price", "name".` |
| `/products?sort.enum[price,name]` | `/products?sort=price,` | `Empty segment is not allowed. Allowed: "price", "name".` |
| `/products?sort.enum[]` | `/products?sort=price` | `No values are allowed for this enum (declaration is enum[]).` |

To fix it, send a value from the list, with the same letter case, or add the value to the template. A comma separates values, so one at the end leaves an empty value.

### Wrong default {#enum-default}

| Template | Message | Write |
| --- | --- | --- |
| `/products?sort.enum[price,name]=age` | `Value "age" is not allowed. Allowed: "price", "name".` | `/products?sort.enum[price,name]=price` |

## E_MISSING_PARAM {#e_missing_param}

A required parameter is absent from the URL. The path is too short or has an empty segment there, or the query does not have the key.

| Template | URL | Message |
| --- | --- | --- |
| `/users/:id` | `/users` | `Missing value for the parameter "id". Declare it as '~id' to make it optional.` |
| `/search?q` | `/search` | `Missing value for the parameter "q". Declare it as '~q' to make it optional.` |
| `/search?q` | `/search?Q=shoes` | `Missing value for the parameter "q". Declare it as '~q' to make it optional.` |

Names are case-sensitive, as the last row shows. Choose the fix by what the value means:

| The value | Fix |
| --- | --- |
| must be sent | send it in the URL |
| may be absent | make it optional: `/users/:~id` |
| has a usual value | give it a default: `/users/:id=me` |

## Errors without a code {#without-code}

These are ordinary JavaScript errors, not `ErrorLog`. They come from the way the package was called or started, except the last one.

### The input must be a string {#input-type}

The first argument is a `URL`, a number or nothing. Pass text instead, such as the `href` of the URL.

```txt
TypeError: url-ast: the input must be a string, …
```

### The template must be an Analyze {#template-type}

The template was passed as text. This comes from the old `Analyze` class. Use `new Template(template).parse(url)`.

```txt
TypeError: url-ast: the template must be an Analyze, …
```

### The input is too long {#input-length}

A template or a URL has at most 4,194,304 characters. A longer one is refused before it is read:

```text
RangeError: url-ast: the input has 5000000 characters, and the limit is 4194304
```

Limit the length in your server too. Real URLs rarely have more than a few thousand characters.

### Incomplete bytes in fromBuffer() {#buffer-end}

The bytes given to `fromBuffer()` are incomplete. Pass all the bytes that `getBuffer()` returned.

```txt
RangeError: url-ast: the buffer ends before its tree does
```

### The engine is not ready {#engine-not-ready}

In a browser, a call came before the start of the engine, the WebAssembly program that reads the text. Wait for `initWasm()` first, as [Browser and edge](/guide/browser) shows.

```txt
Error: The url-ast engine is not ready. …
```

### The engine failed {#engine-failed}

The engine stopped and was started again. The next call works; please [report the input](https://github.com/AsterFlow/url-ast/issues).

```txt
Error: The url-ast engine failed on this input and was restarted.
```
