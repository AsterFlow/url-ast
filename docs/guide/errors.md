---
description: "How do I find a mistake in a template and handle a refused URL?"
---

# Errors

After this page you can catch the error of a bad URL and find the mistakes in your own templates.

```ts
import { Template, ErrorLog } from 'url-ast'

const template = new Template('/users/:id.number')

try {
	template.parse('/users/ana').getParams()
} catch (error) {
	if (!(error instanceof ErrorLog)) throw error
	console.log(error.code, error.param) // E_CAST_NUMBER id
	console.log(error.message) // Invalid numeric value: "ana".
}
```

## Two moments

| | Mistake in a template | Bad value in a URL |
| --- | --- | --- |
| Comes from | your code | outside |
| Is reported | in the `errors` list of the template | thrown by the call that reads the value |

### In the template

Creating a template with a mistake throws nothing, and the template still reads URLs as well as it can. Here the type does not exist, so the value is a string:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.int')

console.log(template.errors.length) // 1
console.log(template.parse('/users/42').getParams()) // { id: "42" }
```

One mistake is also thrown later: a default of the wrong type, such as `page.number=one`, when a URL does not have the value.

### In the URL

Values are checked when you read them, not when you call `parse()`. Each call checks its own part:

| Call | Checks |
| --- | --- |
| `getParams()` | the path |
| `getSearchParams()` | the query |

A refused value is thrown and is not added to the `errors` list of that URL.

## Answer 400

On a server, first [check your templates](#check-your-templates). Then a thrown `ErrorLog` means that the request is wrong, and the usual answer is the status 400. [Use with a router or server](/guide/server#answer-a-request) has a complete server.

### What the error contains

These are the fields for the first example of this page:

| Field | Content | Example |
| --- | --- | --- |
| `code` | stable name of the error | `E_CAST_NUMBER` |
| `param` | name of the parameter | `id` |
| `message` | explanation in English | `Invalid numeric value: "ana".` |
| `start`, `end` | position in the URL, with `end` not included | `7`, `10` |

Use `code` and `param` in your own logic and in translated texts. [Error codes](/reference/codes) explains each code and its fix.

### One error at a time

Each call stops at its first problem, so an answer reports one parameter at a time. When you need the path and the query, put both calls inside the `try`.

### Private data

The message can quote the refused value, but never the whole URL. If a parameter carries an email or a token, leave `message` out of your logs and answers.

## Check your templates

Print the errors of every template when your program starts. An invalid `%` in the query is listed only after the query is read, so the loop calls `getSearchParams()` first:

```ts
import { Template } from 'url-ast'

const templates = [new Template('/users/:id.number'), new Template('/posts/:id?')]

for (const template of templates) {
	template.getSearchParams()
	for (const error of template.errors) console.log(error.code, error.start, error.message)
}
// E_INVALID_SYNTAX 10 Unexpected '?' after a parameter. An optional parameter is written ':~id'.
```

In these errors, the position is in the text of the template, and `param` is not set.

### In a test

Run the same loop and expect each `errors` list to have length 0.

## Show an error in a terminal

`formatErrors()` returns the errors of a template as text, with a mark under each position:

```js
import { Template } from 'url-ast'

const template = new Template('/posts/:id?')
console.log(template.formatErrors())
```

```txt
Error [E_INVALID_SYNTAX] at col 10: Unexpected '?' after a parameter. An optional parameter is written ':~id'.
/posts/:id?
          ^
```

Columns start at 0. The text always contains terminal colour codes, so do not write it to a file or an HTML page.

### A thrown error

For an error that you caught, `error.toString(url)` gives the same format. Pass it the text of the URL.

## Wrong arguments

Passing something that is not a string is a mistake in the code that calls url-ast. It throws a `TypeError`, not an `ErrorLog`, so it should not become a 400. [Errors without a code](/reference/codes#without-code) lists the messages and the fixes.
