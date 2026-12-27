---
description: "Como usar em um servidor ou com um roteador e responder 400?"
---

# Uso com roteador ou servidor

Um roteador escolhe qual função responde a uma URL. O url-ast não faz isso: ele lê os valores depois que a função foi escolhida.

## Leia uma requisição {#read-a-request}

Servidores que usam o padrão `Request` entregam uma URL completa. Passe-a como está:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number?~tab')
const request = new Request('https://example.com/users/42?tab=photos')

const url = template.parse(request.url)
console.log(url.getParams(), url.getSearchParams()) // { id: 42 } { tab: "photos" }
```

As posições em um erro são contadas a partir do início do texto que você passa. Para deixar o host fora delas, passe só o caminho e a query.

## Responda a uma requisição {#answer-a-request}

Crie o template fora do handler, a função que responde, e leia os valores dentro dele. Neste servidor, o roteador do Bun escolhe o handler:

```js
import { Template, ErrorLog } from 'url-ast'

const template = new Template('/users/:id.number')

Bun.serve({
	routes: {
		'/users/:id': (request) => {
			try {
				return Response.json(template.parse(request.url).getParams())
			} catch (error) {
				if (!(error instanceof ErrorLog)) throw error
				return Response.json({ code: error.code, param: error.param }, { status: 400 })
			}
		},
	},
})
```

O próprio roteador responde aos caminhos que não conhece:

| URL | Status | Corpo |
| --- | --- | --- |
| `/users/42` | 200 | `{"id":42}` |
| `/users/ana` | 400 | `{"code":"E_CAST_NUMBER","param":"id"}` |
| `/posts/42` | 404 | vazio |

Limite o tamanho das URLs que o seu servidor aceita. Uma URL muito longa aumenta a memória usada pelo processo.

`getHostname()` não diz se um endereço é seguro. Antes de o seu servidor abrir uma URL que veio de fora, ou redirecionar para ela, compare `new URL(url).hostname` com uma lista de hosts que você aceita.

Um valor decodificado pode ter `/`, `..` ou o caractere zero: `/files/..%2Fkey` dá `"../key"`. Confira antes de usar como nome de arquivo.

## Deixe o roteador escolher a rota {#let-the-router-choose-the-route}

Use o padrão do roteador para a escolha e o template para os valores.

### Ache a rota com o Reminist {#find-the-route-with-reminist}

O [Reminist](https://asterflow.github.io/Reminist/pt-BR/) é um roteador do mesmo autor. Guarde um template em cada rota. O método `match`, disponível a partir da versão 2.1, acha a rota de uma URL e deixa os valores para o url-ast ler:

```ts
import { Reminist } from 'reminist'
import { Template } from 'url-ast'

const router = new Reminist({ keys: ['GET'] })
	.add('GET', '/users/:id', new Template('/users/:id.number?~tab'))
	.add('GET', '/files/*', new Template('/files/[...path]'))

const url = '/users/42?tab=photos'
const request = router.match('GET', url)?.store.parse(url)

request?.getParams() // { id: 42 }
request?.getSearchParams() // { tab: "photos" }
```

Quando nenhuma rota responde, `match` devolve `null` e `request` fica `undefined`: responda 404. Para guardar também a função que responde, passe um objeto com os dois, como `{ template, handler }`.

### Escreva o caminho duas vezes {#write-the-path-twice}

Em qualquer roteador, registre o caminho no roteador, na sintaxe dele. No handler, use um template para o mesmo caminho e acrescente os tipos e a query.

### Mantenha o mesmo prefixo {#keep-the-prefix-equal}

Os segmentos são lidos pela posição, então o template precisa descrever o caminho que você passa para ele. Se o roteador remove um prefixo como `/api`, deixe-o fora do template. Se o roteador o mantém, o template também precisa dele.

## Um servidor com `node:http` {#a-server-with-node-http}

No Node, `request.url` contém só o caminho e a query. Passe o valor como está.

```js
import { createServer } from 'node:http'
import { Template, ErrorLog } from 'url-ast'

const template = new Template('/users/:id.number')

createServer((request, response) => {
	try {
		response.end(JSON.stringify(template.parse(request.url).getParams()))
	} catch (error) {
		const isBadUrl = error instanceof ErrorLog
		response.statusCode = isBadUrl ? 400 : 500
		response.end(isBadUrl ? JSON.stringify({ code: error.code, param: error.param }) : '')
	}
}).listen(3000)
```

Este servidor não tem roteador, então ele também responde a `/posts/42` como se fosse um usuário. [A última seção](#why-it-cannot-choose-the-route) explica o motivo.

Um erro que não é um `ErrorLog` não é culpa da requisição, por isso a resposta é 500.

O `Deno.serve()` também não tem roteador. Ele chama a sua função com um `Request`, então leia `request.url` como no [primeiro exemplo](#read-a-request).

## Por que ele não pode escolher a rota {#why-it-cannot-choose-the-route}

A leitura dos valores não compara o texto fixo do template com a URL. Segmentos a mais também são ignorados:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number')

console.log(template.parse('/posts/42').getParams()) // { id: 42 }
console.log(template.parse('/users/42/photos').getParams()) // { id: 42 }
```

### Compare o texto fixo {#compare-the-fixed-text}

`getStaticProps()` faz essa comparação. Ele devolve os valores do caminho como strings, sem conversão, ou `{}` quando o caminho não corresponde:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number')

console.log(template.parse('/users/42').getStaticProps()) // { id: "42" }
console.log(template.parse('/posts/42').getStaticProps()) // {}
```

### Um resultado vazio nem sempre indica que o caminho não corresponde {#an-empty-result-is-not-always-a-mismatch}

É por isso que essa chamada não substitui um roteador. Um caminho que corresponde também dá `{}` nestes casos:

| Template | URL | Motivo |
| --- | --- | --- |
| `/users` | `/users` | o template não tem parâmetros |
| `/users/:~id` | `/users` | o valor opcional está ausente |
| `/list/:page.number=1` | `/list` | esta chamada não usa o valor padrão |
| `/files/*` | `/files/a` | um curinga não devolve nada |
