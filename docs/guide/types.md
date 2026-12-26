---
description: "Which value types exist, what does each accept, and what does an empty value give?"
---

# Types and defaults

After this page you can choose the type of each parameter and know what an absent, empty or wrong value gives.

```ts
import { Template } from 'url-ast'

const template = new Template('/search?page.number&safe.boolean=true&~tags.array')
const url = template.parse('/search?page=2&tags=url,parser')

console.log(url.getSearchParams())
// { page: 2, tags: [ "url", "parser" ], safe: true }
```

## The types

The type goes after the name and a dot. It works the same way in the path and in the query.

| Type | Accepts | Refuses | In TypeScript |
| --- | --- | --- | --- |
| `string`, or no type | any text | nothing | `string` |
| `number` | `42`, `-3.5`, `.5`, `1e3`, `007` | empty text, `abc`, `12abc`, `1,5`, `1_000`, `0x10`, `NaN`, `Infinity` | `number` |
| `boolean` | `true`, `false`, `1`, `0`, in any letter case | empty text, `yes`, `on`, `2` | `boolean` |
| `array` | any text, split at each comma | nothing | `string[]` |
| `enum[a,b]` | one or more of the listed values, split at each comma | any other value, empty text | `string[]` |

### Refused values

The call that reads a refused value throws an error with a code, such as `E_CAST_NUMBER`. [Errors](/guide/errors) shows how to catch it.

### Long integers

Numbers are JavaScript numbers, so very long integers lose digits. Read a long id as a string:

```ts
import { Template } from 'url-ast'

const template = new Template('/compare/:first.number/:second')
const url = template.parse('/compare/9007199254740993/9007199254740993')

console.log(url.getParams().first) // 9007199254740992
console.log(url.getParams().second) // 9007199254740993
```

### Other rules

There are no other types, and no rules such as a minimum or a pattern. Check those in your code after reading the value.

## Lists

`array` and `enum` always return a list, even for one value. In the query, the values can come with commas, with a repeated key, or both:

```ts
import { Template } from 'url-ast'

const template = new Template('/search?tags.array')

console.log(template.parse('/search?tags=url').getSearchParams()) // { tags: [ "url" ] }
console.log(template.parse('/search?tags=url,ast&tags=wasm').getSearchParams()) // { tags: [ "url", "ast", "wasm" ] }
```

### Values with a comma {#values-with-a-comma}

A comma always separates two values, even when the URL has it encoded as `%2C`. For one text that may contain commas, use the type `string`.

### Only listed values

An `enum` accepts the values between its brackets and refuses any other. It can hold more than one at a time, so check the length of the list if you need exactly one.

```ts
import { Template } from 'url-ast'

const template = new Template('/search?sort.enum[date,name]')

console.log(template.parse('/search?sort=name').getSearchParams()) // { sort: [ "name" ] }
console.log(template.parse('/search?sort=name,date').getSearchParams()) // { sort: [ "name", "date" ] }
```

### Letter case and spaces

| | `array` | `enum` |
| --- | --- | --- |
| Letter case | kept | must match: `Name` is refused when the list has `name` |
| Spaces around a value | kept | removed |

## Defaults

Write the default after `=`. It is converted to the type of the parameter, and it is used only when the parameter is absent:

```ts
import { Template } from 'url-ast'

const template = new Template('/posts/:page.number=1?size.number=20')

const first = template.parse('/posts')
console.log(first.getParams(), first.getSearchParams()) // { page: 1 } { size: 20 }

const third = template.parse('/posts/3?size=50')
console.log(third.getParams(), third.getSearchParams()) // { page: 3 } { size: 50 }
```

### A default that does not fit

A default of the wrong type, such as `page.number=one`, is a mistake in the template. It throws an error each time a URL does not have the value. [Check your templates](/guide/errors#check-your-templates) to find it before that.

### An empty default

Nothing after the `=` means no default.

## Required, optional or default

A parameter is required unless it has `~` or a default. These are the results for a key in the query:

| Declaration | `/posts` | `/posts?page=` | `/posts?page=two` |
| --- | --- | --- | --- |
| `page.number` | throws `E_MISSING_PARAM` | throws `E_CAST_NUMBER` | throws `E_CAST_NUMBER` |
| `~page.number` | no `page` in the result | throws `E_CAST_NUMBER` | throws `E_CAST_NUMBER` |
| `page.number=1` | `1` | throws `E_CAST_NUMBER` | throws `E_CAST_NUMBER` |

### Empty values in the query

A key with no text is empty, not absent, so its default is not used. The result depends on the type:

| Type | Result of `?key=` or `?key` |
| --- | --- |
| `string` | `""` |
| `array` | `[ "" ]`, a list with one empty string |
| `number`, `boolean`, `enum` | throws an error |

### Empty segments in the path

In the path, an empty segment counts as absent, so the default is used:

```ts
import { Template } from 'url-ast'

const template = new Template('/posts/:page.number=1')

console.log(template.parse('/posts/').getParams()) // { page: 1 }
```

## Types in TypeScript

The types come from the text of the template, with nothing to generate or declare:

```ts
import { Template } from 'url-ast'

const template = new Template('/search?q&page.number=1&~tags.array')
const { q, page, tags } = template.parse('/search?q=url').getSearchParams()

const next: number = page + 1
const list: string[] = tags ?? []

console.log(q.toUpperCase(), next, list) // URL 2 []
```

An optional value can be `undefined`. Without `?? []`, the compiler refuses the line that uses it.

In the cases below, the type says less than the value or something different from it.

### Values of an enum

An `enum` has the type `string[]`, not a union of its values.

### Optional with a default

`~page.number=1` can be `undefined` in the type, although the default always fills it. Leave out the optional mark to get the plain type.

### A template in a variable

The compiler must see the text of the template, so pass it directly or keep it in a `const`. When the variable has the general type `string`, the results have no known names.

### Encoded names

Write names as plain text, such as `:café`. In the encoded form `:caf%C3%A9`, the type has the encoded key and the result has the decoded one.

### Unknown types

A type that does not exist, such as `id.int`, is read as a string. The mistake is in the list [`template.errors`](/guide/errors#in-the-template).
