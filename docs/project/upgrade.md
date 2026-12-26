---
description: "How do I move from version 5 (Analyze) to version 6 (Template)?"
outline: [2, 3]
---

# Move from 5 to 6

Version 6 corrects nine defects of 5.0.0, and each correction can change a result. It also has a new syntax tree. This page helps you find the changes that affect your code.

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

## Replace the syntax tree {#syntax-tree}

Skip this section if your code does not read `ast`, call `parse()` or import node names. [The syntax tree](/reference/api#ast), the template or URL split into its parts, is new in version 6, and the old one is gone.

Its nodes are plain objects with a `type` in text. Start at `ast.root`, and use `walk()` to visit every node:

```ts
import { Template, walk } from 'url-ast'

const { root } = new Template('/users/:id.number?~tab').ast

console.log(root.path.segments.length) // 2
walk(root, (node) => {
	if (node.type === 'Parameter') console.log(node.name, node.optional)
})
// id false
// tab true
```

### Read the tree {#tree-members}

| Before | Now |
| --- | --- |
| `ast.nodes`, `ast.flatNodes`, `ast.expressions` | `ast.root`, `walk(ast.root, enter)` |
| `ast.getPathNodes()` | `ast.root.path.segments` |
| `ast.getQueryNode()?.body` | `ast.root.query?.parameters` |
| `ast.getFragmentNode()` | `ast.root.fragment` |
| `ast.getOriginNodes()` | `ast.root.scheme`, `ast.root.authority` |
| `ast.getNode(text)`, `ast.getNodeByType(kind)` | `walk()`, checking `node.type` |
| `ast.getContent(node)` | `ast.input.slice(node.start, node.end)` |
| `ast.getType(name)`, `ast.getValue(name)` | `typeAnnotation` and `default` of the `Parameter` node |
| `ast.toJSON(true)` | `ast.toJSON()`, which returns `ast.root` |
| `ast.toString(nodes, input)` | `ast.toString()`, with the new names |
| `ast.getBuffer()`, `AST.fromBuffer(bytes)` | save the text and call `parse()` |
| `new AST(input, { nodes, isDynamic })`, `new Analyze(input, { ast })` | removed |

`ast.input`, `ast.errors` and `ast.isDynamic` are the same.

### Fields of a node {#tree-nodes}

| Before | Now |
| --- | --- |
| `node.expression` | `node.type`, a text such as `"Parameter"` |
| `node.type`, a number | `typeAnnotation.name` |
| `node.body` | `segments`, `parts`, `parameters`, `members` |
| `loc.start.column`, `loc.end.column` in the JSON | `start`, `end` |
| `node.id` | removed |
| the class `Node`, with its `set` methods, `writeToBuffer()` and `Node.SIZE` | plain objects, of the type `ASTNode` |

The positions of the query and the fragment no longer include the `?` and the `#`.

### Exported names {#tree-names}

| Before | Now |
| --- | --- |
| `InternalExpression`, `ContentTypes`, `OriginExpression`, `ParameterDelimiters`, `GeneralDelimiters`, `DynamicVariableDelimiters`, `Operators`, `CatchAllExpression` | the texts of [`node.type`](/reference/api#node-kinds) |
| `contentTypeFromAnnotation()`, `typeAnnotationAfterDot()`, `baseTypeKeyFromAnnotation()`, `parseEnumVariantsFromAnnotation()` | `typeAnnotation.name`, `typeAnnotation.members` |
| `SemanticTokens`, `RawTokens`, `grammarTokens`, `DYNAMIC_EXPRESSIONS`, `CONTENT_TYPE_MAP` | removed |
| `ASTJSON`, `NodeJSON`, `ASTOriginJSON`, `ASTPathJSON`, `ASTQueryJSON`, `ASTFragmentJSON`, `NodeLocation`, `SourceLocation` | `UrlTemplateNode`, `UrlNode`, `ASTNode` |
| `ProtocolNode`, `HostNode`, `PortNode`, `SeparatorNode`, `PathExpressionNode`, `QueryExpressionNode`, `QueryParameterNode`, `CatchAllSegmentNode`, `PathSegment` | the [new node types](/reference/api#node-kinds), such as `AuthorityNode` |
| `DisplayRow`, `AllValues`, `AllDelimiters` | removed |
| `ASTOptionalOptions` | `{ mode?: ParseMode }` |
| `AST<string>`, for a template or a URL | `AST<string, ParseMode>` |

`ASTNode`, `BaseNode` and `PathSegmentNode` keep their names and describe the new nodes. `AST<string>` is now only the tree of a template.

## What stays the same {#what-stays-the-same}

These parts are the same as in 5.0.0:

- import paths
- names and signatures of the methods that read values, such as `getParams()` and `getPathname()`
- `ErrorLog` and `formatErrors()`
- inferred types

Templates that 5.0.0 saved with `getBuffer()` still load. In version 6, a loaded template also lists its mistakes in `errors`, which was empty before.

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
| `/~x` | a `~` before text, which 5.0.0 removed from the path | `/:~x`, or `/%7Ex` for the text `~x` |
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
