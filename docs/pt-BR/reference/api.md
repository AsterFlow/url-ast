---
description: "O que cada classe, método e função retorna e lança?"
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

Os bytes guardam só o texto, que é lido de novo ao carregar. Por isso, um template carregado tem os mesmos `errors` e a mesma árvore. Bytes salvos pela versão 5 também carregam, e bytes cortados lançam um `RangeError`.

O TypeScript não conhece os tipos dos valores de um template carregado.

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

Templates e URLs têm a árvore no campo `ast`:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number?~tab=posts')
const url = template.parse('/users/42?tab=info')

console.log(template.ast.root.path.segments.length) // 2
console.log(template.ast.root.query?.parameters[0]?.name) // tab
console.log(url.ast.root.query?.parameters[0]?.value?.value) // info
```

Os nós são objetos simples no estilo ESTree, o formato das árvores sintáticas de JavaScript, com os nomes da norma de URLs, a RFC 3986. Por isso, o protocolo é `scheme` e o hostname é `host`.

`parse(text)` retorna o mesmo `ast` sem um `Template`. Para ler o texto como URL, passe `{ mode: 'url' }` como segundo argumento.

### Campos {#ast-fields}

| Campo | Conteúdo |
| --- | --- |
| `input` | o texto |
| `errors` | os erros do texto |
| `isDynamic` | se o caminho tem um parâmetro ou `*`; sempre `false` para uma URL |
| `root` | o primeiro nó, que contém todos os outros |

A árvore é montada quando você lê `root`. Ler `errors` ou `isDynamic` não monta a árvore.

### Tipos de nó {#node-kinds}

Todo nó tem um `type`, um `start` e um `end`. `input.slice(node.start, node.end)` é o texto do nó.

| `type` | Parte do texto | Outros campos |
| --- | --- | --- |
| `UrlTemplate` | um template inteiro | `raw`, `scheme`, `authority`, `path`, `query`, `fragment` |
| `Url` | uma URL inteira | os mesmos |
| `Authority` | o endereço, como `example.com:8443` | `userinfo`, `host`, `port` |
| `Path` | o caminho | `segments` |
| `PathSegment` | o texto entre duas `/` | `parts` |
| `Query` | o texto depois de `?` | `parameters` |
| `Parameter` | um parâmetro de um template, no caminho ou na query | `name`, `optional`, `catchAll`, `typeAnnotation`, `default` |
| `QueryPair` | um par da query de uma URL, como `tab=info` | `name`, `value` |
| `TypeAnnotation` | o tipo de um parâmetro | `name`, `members` |
| `Wildcard` | `*` no caminho | nenhum |
| `Literal` | qualquer outro texto | `value`, `raw` |
| `Invalid` | uma parte com erro, explicado em `errors` | `raw` |

`optional` é `true` só quando o template marca o parâmetro com `~` ou `[[ ]]`. Um parâmetro com valor padrão tem esse valor em `default`.

`null` quer dizer que a parte não foi escrita, e um texto ou uma lista vazia, que ela está vazia: `/a` tem `query: null`, e `/a?` tem uma `query` sem parâmetros.

Em um `Literal`, `raw` é o texto como foi escrito e `value` é o texto sem escapes: `a%20b` tem o `value` `"a b"`. O endereço e os valores de um `enum` mantêm os escapes em `value`. O `userinfo` pode conter uma senha, então não o grave em um log.

Cada nó tem um tipo do TypeScript com o sufixo `Node`, como `ParameterNode`. `ASTNode` é qualquer um deles, e `NodeOf<'Parameter'>` é o nó de um `type`.

### Encontrar um nó {#ast-find}

`walk(node, enter)` visita um nó e tudo o que há dentro dele, na ordem do texto. Confira o `type` para encontrar o que você quer.

```ts
import { Template, walk } from 'url-ast'

const template = new Template('/users/:id.number/posts/:post')

walk(template.ast.root, (node) => {
	if (node.type === 'Parameter') console.log(node.name, node.start, node.end)
})
// id 7 17
// post 24 29
```

Quando `enter` retorna `false`, `walk` pula o que há dentro daquele nó. O segundo argumento de `enter` é o nó pai.

`visitorKeys` lista os campos de cada `type` que guardam outros nós, para ferramentas que percorrem a árvore por conta própria.

```ts
import { visitorKeys } from 'url-ast'

console.log(visitorKeys.Parameter) // [ "typeAnnotation", "default" ]
```

### Imprimir a árvore {#ast-tojson}

`toJSON()` retorna `root`, e por isso `JSON.stringify()` escreve a árvore inteira. `toString()` retorna uma tabela colorida para um terminal, com os primeiros 80 caracteres de cada texto.

```ts
import { Template } from 'url-ast'

const template = new Template('/*')
console.log(JSON.stringify(template.ast.root.path))
// {"type":"Path","start":0,"end":2,"segments":[{"type":"PathSegment","start":1,"end":2,"parts":[{"type":"Wildcard","start":1,"end":2}]}]}
```
