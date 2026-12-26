---
description: "Como descrever parâmetros, valores opcionais, padrões, listas e o resto do caminho?"
---

# Templates

Um template descreve o caminho, a query e o fragmento de uma URL. Esta página mostra como escrever cada parte.

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:name/posts/:post.number?~lang')
const url = template.parse('/users/ana/posts/7?lang=en')

console.log(url.getParams()) // { name: "ana", post: 7 }
console.log(url.getSearchParams()) // { lang: "en" }
```

A URL também pode ser um endereço completo, como `https://example.com/users/ana/posts/7`. O protocolo, o host e a porta não são comparados com o template.

Comece o template com uma barra. Sem ela, o primeiro pedaço é lido como host, e nenhum erro aparece: `users/:id` pega o segmento errado.

Um erro no template não lança nada. Ele vai para a lista `template.errors`, que você pode [verificar quando o programa inicia](/pt-BR/guide/errors#check-your-templates).

## Parâmetros do caminho {#path-parameters}

### Dê nome a um segmento {#name-a-segment}

Um parâmetro pega um segmento e dá um nome a ele. Há duas formas de escrever, com o mesmo significado:

| Forma | Com um tipo |
| --- | --- |
| `:id` | `:id.number` |
| `[id]` | `[id.number]` |

Sem tipo, o valor é uma string.

### Um parâmetro por segmento {#one-parameter-per-segment}

Um segmento é um texto fixo ou um único parâmetro. Um nome seguido de ponto pede um tipo, por isso `/files/:name.json` coloca um erro em `template.errors`: não existe um tipo chamado `json`.

Para ler o nome de um arquivo, pegue o segmento inteiro e separe a extensão depois:

```ts
import { Template } from 'url-ast'

const template = new Template('/files/:name')

console.log(template.parse('/files/report.pdf').getParams()) // { name: "report.pdf" }
```

### Texto codificado {#encoded-text}

Os valores são decodificados, então `%20` vira um espaço:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:name')

console.log(template.parse('/users/ana%20maria').getParams()) // { name: "ana maria" }
```

### Texto fixo {#fixed-text}

O texto fixo ocupa um lugar no caminho, mas não é comparado com a URL. Escolher o template é trabalho de um roteador, como explica a página [Uso com roteador ou servidor](/pt-BR/guide/server).

## Partes opcionais {#optional-parts}

Escreva `~` antes do nome. Quando falta o valor, a chave também não aparece:

```ts
import { Template } from 'url-ast'

const template = new Template('/docs/:~page')

console.log(template.parse('/docs/install').getParams()) // { page: "install" }
console.log(template.parse('/docs').getParams()) // {}
```

Com colchetes, tanto `[~page]` quanto `[[page]]` são opcionais.

### Deixe-as por último {#put-them-last}

Os segmentos são lidos pela posição. Um parâmetro opcional antes de um texto fixo pode pegar o segmento errado:

```ts
import { Template } from 'url-ast'

const template = new Template('/:~lang/about')

console.log(template.parse('/about').getParams()) // { lang: "about" }
```

## Capture o resto do caminho {#take-the-rest-of-the-path}

Um catch-all é um parâmetro que captura todos os segmentos restantes, em uma lista. Escreva três pontos antes do nome, entre colchetes:

```ts
import { Template } from 'url-ast'

const template = new Template('/files/[...path]')

console.log(template.parse('/files/2026/report.pdf').getParams()) // { path: [ "2026", "report.pdf" ] }
console.log(template.parse('/files').getParams()) // { path: [] }
```

Quando não sobra nada, a lista fica vazia e nenhum erro é lançado. Colchetes duplos, como em `[[...path]]`, dão os mesmos resultados.

### Ignore o resto {#ignore-the-rest}

Use `*` quando pode haver mais segmentos e você não precisa deles. Esse curinga não devolve nada:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id/*')

console.log(template.parse('/users/42/photos/7').getParams()) // { id: "42" }
```

### Só no fim {#only-at-the-end}

Um catch-all ou um curinga precisa ser a última parte do caminho. Qualquer coisa depois dele, como em `/files/[...path]/edit`, coloca um erro em `template.errors`.

## Query {#query}

Escreva as chaves depois do `?`, separadas por `&`:

```ts
import { Template } from 'url-ast'

const template = new Template('/search?q&page.number=1&~lang')

console.log(template.parse('/search?q=url').getSearchParams())
// { q: "url", page: 1 }

console.log(template.parse('/search?lang=en&page=2&q=url').getSearchParams())
// { lang: "en", page: 2, q: "url" }
```

Cada chave diz o que acontece quando a URL não a tem:

| Chave | Quando está ausente |
| --- | --- |
| `q` | ler a query lança um erro |
| `page.number=1` | o valor é `1` |
| `~lang` | o resultado não tem essa chave |

A página [Tipos e valores padrão](/pt-BR/guide/types) trata dos tipos e dos valores depois do `=`.

### Como as chaves são comparadas {#how-keys-are-matched}

A ordem das chaves na URL não importa.

| Na URL | Resultado |
| --- | --- |
| uma chave que não está no template | é ignorada |
| o mesmo nome com outra letra maiúscula ou minúscula, como `Q` no lugar de `q` | é outra chave |
| uma chave que se repete | vale o último valor; as [listas](/pt-BR/guide/types#lists) guardam todos |

### Espaços {#spaces}

Só `%20` vira um espaço, e um sinal de mais continua sendo um sinal de mais:

```ts
import { Template } from 'url-ast'

const template = new Template('/search?q')

console.log(template.parse('/search?q=url%20parser').getSearchParams()) // { q: "url parser" }
console.log(template.parse('/search?q=url+parser').getSearchParams()) // { q: "url+parser" }
```

Monte os links com `encodeURIComponent()`, que escreve o espaço na forma que o url-ast lê.

### Espaços vindos de um formulário {#spaces-from-a-form}

Formulários HTML e a classe `URLSearchParams` escrevem o espaço como `+`, e um sinal de mais digitado como `%2B`. Para ler o que eles enviam, troque antes cada `+` da query:

```ts
import { Template } from 'url-ast'

const template = new Template('/search?q')
const { pathname, search } = new URL('https://example.com/search?q=url+parser')

const url = template.parse(pathname + search.replaceAll('+', '%20'))
console.log(url.getSearchParams()) // { q: "url parser" }
```

## Fragmento {#fragment}

O fragmento é a parte depois do `#`. O template dá um nome a ele, e o valor é sempre uma string:

```ts
import { Template } from 'url-ast'

const template = new Template('/guide#section')

console.log(template.parse('/guide#install').getFragment()) // { section: "install" }
console.log(template.parse('/guide').getFragment()) // {}
```

### Quando está ausente {#when-it-is-absent}

O resultado é um objeto vazio, como na última linha acima. O tipo do TypeScript continua dizendo que a chave está lá, então confira o valor antes de usar.

### Em um servidor {#on-a-server}

Os navegadores não enviam o fragmento aos servidores. Leia-o em código que roda na página ou em links que você recebe como texto.

## Vindo de outro roteador {#coming-from-another-router}

Algumas formas de outras bibliotecas têm outro significado aqui. Várias não geram erro, então confira estes casos ao copiar rotas.

| Você tem | Escreva | Se deixar como está |
| --- | --- | --- |
| `:id?` | `:~id` | erro em `template.errors` |
| `:id(\d+)` | `:id.number` | erro em `template.errors` |
| `{id}`, `<id>`, `$id` | `:id` | sem erro; é um texto fixo e não devolve nada |
| `*path`, `{*path}` | `[...path]` | sem erro; não devolve nada |
| `:path*` | `[...path]` | sem erro; lê só um segmento |
| `:path+` | `[...path]` | sem erro; lê um segmento, com o nome `path+` |

Você pode [verificar todos os seus templates](/pt-BR/guide/errors#check-your-templates) com poucas linhas. A lista completa de formas está em [Sintaxe dos templates](/pt-BR/reference/syntax).

## Leia uma URL sem template {#read-a-url-without-a-template}

Use `parseUrl()`. Dois-pontos e colchetes não têm significado especial no caminho.

```ts
import { parseUrl } from 'url-ast'

const url = parseUrl('https://example.com:8443/posts?tag=new&tag=url#top')

console.log(url.getHostname(), url.getPort(), url.getPathname()) // example.com 8443 /posts
console.log(url.getSearchParams().get('tag')) // [ "new", "url" ]
console.log(url.getFragment()) // top
```

### O que ele devolve {#what-it-returns}

Sem template, não há nomes nem tipos:

| Chamada | Devolve |
| --- | --- |
| `getSearchParams()` | um `Map` de strings, com uma lista para cada chave repetida |
| `getFragment()` | o texto do fragmento |
