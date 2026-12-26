---
outline: [2, 3]
---

# Move from 5 to 6

Version 6 corrects nine defects of 5.0.0, and each correction can change a result. This page helps you find the ones that affect your templates.

## Check your templates {#check-your-templates}

Start with the mistakes that version 6 finds. Put your own templates in this list:

```ts
import { Template } from 'url-ast'

for (const text of ['/users/:id.number', '/[id]post', '/users?role.enum[admin,user']) {
	for (const error of new Template(text).errors) console.log(text, error.message)
}
// /[id]post Unexpected 'post' inside a segment. A segment is static text or one declaration.
// /users?role.enum[admin,user Unclosed '[' in enum type annotation.
```

This finds changes 1, 8 and 9. For the others, search your code as each section says.

## Replace `Analyze` with `Template` {#template}

The class `Analyze` had two jobs, and each one now has its own name:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number')
const url = template.parse('/users/42')

console.log(url.getParams()) // { id: 42 }
```

| Before | Now |
| --- | --- |
| `new Analyze(template)` | `new Template(template)` |
| `new Analyze(url, template)` | `template.parse(url)` |
| `new Analyze(url, { mode: 'url' })` | `parseUrl(url)` |
| `analyze.setParser(template)` | `template.parse(url)` |
| `Analyze.create()`, `parseAndAnalyze()` | `new Template(template)`, `template.parse(url)` |
| `Analyze.fromBuffer(bytes)` | `Template.fromBuffer(bytes)` |

You can change this later: the old names still work in version 6, and your editor marks them as deprecated. Version 7 removes them.

`Template.fromBuffer()` loads only templates. If you saved URLs with `getBuffer()`, save their text instead.

## What stays the same {#what-stays-the-same}

These parts are the same as in 5.0.0:

- import paths
- every name that 5.0.0 exports
- method signatures
- inferred types

The inferred types now also work with the TypeScript option `exactOptionalPropertyTypes`, where 5.0.0 lost them. [The changelog](/project/changelog) says whether version 6 is on npm.

## 1. A query item without a name {#_1-a-query-item-without-a-name}

In the template query `?q&=1`, the last value has no name. Version 5 gave it to the item before, `q`.

| Template | URL | 5.0.0 | 6 |
| --- | --- | --- | --- |
| `/search?q&=1` | `/search` | `{ q: "1" }` | throws `E_MISSING_PARAM` |

**What to do:** the template now has an error in `errors`. If you meant a default value, write `?q=1`.

## 2. An invisible character at the start of a value {#_2-an-invisible-character-at-the-start-of-a-value}

U+FEFF is an invisible character that some editors put at the start of a text. Version 5 removed it from the start of a percent-encoded value, one written with codes such as `%20`. Version 6 keeps every character that the URL sent.

| Template | URL | 5.0.0 | 6 |
| --- | --- | --- | --- |
| `/users/:id` | `/users/%EF%BB%BFana` | `{ id: "ana" }` | `{ id: "\uFEFFana" }` |

**What to do:** if your clients send it, remove it with `trim()`, which treats U+FEFF as white space.

## 3. Default values with `%` {#_3-default-values-with}

Default values are now decoded, as the values of a URL already were.

| Template | URL | 5.0.0 | 6 |
| --- | --- | --- | --- |
| `/login?next=%2Fhome` | `/login` | `{ next: "%2Fhome" }` | `{ next: "/home" }` |

**What to do:** search your templates for a percent sign. If your code decodes the default after reading it, remove that step. For a default with a literal `%2F`, write `%252F`.

## 4. `?` or `#` in the list of a path parameter {#_4-or-in-the-list-of-a-path-parameter}

An `enum` in the path can list values that contain these characters. Version 5 checked the values correctly, but it also read the text after the character as the query or the fragment of the template.

| Template | Read | 5.0.0 | 6 |
| --- | --- | --- | --- |
| `/:kind.enum[c#,f#]` | `getFragment()` | `",f#]"` | `undefined` |
| `/:kind.enum[why?,how]` | `getSearchParams()` | a `Map` with the key `",how]"` | an empty `Map` |

