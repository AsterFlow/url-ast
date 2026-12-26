---
layout: home
home:
  title:
    - "Every URL,"
    - "typed."
  drop:
    "on": "Written in Blood. Press the drop."
    "off": "Stop the bleeding"
  lead: "Write the shape of a URL once. url-ast gives you each value by name: converted, checked and with its TypeScript type."
  actions:
    - { text: "Get started", link: /guide/start }
    - { text: "Playground", link: /playground }
  install:
    label: "Copy the install command"
    done: "Copied"
  ranking:
    faster: "faster than the runner-up"
    title: "Reading the path and the query of one request. Shorter is better."
    native: "native URL"
    note: "All of them return the same values."
    more: "How it was measured"
    runtime: "Runtime"
    link: /project/performance
---

<div class="bleed">

## The template lands on the URL. The values rise. {#layers}

Scroll to follow the reading, layer by layer.

<Layers />

</div>

## In your code {#in-your-code}

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number?tab&page.number')
const request = template.parse('/users/42?tab=posts&page=2')

const { id } = request.getParams()
const { tab, page } = request.getSearchParams()

console.log(id, tab, page) // 42 posts 2
```

Point at a name to see its type.

## What stays with you {#what-it-does-not-do}

- **Choosing the route.** Keep your router and [use url-ast with it](/guide/server).
- **Building URLs.** url-ast only reads them.
- **Your own rules.** It checks types; "greater than zero" stays in your code.
