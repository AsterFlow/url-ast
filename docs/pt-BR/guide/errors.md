---
description: "Como achar um erro no template e tratar uma URL recusada?"
---

# Erros

Depois desta página, você consegue capturar o erro de uma URL inválida e encontrar os erros nos seus próprios templates.

```ts
import { Template, ErrorLog } from 'url-ast'

const template = new Template('/users/:id.number')

try {
	template.parse('/users/ana').getParams()
} catch (error) {
	if (!(error instanceof ErrorLog)) throw error
	console.log(error.code, error.param) // E_CAST_NUMBER id
	console.log(error.message) // Invalid numeric value: "ana".
}
```

## Dois momentos {#two-moments}

| | Erro em um template | Valor inválido em uma URL |
| --- | --- | --- |
| Vem | do seu código | de fora |
| Aparece | na lista `errors` do template | lançado pela chamada que lê o valor |

### No template {#in-the-template}

Criar um template com erro não lança nada, e ele continua lendo URLs da melhor forma possível. Aqui o tipo não existe, então o valor é uma string:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.int')

console.log(template.errors.length) // 1
console.log(template.parse('/users/42').getParams()) // { id: "42" }
```

Um desses erros também é lançado mais tarde: um valor padrão do tipo errado, como `page.number=one`, quando a URL não traz o valor.

### Na URL {#in-the-url}

Os valores são conferidos quando você os lê, não quando você chama `parse()`. Cada chamada confere a sua parte:

| Chamada | Confere |
| --- | --- |
| `getParams()` | o caminho |
| `getSearchParams()` | a query |

Um valor recusado apenas lança o erro e não entra na lista `errors` dessa URL.

## Responda com 400 {#answer-400}

Em um servidor, primeiro [verifique seus templates](#check-your-templates). Depois disso, um `ErrorLog` lançado significa que a requisição está errada, e a resposta usual é o status 400. A página [Uso com roteador ou servidor](/pt-BR/guide/server#answer-a-request) tem um servidor completo.

### O que o erro contém {#what-the-error-contains}

Estes são os campos para o primeiro exemplo desta página:

| Campo | Conteúdo | Exemplo |
| --- | --- | --- |
| `code` | nome estável do erro | `E_CAST_NUMBER` |
| `param` | nome do parâmetro | `id` |
| `message` | explicação em inglês | `Invalid numeric value: "ana".` |
| `start`, `end` | posição na URL, sem incluir `end` | `7`, `10` |

Use `code` e `param` na sua lógica e nos textos traduzidos. A página [Códigos de erro](/pt-BR/reference/codes) explica cada código e como corrigir.

### Um erro por vez {#one-error-at-a-time}

Cada chamada para no primeiro problema, então a resposta informa um parâmetro por vez. Quando precisar do caminho e da query, coloque as duas chamadas dentro do `try`.

### Dados privados {#private-data}

A mensagem pode citar o valor recusado, mas nunca a URL inteira. Se um parâmetro carrega um e-mail ou um token, deixe `message` fora dos logs e das respostas.

## Verifique seus templates {#check-your-templates}

Mostre os erros de todos os templates quando o seu programa iniciar. Um `%` inválido na query só é registrado depois que ela é lida, por isso o laço chama `getSearchParams()` antes:

```ts
import { Template } from 'url-ast'

const templates = [new Template('/users/:id.number'), new Template('/posts/:id?')]

for (const template of templates) {
	template.getSearchParams()
	for (const error of template.errors) console.log(error.code, error.start, error.message)
}
// E_INVALID_SYNTAX 10 Unexpected '?' after a parameter. An optional parameter is written ':~id'.
```

Nesses erros, a posição é no texto do template, e `param` não é preenchido.

### Em um teste {#in-a-test}

Rode o mesmo laço e espere que cada lista `errors` tenha tamanho 0.

## Mostre um erro no terminal {#show-an-error-in-a-terminal}

`formatErrors()` devolve os erros de um template como texto, com uma marca embaixo de cada posição:

```js
import { Template } from 'url-ast'

const template = new Template('/posts/:id?')
console.log(template.formatErrors())
```

```txt
Error [E_INVALID_SYNTAX] at col 10: Unexpected '?' after a parameter. An optional parameter is written ':~id'.
/posts/:id?
          ^
```

As colunas começam em 0. O texto sempre contém códigos de cor do terminal, então não o grave em um arquivo nem em uma página HTML.

### Um erro lançado {#a-thrown-error}

Para um erro que você capturou, `error.toString(url)` dá o mesmo formato. Passe a ele o texto da URL.

## Argumentos errados {#wrong-arguments}

Passar algo que não é uma string é um erro no código que chama o url-ast. Isso lança um `TypeError`, não um `ErrorLog`, então não deve virar um 400. A seção [Erros sem código](/pt-BR/reference/codes#without-code) lista as mensagens e as correções.
