---
outline: [2, 3]
---

# How it works

What happens between your call and its result. This page is for the curious: you do not need it to use the library.

The sections below follow this example:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number?~tab')
const url = template.parse('/users/42?tab=info')

console.log(url.getParams()) // { id: 42 }
console.log(url.getSearchParams()) // { tab: "info" }
```

<figure class="flow">
<svg viewBox="0 0 360 412" role="img" aria-labelledby="flow-title flow-text">
<title id="flow-title">From a template and a URL to values</title>
<desc id="flow-text">Once per template, JavaScript sends the template text to the engine, which reads it, keeps a list of the expected parts and returns the number of that list. For each request, JavaScript sends the number and the URL; the engine reads the URL and answers, and JavaScript builds the values.</desc>
<defs><marker id="tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L8 4L0 8Z"/></marker></defs>
<text class="lane" x="75" y="16">JavaScript</text>
<text class="lane" x="285" y="16">Engine</text>
<rect class="box" x="0" y="30" width="150" height="50" rx="6"/>
<text x="75" y="51">Template</text>
<text x="75" y="67">/users/:id.number</text>
<rect class="box engine" x="210" y="30" width="150" height="50" rx="6"/>
<text x="285" y="59">Read the template</text>
<path d="M150 55L207 55" marker-end="url(#tip)"/>
<path d="M285 80L285 117" marker-end="url(#tip)"/>
<rect class="box engine" x="210" y="120" width="150" height="50" rx="6"/>
<text x="285" y="149">List of parts</text>
<rect class="box" x="0" y="120" width="150" height="50" rx="6"/>
<text x="75" y="149">Number of the list</text>
<path d="M210 145L153 145" marker-end="url(#tip)"/>
<path class="split" d="M0 195L360 195"/>
<text class="note" x="180" y="215">Once per template above, per request below</text>
<rect class="box" x="0" y="230" width="150" height="50" rx="6"/>
<text x="75" y="251">Number + URL</text>
<text x="75" y="267">/users/42</text>
<rect class="box engine" x="210" y="230" width="150" height="50" rx="6"/>
<text x="285" y="259">Read and convert</text>
<path d="M150 255L207 255" marker-end="url(#tip)"/>
<path d="M285 280L285 337" marker-end="url(#tip)"/>
<rect class="box engine" x="210" y="340" width="150" height="50" rx="6"/>
<text x="285" y="369">Answer</text>
<rect class="box" x="0" y="340" width="150" height="50" rx="6"/>
<text x="75" y="361">Values</text>
<text x="75" y="377">{ id: 42 }</text>
<path d="M210 365L153 365" marker-end="url(#tip)"/>
</svg>
</figure>

## Two sides {#where-the-rules-live}

### The engine {#the-engine}

The engine is the part that knows the rules: how to read a text, how to convert a value and what each error says. It is a WebAssembly program, a format that browsers and servers run beside JavaScript.

### The JavaScript side {#the-typescript-side}

This is the part that you import. It hands the text to the engine and turns the answer into JavaScript values.

The inferred types do not come from the engine. TypeScript works them out from the text of the template while it checks your code, before anything runs.

## The template is read once {#a-compiled-template}

The first time a template is used, the engine reads its text and keeps a list of the parts to expect, with their names, types and default values. JavaScript keeps only the number of that list.

When your code no longer uses the template, JavaScript lets the engine discard the list.

## Each request sends only the URL {#a-request-in-one-call}

Each trip to the engine takes a little time, and so does copying text. For this reason JavaScript sends the number of the list and the URL together, and the text of the template does not travel again.

The template also remembers whether you read the path, the query or both. After the first URL, everything you usually read comes back in one trip.

The syntax tree is prepared only when you read `ast.root`, and the list of errors only when you read `errors`.

## When the engine fails {#when-the-engine-fails}

A defect or a lack of memory can stop the engine in the middle of a call. The package then discards it and starts another one.

| What | After the failure |
| --- | --- |
| the call that failed | throws `The url-ast engine failed on this input and was restarted.`, with the original error in `cause` |
| the next call | works |
| the templates you already created | work, because the new engine reads each one again when it is used |

## Memory {#memory}

All templates and URLs of a process share one engine. If your program uses worker threads, the extra threads of Node, each one loads its own engine and uses its own memory.

The engine keeps up to 64 MB of templates. Above that it restarts by itself, and the templates still in use are read again.

The memory of the engine grows when needed and does not shrink until a restart. One very long URL is enough to make it grow.

<style scoped>
.flow { max-width: 440px; margin: 24px auto; }
.flow svg { width: 100%; height: auto; }
.flow text { fill: var(--vp-c-text-1); font-size: 13px; text-anchor: middle; }
.flow .lane { font-weight: 600; }
.flow .box { fill: var(--vp-c-bg-soft); stroke: var(--vp-c-text-3); }
.flow .engine { stroke: var(--vp-c-brand-1); }
.flow path { fill: none; stroke: var(--vp-c-text-2); }
.flow marker path { fill: var(--vp-c-text-2); stroke: none; }
.flow .split { stroke-dasharray: 4 4; }
</style>
