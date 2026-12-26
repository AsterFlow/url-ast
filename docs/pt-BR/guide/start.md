---
description: "Como instalar a url-ast e ler o primeiro valor com tipo?"
---

# Primeiros passos

Ao fim desta página, você consegue ler valores tipados do caminho de uma URL e da query, a parte depois do `?`.

## Instale {#install}

::: code-group

```sh [npm]
npm install url-ast
```

```sh [bun]
bun add url-ast
```

```sh [pnpm]
pnpm add url-ast
```

:::

O pacote roda no Node 20 ou mais novo, no Bun e no Deno, com `import` ou `require`. Ele já traz os tipos do TypeScript e não tem dependências. No navegador, há [um passo a mais](/pt-BR/guide/browser).

Estas páginas descrevem a versão 6, que ainda não está no npm. Até lá, o comando acima instala a 5.0.0, que não tem `Template`. A página [o que mudou](/pt-BR/project/upgrade) compara as duas.

## Leia uma URL {#read-a-url}

Crie um template e leia uma URL com ele:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number?~tab')
const url = template.parse('/users/42?tab=photos')

console.log(url.getParams()) // { id: 42 }
console.log(url.getSearchParams()) // { tab: "photos" }
```

## O que aconteceu {#what-happened}

### O template {#the-template}

O primeiro texto é o template. Ele descreve o formato de uma URL e dá nome aos valores dela. O caminho é feito de segmentos, os pedaços entre duas barras.

| Pedaço | Significado |
| --- | --- |
| `/users` | texto fixo |
| `/:id` | pega o segundo segmento e dá a ele o nome `id` |
| `.number` | converte esse valor em número |
| `?` | inicia a query |
| `~tab` | lê a chave `tab`; o `~` a torna opcional |

### A URL {#the-url}

O segundo texto é uma URL de verdade. Ela vem acompanhada do template que faz a leitura.

### Os valores {#the-values}

O caminho e a query são lidos por chamadas separadas:

| Chamada | Devolve |
| --- | --- |
| `getParams()` | os valores do caminho |
| `getSearchParams()` | os valores da query |

Quando um valor não combina com o tipo, a chamada lança um erro. O caminho `/users/ana` faria isso aqui, porque `ana` não é um número. A página [Erros](/pt-BR/guide/errors) mostra como capturar o erro.

### Os tipos {#the-types}

O TypeScript também lê o template. O número já pode entrar em uma conta, e a chave opcional pode ser `undefined`:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number?~tab')
const url = template.parse('/users/42')

const id: number = url.getParams().id
const tab: string | undefined = url.getSearchParams().tab

console.log(id + 1, tab) // 43 undefined
```

## Guarde o template {#keep-the-template}

Crie cada template uma única vez e use-o para todas as URLs. Assim, o texto dele é lido só uma vez:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number')

console.log(template.parse('/users/42').getParams()) // { id: 42 }
console.log(template.parse('/users/7').getParams()) // { id: 7 }
```

O url-ast não decide qual template corresponde a uma URL. Esse é o trabalho de um roteador, e [os dois funcionam juntos](/pt-BR/guide/server).

## Próximos passos {#next-steps}

- [Templates](/pt-BR/guide/templates): partes opcionais, o resto do caminho, a query e o fragmento.
- [Tipos e valores padrão](/pt-BR/guide/types): o que cada tipo aceita e o que acontece quando falta um valor.
- [Erros](/pt-BR/guide/errors): quais erros existem e quando aparecem.
