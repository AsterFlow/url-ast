---
outline: [2, 3]
---

# Como funciona

O que acontece entre a sua chamada e o resultado. Esta página é para quem tem curiosidade: você não precisa dela para usar a biblioteca.

As seções abaixo acompanham este exemplo:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number?~tab')
const url = template.parse('/users/42?tab=info')

console.log(url.getParams()) // { id: 42 }
console.log(url.getSearchParams()) // { tab: "info" }
```

<figure class="flow">
<svg viewBox="0 0 360 412" role="img" aria-labelledby="flow-title flow-text">
<title id="flow-title">De um template e uma URL aos valores</title>
<desc id="flow-text">Uma vez por template, o JavaScript envia o texto do template ao motor, que o lê, guarda uma lista das partes esperadas e devolve o número dessa lista. A cada requisição, o JavaScript envia o número e a URL; o motor lê a URL e responde, e o JavaScript monta os valores.</desc>
<defs><marker id="tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L8 4L0 8Z"/></marker></defs>
<text class="lane" x="75" y="16">JavaScript</text>
<text class="lane" x="285" y="16">Motor</text>
<rect class="box" x="0" y="30" width="150" height="50" rx="6"/>
<text x="75" y="51">Template</text>
<text x="75" y="67">/users/:id.number</text>
<rect class="box engine" x="210" y="30" width="150" height="50" rx="6"/>
<text x="285" y="59">Lê o template</text>
<path d="M150 55L207 55" marker-end="url(#tip)"/>
<path d="M285 80L285 117" marker-end="url(#tip)"/>
<rect class="box engine" x="210" y="120" width="150" height="50" rx="6"/>
<text x="285" y="149">Lista das partes</text>
<rect class="box" x="0" y="120" width="150" height="50" rx="6"/>
<text x="75" y="149">Número da lista</text>
<path d="M210 145L153 145" marker-end="url(#tip)"/>
<path class="split" d="M0 195L360 195"/>
<text class="note" x="180" y="215">Acima: por template. Abaixo: por requisição</text>
<rect class="box" x="0" y="230" width="150" height="50" rx="6"/>
<text x="75" y="251">Número + URL</text>
<text x="75" y="267">/users/42</text>
<rect class="box engine" x="210" y="230" width="150" height="50" rx="6"/>
<text x="285" y="259">Lê e converte</text>
<path d="M150 255L207 255" marker-end="url(#tip)"/>
<path d="M285 280L285 337" marker-end="url(#tip)"/>
<rect class="box engine" x="210" y="340" width="150" height="50" rx="6"/>
<text x="285" y="369">Resposta</text>
<rect class="box" x="0" y="340" width="150" height="50" rx="6"/>
<text x="75" y="361">Valores</text>
<text x="75" y="377">{ id: 42 }</text>
<path d="M210 365L153 365" marker-end="url(#tip)"/>
</svg>
</figure>

## Dois lados {#where-the-rules-live}

### O motor {#the-engine}

O motor é a parte que conhece as regras: como ler um texto, como converter um valor e o que cada erro diz. Ele é um programa em WebAssembly, um formato que navegadores e servidores executam ao lado do JavaScript.

### O lado JavaScript {#the-typescript-side}

Esta é a parte que você importa. Ela entrega o texto ao motor e transforma a resposta em valores do JavaScript.

Os tipos inferidos não vêm do motor. O TypeScript os descobre a partir do texto do template enquanto confere o seu código, antes de qualquer coisa rodar.

## O template é lido uma vez {#a-compiled-template}

Na primeira vez que um template é usado, o motor lê o texto dele e guarda uma lista das partes esperadas, com nomes, tipos e valores padrão. O JavaScript guarda só o número dessa lista.

Quando o seu código deixa de usar o template, o JavaScript permite que o motor descarte a lista.

## Cada requisição envia só a URL {#a-request-in-one-call}

Cada ida ao motor leva um pouco de tempo, e copiar texto também. Por isso, o JavaScript envia o número da lista e a URL juntos, e o texto do template não viaja de novo.

O template também lembra se você lê o caminho, a query ou os dois. Depois da primeira URL, tudo o que você costuma ler volta em uma só ida.

A árvore sintática só é preparada quando você lê `ast.root`, e a lista de erros, quando você lê `errors`.

## Quando o motor falha {#when-the-engine-fails}

Um defeito ou a falta de memória pode parar o motor no meio de uma chamada. Nesse caso, o pacote o descarta e inicia outro.

| O quê | Depois da falha |
| --- | --- |
| a chamada que falhou | lança `The url-ast engine failed on this input and was restarted.`, com o erro original em `cause` |
| a próxima chamada | funciona |
| os templates que você já criou | funcionam, porque o novo motor lê cada um de novo quando ele é usado |

## Memória {#memory}

Todos os templates e URLs de um processo usam o mesmo motor. Se o seu programa usa worker threads, as threads extras do Node, cada uma carrega o próprio motor e gasta a própria memória.

O motor guarda até 64 MB de templates. Acima disso ele reinicia sozinho, e os templates ainda em uso são lidos de novo.

A memória do motor cresce quando é preciso e só diminui quando ele reinicia. Uma única URL muito longa já a faz crescer.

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
