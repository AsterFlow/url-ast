---
outline: [2, 3]
---

# Referência da API

As classes, as funções e os tipos do pacote. Se esta é sua primeira visita, comece por [Primeiros passos](/pt-BR/guide/start).

## Caminhos de importação {#imports}

O motor é o programa em WebAssembly que lê o texto. No navegador e no edge (servidores perto do usuário, geralmente sem Node), você mesmo o inicia, com [`initWasm()`](#initwasm).

| Caminho | Onde usar | É preciso iniciar o motor |
| --- | --- | --- |
| `url-ast` | Node, Bun e Deno, com `import` ou `require` | não |
| `url-ast` | um bundler que gera código para o navegador | sim |
| `url-ast/browser` | código de navegador e edge, só com `import` | sim |
| `url-ast/wasm/wasm_bg.wasm` | o arquivo do motor, para bundlers que precisam do endereço dele | - |

`url-ast` e `url-ast/browser` exportam os mesmos nomes.

## Template {#template}

Um template que você cria uma vez e usa para várias URLs. `parse()` lê uma URL com ele.

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number?~tab')
const url = template.parse('/users/42?tab=info')

console.log(url.getParams()) // { id: 42 }
console.log(url.getSearchParams()) // { tab: "info" }
```

Crie o template uma vez: ele serve para qualquer número de URLs. Um valor que não combina com o tipo é lançado quando você o lê, não pelo `parse()`. Uma entrada que não é string lança um `TypeError`.

Em um template, os métodos abaixo retornam os nomes. Em uma URL, retornam os valores.

### parseUrl() {#parseurl}

Lê uma URL sem template, como `parseUrl(url)`.

```ts
import { parseUrl } from 'url-ast'

console.log(parseUrl('https://example.com/users').getHostname()) // example.com
```

### getParams() {#getparams}

Retorna os valores do caminho, convertidos para os tipos declarados. Em um template, retorna os nomes.

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number/:~tab')

console.log(template.getParams()) // [ "id", "tab" ]
console.log(template.parse('/users/42').getParams()) // { id: 42 }
```

Um parâmetro opcional ausente não tem chave no resultado. Um valor recusado, ou a falta de um obrigatório, lança um [`ErrorLog`](#errorlog).

### getSearchParams() {#getsearchparams}

Retorna os valores da query, convertidos para os tipos declarados. Lança erros nos mesmos casos que [`getParams()`](#getparams), e cada método verifica só a sua parte da URL.

```ts
import { Template } from 'url-ast'

const template = new Template('/search?q&page.number=1')
console.log(template.parse('/search?q=shoes').getSearchParams()) // { q: "shoes", page: 1 }
```

Um template, ou uma URL lida sem template, devolve um `Map`:

| Lido de | Valor no `Map` |
| --- | --- |
| um template | o texto do valor padrão, ou `""` |
| uma URL sem template | o texto, ou uma lista de textos quando a chave se repete |

```ts
import { parseUrl } from 'url-ast'

const url = parseUrl('/search?q=shoes&tag=a&tag=b')

console.log(url.getSearchParams().get('q')) // shoes
console.log(url.getSearchParams().get('tag')) // [ "a", "b" ]
```

### getFragment() {#getfragment}

Retorna o texto depois de `#`, com o nome que o template dá a ele. Sem template, retorna só o texto.

```ts
import { Template, parseUrl } from 'url-ast'

const template = new Template('/guide#section')

console.log(template.parse('/guide#install').getFragment()) // { section: "install" }
console.log(parseUrl('/guide#install').getFragment()) // install
```

### getStaticProps() {#getstaticprops}

Retorna os valores do caminho como texto, sem conversão. O resultado é `{}` quando o texto fixo do caminho é diferente.

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number')

console.log(template.parse('/users/42').getStaticProps()) // { id: "42" }
console.log(template.parse('/orders/42').getStaticProps()) // {}
```

Um resultado vazio nem sempre quer dizer que o caminho é outro. [Uso com roteador ou servidor](/pt-BR/guide/server) explica o motivo.

### Endereço e caminho {#address}

Quatro métodos retornam as partes do endereço como texto. Os três primeiros retornam `undefined` quando a entrada não tem essa parte.

| Método | Resultado para `https://example.com:8443/users/42?tab=info` |
| --- | --- |
| `getProtocol()` | `"https"` |
| `getHostname()` | `"example.com"` |
| `getPort()` | `"8443"` |
| `getPathname()` | `"/users/42"` |

```ts
import { parseUrl } from 'url-ast'

const url = parseUrl('https://example.com:8443/users/42')
console.log(url.getHostname(), url.getPort()) // example.com 8443
```

Em um template, `getPathname()` retorna o caminho sem tipos nem valores padrão, como `/users/:id`.

### errors {#errors}

A lista de erros de um template, cada um deles um [`ErrorLog`](#errorlog). Ela fica vazia quando o template é válido.

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.int')

console.log(template.errors.map((error) => error.code)) // [ "E_INVALID_SYNTAX" ]
console.log(template.hasErrors()) // true
```

Para uma URL, só dois códigos podem aparecer na lista: [`E_DECODE_URI`](/pt-BR/reference/codes#e_decode_uri) e [`E_INPUT_TOO_LONG`](/pt-BR/reference/codes#e_input_too_long). Um valor que não combina com o template é lançado, e não entra na lista.

### formatErrors() {#formaterrors}

Retorna os erros como texto para um terminal e aponta o lugar de cada um. Sem erros, o texto é `No errors found.`

```ts
import { stripVTControlCharacters } from 'node:util'
import { Template } from 'url-ast'

const template = new Template('/users/:id?')
console.log(stripVTControlCharacters(template.formatErrors()))
// Error [E_INVALID_SYNTAX] at col 10: Unexpected '?' after a parameter. An optional parameter is written ':~id'.
// /users/:id?
//           ^
```

O texto sempre tem códigos de cor, que o exemplo remove. A coluna começa em zero.

### Salvar e carregar {#buffer}

`getBuffer()` transforma um template em bytes, e `Template.fromBuffer()` cria o template de novo. Para guardar uma URL, basta o texto dela.

```ts
import { Template } from 'url-ast'

const saved = new Template('/users/:id.number').getBuffer()
const template = Template.fromBuffer(saved)

console.log(template.parse('/users/42').getParams()) // { id: 42 }
```

A lista de erros não é salva. O TypeScript não conhece os tipos dos valores de um template carregado.

### Outros membros {#members}

| Membro | Em um template | Em uma URL |
| --- | --- | --- |
| `mode` | `"template"` | `"url"` |
| `input` | o texto do template | o texto da URL |
| `base` | `undefined` | o template, quando há um |
| `ast` | a [árvore sintática](#ast) dele | a [árvore sintática](#ast) dela |
| `hasErrors()` | `true` quando `errors` não está vazia | o mesmo |

## Analyze (obsoleto) {#analyze}

Até a versão 5, `Analyze` fazia o trabalho de `Template` e `parse()`. Ele ainda funciona na versão 6 e sai na versão 7.

| Antes | Agora |
| --- | --- |
| `new Analyze(template)` | `new Template(template)` |
| `new Analyze(url, template)` | `template.parse(url)` |
| `new Analyze(url, { mode: 'url' })` | `parseUrl(url)` |
| `analyze.setParser(template)` | `template.parse(url)` |
| `Analyze.create()`, `parseAndAnalyze()` | `new Template(template)`, `template.parse(url)` |
| `Analyze.fromBuffer(bytes)` | `Template.fromBuffer(bytes)` |

## ErrorLog {#errorlog}

A classe de todo erro que tem código. Ela estende `Error`.

```ts
import { Template, ErrorLog } from 'url-ast'

const template = new Template('/users/:id.number')
try {
	template.parse('/users/ana').getParams()
} catch (error) {
	if (error instanceof ErrorLog) console.log(JSON.stringify(error))
}
// {"message":"Invalid numeric value: \"ana\".","code":"E_CAST_NUMBER","start":7,"end":10,"param":"id"}
```

| Campo | Conteúdo |
| --- | --- |
| `code` | nome estável, listado em [Códigos de erro](/pt-BR/reference/codes) |
| `message` | uma linha de texto em inglês; cita o valor recusado, não a URL inteira |
| `start` | posição do primeiro caractere do erro na entrada |
| `end` | posição depois do último caractere |
| `param` | nome do parâmetro, quando um valor foi recusado |

### toString() {#errorlog-tostring}

Retorna o código e a mensagem em uma linha. Com a entrada como argumento, retorna o texto colorido de [`formatErrors()`](#formaterrors) para esse erro.

```ts
import { Template } from 'url-ast'

const template = new Template('/users/[id')
console.log(template.errors[0]?.toString())
// ErrorLog [E_INVALID_SYNTAX]: Unclosed '['. Expected a closing bracket.
```

## initWasm() {#initwasm}

Inicia o motor e resolve para `true`. É necessário no navegador e no edge.

```ts
import { initWasm } from 'url-ast'

console.log(await initWasm()) // true
```

O Node, o Bun e o Deno iniciam o motor com o import, e neles a chamada retorna na hora.

O argumento é opcional e diz onde está o motor. [Navegador e edge](/pt-BR/guide/browser) mostra quando passar cada um.

| Argumento | Conteúdo |
| --- | --- |
| texto ou `URL` | o endereço do arquivo do motor |
| `Request` ou `Response` | o download do arquivo |
| bytes | o conteúdo do arquivo |
| `WebAssembly.Module` | o motor, já compilado |

### isWasmAvailable {#iswasmavailable}

Diz se o motor está pronto. No navegador, é `false` até `initWasm()` terminar.

```ts
import { isWasmAvailable } from 'url-ast'

console.log(isWasmAvailable) // true
```

## Tipos do TypeScript {#types}

Estes tipos leem um template sem executá-lo. [Tipos e valores padrão](/pt-BR/guide/types) mostra onde o tipo e o valor são diferentes.

```ts
import type { ParseParams, ParseSearch } from 'url-ast'

const params: ParseParams<'/users/:id.number'> = { id: 42 }
const search: ParseSearch<'/search?q&page.number=1'> = { q: 'shoes', page: 2 }

console.log(params.id, search.page) // 42 2
```

### Tipos de um template {#template-types}

| Tipo | O que é |
| --- | --- |
| `ParseParams<T>` | o resultado de `getParams()` para o template `T` |
| `ParseSearch<T>` | o resultado de `getSearchParams()` |
| `ParseFragment<T>` | o resultado de `getFragment()` |
| `ParsePath<T>` | os três juntos: `params`, `searchParams` e `fragment` |
| `NormalizePath<T>` | o caminho sem tipos, valores padrão, query e fragmento |

### Tipos da API {#api-types}

| Tipo | O que é |
| --- | --- |
| `Template<T>` | o que `new Template()` retorna para o template `T` |
| `ParsedUrl<U, T>` | o que `parse()` retorna para a URL `U` e o template `T` |
| `ParseMode` | `'template'` ou `'url'` |
| `WasmInput` | o argumento de `initWasm()` |

## Árvore sintática {#ast}

A árvore sintática é um template ou uma URL dividida em partes. Cada parte é um nó, e um nó pode ter outros nós dentro dele. Ela serve para ferramentas que trabalham com templates, como um editor ou um linter; para ler valores, você não precisa dela.

`parse()` retorna a árvore de um texto, lido como template. Para ler o texto como URL, passe `{ mode: 'url' }` como segundo argumento.

```ts
import { parse } from 'url-ast'

const tree = parse('/users/:id.number?page.number=1#top')

for (const node of tree.getPathNodes()) console.log(tree.getContent(node))
// users
// :id.number
```

Os resultados das tabelas abaixo são deste `tree`. Um template e uma URL têm a mesma árvore no campo `ast`.

### Campos {#ast-fields}

| Campo | Conteúdo | Resultado |
| --- | --- | --- |
| `input` | o texto | `"/users/:id.number?page.number=1#top"` |
| `isDynamic` | se o caminho tem um parâmetro ou `*`; sempre `false` para uma URL | `true` |
| `errors` | os erros do texto | `[]` |
| `nodes` | os nós de fora | 4 nós |
| `flatNodes` | todos os nós, na ordem do texto | 8 nós |

### Categorias de nó {#node-kinds}

A categoria diz que parte do texto um nó é. Cada uma é um número com um nome, e você importa os nomes de `url-ast`:

| Nome | Parte do texto |
| --- | --- |
| `InternalExpression.Path` | texto fixo do caminho |
| `InternalExpression.Dynamic` | um parâmetro do caminho |
| `InternalExpression.DynamicCatchAll` | `[...name]` |
| `InternalExpression.DynamicOptionalCatchAll` | `[[...name]]` |
| `InternalExpression.Wildcard` | `*` |
| `InternalExpression.Parameter` | um parâmetro da query |
| `InternalExpression.Fragment` | o nome do fragmento |
| `ParameterDelimiters.Query` | a query inteira |
| `GeneralDelimiters.Hash` | o fragmento inteiro |
| `InternalExpression.Variable` | o nome e o tipo dentro de um parâmetro |
| `InternalExpression.Type` | um tipo |
| `InternalExpression.Default` | um valor padrão |
| `OriginExpression.Protocol` | o protocolo |
| `OriginExpression.Hostname` | o host |
| `OriginExpression.Port` | a porta |

### Encontrar um nó {#ast-find}

O resultado é `undefined` quando nada é encontrado.

| Método | Encontra | Exemplo | Resultado |
| --- | --- | --- | --- |
| `getPathNodes()` | os nós do caminho | `tree.getPathNodes().length` | `2` |
| `getQueryNode()` | o nó da query inteira | `tree.getQueryNode()?.body.length` | `2` |
| `getFragmentNode()` | o nó do fragmento | `tree.getFragmentNode()?.start` | `31` |
| `getOriginNodes()` | o protocolo, o host e a porta | `tree.getOriginNodes().hostname` | `undefined` |
| `getNode(text)` | o nó com exatamente este texto, incluindo o tipo | `tree.getNode('id.number')?.start` | `8` |
| `getNodeByType(kind)` | o primeiro nó de uma [categoria](#node-kinds) | `tree.getNodeByType(InternalExpression.Parameter)?.start` | `18` |
| `getContent(node)` | o texto de um nó | `tree.getContent(tree.nodes[0])` | `"users"` |

### Campos de um nó {#node}

```ts
import { InternalExpression, parse } from 'url-ast'

const node = parse('/users/:~id').getNodeByType(InternalExpression.Dynamic)
console.log(node?.start, node?.end, node?.optional) // 7 11 true
```

| Campo | Conteúdo |
| --- | --- |
| `expression` | a [categoria](#node-kinds) do nó |
| `start` | posição do primeiro caractere dele no texto |
| `end` | posição depois do último caractere dele |
| `type` | o tipo declarado, como `ContentTypes.Number`, ou `0`; em um parâmetro do caminho, leia-o no nó `InternalExpression.Variable` do `body` |
| `optional` | `true` para um parâmetro opcional |
| `body` | os nós dentro dele |

### Imprimir a árvore {#ast-tojson}

`toJSON()` retorna a árvore como um objeto simples, agrupada por origem, caminho, query e fragmento. Passe `true` para receber as categorias como texto.

Os tipos do resultado são `ASTJSON` e, para cada nó, `NodeJSON`.

`toString()` retorna uma tabela colorida para um terminal.

```ts
import { parse } from 'url-ast'

const tree = parse('/users/:id.number')
console.log(tree.toJSON(true).path?.body.map((node) => node.kind)) // [ "PathSegment", "DynamicSegment" ]
```