**What to do:** nothing, unless your code worked around the wrong key.

## 5. Names with `%` {#_5-names-with}

A percent-encoded name is now decoded. In 5.0.0 the path gave you the name still encoded, and the query never found the parameter.

| Template | URL | 5.0.0 | 6 |
| --- | --- | --- | --- |
| `/:caf%C3%A9` | `/1` | `{ "caf%C3%A9": "1" }` | `{ "café": "1" }` |
| `/menu?caf%C3%A9` | `/menu?caf%C3%A9=1` | throws `E_MISSING_PARAM` | `{ "café": "1" }` |

**What to do:** write the name without encoding, as in `/:café`. TypeScript does not decode names, so the inferred type of an encoded name keeps the encoded key.

## 6. Names in the query of a template {#_6-names-in-the-query-of-a-template}

On a template, `getSearchParams()` returns a `Map` with what was declared. The keys are now only the names, without the type and without the optional mark.

| Template | Keys in 5.0.0 | Keys in 6 |
| --- | --- | --- |
| `/search?page.number=1&~q` | `page.number`, `~q` | `page`, `q` |

**What to do:** if you cut the key at the dot or removed the `~`, delete that code. Reading a URL does not change.

## 7. A fragment that cannot be decoded {#_7-a-fragment-that-cannot-be-decoded}

The fragment is the text after `#`. When it has a percent sign that does not start a valid encoded character, version 6 returns the text as it was written.

| Template | URL | 5.0.0 | 6 |
| --- | --- | --- | --- |
| none, `{ mode: 'url' }` | `/guide#100%` | `undefined` | `"100%"` |
| `/guide#section` | `/guide#100%` | `{}` | `{ section: "100%" }` |

**What to do:** review code that takes an absent fragment as a sign that it was malformed.

## 8. A list without its closing bracket {#_8-a-list-without-its-closing-bracket}

Both versions list `E_INVALID_SYNTAX` for this template. Version 5 then accepted any value, and version 6 accepts only the values it could read.

| Template | URL | 5.0.0 | 6 |
| --- | --- | --- | --- |
| `/users?role.enum[admin,user` | `/users?role=guest` | `{ role: ["guest"] }` | throws `E_CAST_ENUM` |

**What to do:** close the bracket: `role.enum[admin,user]`.

## 9. Mistakes that were not reported {#_9-mistakes-that-were-not-reported}

These templates had no error in 5.0.0. In version 6 each one lists `E_INVALID_SYNTAX`.

| Template | Mistake | Write |
| --- | --- | --- |
| `/:a.` | no type after the dot | `/:a` or `/:a.number` |
| `/?a.` | no type after the dot | `/?a` or `/?a.number` |
| `/pre[id]` | text and a parameter in one segment | `/pre/:id` |
| `/[id]post` | text and a parameter in one segment | `/:id/post` |
| `/[id(x)]` | a text pattern, which templates do not have | `/:id.enum[a,b]` |
| `/:a b` | a space in a name | `/:ab` |
| `/:a,b` | a comma in a name | `/:ab` |
| `/?=1` | no name in the query | `/?a=1` |
| `/?a b` | a space in a name | `/?ab` |

**What to do:** correct each template. Creating one with a mistake does not throw, so [Errors](/guide/errors) shows how to check them in a test, and [Error codes](/reference/codes) explains each message.

## In the browser, before the engine starts {#in-the-browser-before-the-engine-starts}

In a browser, wait for `initWasm()` before any other call, as [Browser and edge](/guide/browser) shows. It starts the engine, the WebAssembly program that reads the text.

In 5.0.0 a few calls worked before that. They now throw `The url-ast engine is not ready`. Node, Bun and Deno start the engine on import, so nothing changes there.

## From 4 or earlier {#from-4-or-earlier}

Version 5 changed more than version 6 did. It refuses templates that version 4 accepted, and it throws when a required parameter is absent.

Read [the entry for 5.0.0](/project/changelog) in the changelog first, then this page.
