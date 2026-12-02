# Syntax

url-ast reads two languages: **templates**, which you write, and **URLs**, which other people
send. They share the delimiters, and nothing else.

## Templates

```
[scheme://host[:port]] [/segment...] [?item&item...] [#name]
```

### Path

A segment is static text or one declaration.

```
:name  :~name  :name.type  :name.type=default
[name] [~name] [name.type] [name.type=default]
[[name]] [[name.type]]
[...name]  [[...name]]
*
```

- A name cannot hold `: / ? & ; # [ ] , * ~ = .` or spaces. Any other character is allowed, emoji included.
- `~name` and `[[name]]` are optional. The key is absent when the segment is missing.
- A default is used when the segment is missing. It must be valid for the type.
- Any other parameter is required: reading a URL without its value throws `E_MISSING_PARAM`.
- `:id?` and `:id(\d+)`, the forms of other routers, are errors that show the form used here.
- A catch-all takes every remaining segment, except the static ones declared after it. It has
  neither a type nor a default. Segments after a catch-all or a wildcard are reported as errors.
- A malformed bracket segment is reported and kept as static text.
- `//` is an error. A trailing `/` is accepted and ignored.

### Query

Items are separated by `&` or `;`. Each one is `name`, `~name`, `name.type` or `name.type=default`.

- An item is required unless it has `~` or a default, as in the path. `?q` with no value (`/a?q`) is present and empty.
- A raw `/` in an item is an error: write `%2F`.
- `?` and `:` are errors in a name, and plain text in a default (`?at=12:30`).
- `[` and `]` are plain text in a name (`?ids[]`).

### Fragment

Everything after the first `#` is the key under which the fragment of the URL is returned.

## URLs

Based on RFC 3986. Every input is accepted, and `errors` is empty after parsing.

- The first `#` starts the fragment, which is literal text.
- The first `?` before it starts the query. Later `?` and `/` belong to the query.
- The query is split on `&`, and each pair on its first `=`. Pairs without a key are ignored.
  A repeated key gives an array in `getSearchParams()` without a template. With one, its values are joined
  for `.array` and `.enum`, and the last one wins for the other types.
- Path segments are split on `/`, after the leading slash and one trailing slash are removed. An empty segment (`//`)
  keeps its position and has no value: `/users//edit` has no `id` for `/users/:id/edit`. A catch-all skips empty segments.
  `getPathname()` returns the path exactly as written.
- `: [ ] ~ * . ; ,` are text: `/u/[x` gives `id: '[x'`, and `/u/~me` gives `id: '~me'`.
- With a scheme, the authority may hold `user:password@` and an IPv6 address; the hostname keeps
  the brackets, as in the platform `URL`. Without a scheme and without a leading `/`, the text
  before the first `/`, `?` or `#` is the authority (`localhost:3000/a`).

Values are percent-decoded. In a URL with a template, a malformed escape leaves the raw text.
Without a template, `getSearchParams()` skips the pair and adds `E_DECODE_URI` to `errors`. A `+`
is not changed into a space.

## Limits

| Limit | Value | Above it |
| :--- | :--- | :--- |
| Characters of an input with a node tree | 65,535 | The tree is empty and `errors` has `E_INPUT_TOO_LONG`. `getParams()` and the other readers still work. |
| Errors reported by one parse | 64 | The rest are dropped. |
| Depth of the tree | 2 | Not reachable: the grammar does not nest. |
