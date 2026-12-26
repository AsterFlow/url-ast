---
description: "How fast is it next to other libraries, and where is another one faster?"
---

<script setup>
import Results from '../data/results.vue'
</script>

# Performance

How long url-ast takes to read a URL, next to other libraries, and where another library is faster.

## What is measured {#what-is-measured}

Each library reads the same URLs, and the results show the average time of one read. A lower time is better.

| Case | What it reads |
| --- | --- |
| request | the path parameters and the query of a URL, with a template |
| query | the query |
| parse | the whole URL |
| pathname | the path |
| hostname | the host |

The case "request" is the closest to real use. Its template is created once, before the reads, [as in your code](/guide/start#keep-the-template):

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number/posts/:slug?page.number=1&q')
const url = template.parse('/users/1000/posts/hello-world?page=10&q=searchterm')

console.log(url.getParams()) // { id: 1000, slug: "hello-world" }
console.log(url.getSearchParams()) // { page: 10, q: "searchterm" }
```

### Other libraries {#libraries}

A library only takes part in the cases that it offers.

| Name in the results | What it is |
| --- | --- |
| `native-url` | `URL`, the class that comes with Node, Bun and browsers |
| `url-parse` | reads URLs |
| `qs`, `fast-querystring`, `query-string` | read queries |
| `url-ast@5.0.0` | version 5 |
| `url-ast@4.1.3` | the last version 4 |
| `url-ast@3.0.1 (ts)` | the last version 3 |

### Differences in the work {#differences}

The libraries do not always do the same work, so read these cases with care:

| Case | Difference |
| --- | --- |
| request | the other libraries have no templates, so each one gets [the extra code](https://github.com/AsterFlow/url-ast/blob/main/bench/src/parser/template.ts) that an application would write for the same result |
| parse | url-ast also records the position of each part of the URL, and `URL` does not |
| parse | `qs` and `fast-querystring` read the whole URL as if it were a query |
| query | `qs` can also return nested objects |

## Results {#results}

<llm-only>

RESULTS_TABLE

</llm-only>

<Results />

## Where url-ast loses {#where-url-ast-loses}

Other libraries are faster at two jobs. To split a whole URL into its parts, use `new URL()`. To read only the query, as text, `fast-querystring` takes less time in Bun.

The table shows every case where another library was faster.

<llm-only>

LOSSES_TABLE

</llm-only>

<Results losses />

## URLs made to be slow {#hard-inputs}

Someone can send a server a URL built to take long to read, such as one with thousands of `[`. We measured URLs of this kind with 16 KB, the limit that Node sets by default for the headers of a request.

None took more than 3 ms on the computer named in the results. The time grows in proportion to the length of the URL.

## Run it yourself {#run-it-yourself}

Prepare the repository as [Contribute](/project/contribute) shows, then run:

```sh
cd bench && bun install && cd ..
bun run benchmark
```

This prints a table for each case and writes them all to `BENCHMARK.md`. Compare only results from the same computer.
