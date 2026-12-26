---
description: "O que significa um código de erro e como corrigi-lo?"
outline: [2, 3]
---

# Códigos de erro

Cada código abaixo diz o que aconteceu, mostra uma entrada que o causa e explica como corrigir.

## Todos os códigos {#all}

Um erro registrado fica em `errors`, na instância. Um erro lançado vem do método que lê o valor. [Erros](/pt-BR/guide/errors) mostra como tratar os dois.

| Código | Como aparece | Em resumo |
| --- | --- | --- |
| [`E_INVALID_SYNTAX`](#e_invalid_syntax) | registrado | o template não é válido |
| [`E_CONSECUTIVE_SLASHES`](#e_consecutive_slashes) | registrado | `//` no caminho de um template |
| [`E_INVALID_CATCH_ALL`](#e_invalid_catch_all) | registrado | um catch-all sem os três pontos |
| [`E_DUPLICATE_PARAM`](#e_duplicate_param) | registrado | dois parâmetros do caminho com o mesmo nome |
| [`E_DECODE_URI`](#e_decode_uri) | registrado | um `%` inválido |
| [`E_INPUT_TOO_LONG`](#e_input_too_long) | registrado | o texto tem mais de 65.535 caracteres |
| [`E_CAST_NUMBER`](#e_cast_number) | lançado, ou registrado para um valor padrão | o valor não é um número |
| [`E_CAST_BOOLEAN`](#e_cast_boolean) | lançado, ou registrado para um valor padrão | o valor não é um booleano |
| [`E_CAST_ENUM`](#e_cast_enum) | lançado, ou registrado para um valor padrão | o valor não está na lista |
| [`E_MISSING_PARAM`](#e_missing_param) | lançado | falta um valor obrigatório |

## E_INVALID_SYNTAX {#e_invalid_syntax}

Um trecho do template não é válido, e a mensagem diz qual. Encontre a sua nas tabelas abaixo; os nomes de parâmetros entre aspas vêm do seu template. Um template pode ter vários erros ao mesmo tempo; corrija o primeiro e confira de novo.

Algumas mensagens terminam com o nome de um caractere em inglês, como Colon (:), Semicolon (;), Ampersand (&), Query (?) ou Slash (/).

A última coluna mostra a correção. As regras estão em [Sintaxe dos templates](/pt-BR/reference/syntax).

### Parâmetros {#syntax-parameters}

| Template | Mensagem | Escreva |
| --- | --- | --- |
| `/users/:` | `Expected a parameter name after ':'.` | `/users/:id` |
| `/users/:id?` | `Unexpected '?' after a parameter. An optional parameter is written ':~id'.` | `/users/:~id` |
| `/users/:id(\d+)` | `Patterns are not supported in 'id(\d+)'. Declare a type instead, such as ':id.number' or ':id.enum[a,b]'.` | `/users/:id.number` |
| `/users/:user id` | `Unexpected delimiter in parameter name 'user id'.` | `/users/:userId` |

### Segmentos {#syntax-segments}

Um segmento é só texto ou só um parâmetro, nunca os dois. Para uma URL como `/users/user-42`, leia o segmento inteiro e separe o texto no seu código.

| Template | Mensagem | Escreva |
| --- | --- | --- |
| `/users/:id-:name` | `Unexpected token ':'. A path segment or variable cannot be followed by 'Colon'.` | `/users/:id/:name` |
| `/users/user-[id]` | `Unexpected '[' inside a segment. A segment is static text or one declaration.` | `/users/[id]` |
| `/users/~id` | `Unexpected '~' at the start of a segment. An optional parameter is written ':~id', and '~' as text is written '%7E'.` | `/users/:~id` |
| `/files/[...path]/edit` | `Unexpected route segment. No further path segments are allowed after a catch-all segment.` | `/files/[...path]` |

A última mensagem também aparece depois de um `*`.

### Colchetes {#syntax-brackets}

| Template | Mensagem | Escreva |
| --- | --- | --- |
| `/users/[id` | `Unclosed '['. Expected a closing bracket.` | `/users/[id]` |
| `/users/[[id]` | `Expected ']]' to close the optional bracket segment.` | `/users/[[id]]` |
| `/users/[]` | `Empty bracket segment. Expected a parameter name.` | `/users/[id]` |
| `/users/[ id ]` | `Bracket segment cannot contain surrounding spaces.` | `/users/[id]` |
| `/users/[.number]` | `Bracket segment needs a name before the type.` | `/users/[id.number]` |
| `/users/[id].number` | `Unexpected '.number' after a bracket segment. The type goes inside the brackets: '[id.number]'.` | `/users/[id.number]` |
| `/users/[id,name]` | `Unexpected delimiter in bracket segment 'id,name'.` | `/users/[id]/[name]` |
| `/users/[id(\d+)]` | `Patterns are not supported in 'id(\d+)'. Declare a type instead, such as '[id.number]' or '[id.enum[a,b]]'.` | `/users/[id.number]` |

### Catch-all {#syntax-catch-all}

| Template | Mensagem | Escreva |
| --- | --- | --- |
| `/files/[...]` | `Empty catch-all segment. Expected a parameter name after '...'.` | `/files/[...path]` |
| `/files/[~...path]` | `An optional catch-all segment is written '[[...path]]'.` | `/files/[[...path]]` |
| `/files/[...path.array]` | `Catch-all segments cannot have a type annotation or a default value.` | `/files/[...path]` |

### Tipos {#syntax-types}

Um ponto sempre inicia um tipo. Para uma chave da query que tem ponto, como `user.name`, escreva `user%2Ename`.

| Template | Mensagem | Escreva |
| --- | --- | --- |
| `/users/:id.int` | `Unknown type annotation 'int'. Allowed: string, number, boolean, array, enum[...].` | `/users/:id.number` |
| `/users/:id.` | `Expected a type after '.'. Allowed: string, number, boolean, array, enum[...].` | `/users/:id` |
| `/users/:id.number[1]` | `Type 'number[1]' does not accept parameters.` | `/users/:id.number` |
| `/users/:role.enum[admin,guest` | `Unclosed '[' in enum type annotation.` | `/users/:role.enum[admin,guest]` |
| `/users/:role.enum[admin]s` | `Unexpected text after the enum list in 'enum[admin]s'.` | `/users/:role.enum[admin]` |

### Query {#syntax-query}

| Template | Mensagem | Escreva |
| --- | --- | --- |
| `/search?=1` | `Expected a search parameter name.` | `/search?page=1` |
| `/search?page:number` | `A search parameter cannot be followed by a variable (':'). Use '.' to define a type or value.` | `/search?page.number` |
| `/search?q?page` | `Unexpected token '?'. A search parameter cannot be followed by 'Query'.` | `/search?q&page` |
| `/login?next=/home` | `Unexpected token '/'. A search parameter cannot be followed by 'Slash'.` | `/login?next=%2Fhome` |
| `/search?sort by` | `Unexpected delimiter in parameter name 'sort by'.` | `/search?sort` |

## E_CONSECUTIVE_SLASHES {#e_consecutive_slashes}

O caminho do template tem duas barras seguidas, muitas vezes porque dois textos foram juntados. As mesmas barras em uma URL não são um erro.

```ts
import { Template } from 'url-ast'

const template = new Template('/users//:id')
console.log(template.errors[0]?.message) // Consecutive slashes are not allowed in the path.
```

Para corrigir, tire uma barra: `/users/:id`.

## E_INVALID_CATCH_ALL {#e_invalid_catch_all}

Um catch-all, o parâmetro que captura o resto do caminho, tem menos de três pontos.

```ts
import { Template } from 'url-ast'

const template = new Template('/files/[..path]')
console.log(template.errors[0]?.message)
// Invalid catch-all syntax. Expected '...' but found an incomplete sequence.
```

Para corrigir, escreva os três pontos: `/files/[...path]`.

## E_DUPLICATE_PARAM {#e_duplicate_param}

Dois parâmetros do caminho têm o mesmo nome, e o resultado ficaria só com o último valor.

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id/posts/:id')
console.log(template.errors[0]?.message) // Duplicate parameter name found: "id".
```

Para corrigir, dê um nome a cada um: `/users/:id/posts/:post`. O caminho e a query podem usar o mesmo nome, porque cada um tem seu próprio resultado.

## E_DECODE_URI {#e_decode_uri}

Um sinal de porcentagem não inicia um caractere [codificado com porcentagem](/pt-BR/reference/syntax#encoding) válido. Para corrigir, escreva o sinal como `%25`.

### Em um template {#decode-template}

| Template | Mensagem | Escreva |
| --- | --- | --- |
| `/sales/:rate%` | `Failed to decode URI component for a variable.` | `/sales/:rate%25` |
| `/sales?rate%` | `Failed to decode URI component for a search parameter.` | `/sales?rate%25` |
| `/sales?rate=100%` | `Failed to decode URI component for a search parameter value.` | `/sales?rate=100%25` |

A query é verificada quando você a lê. As duas últimas linhas só são registradas depois de uma chamada a `getSearchParams()` no template.

### Em uma URL lida sem template {#decode-url}

O par inválido fica fora do resultado, e o erro é registrado:

```ts
import { parseUrl } from 'url-ast'

const url = parseUrl('/sales?rate=100%&year=2026')

console.log([...url.getSearchParams().keys()]) // [ "year" ]
console.log(url.errors[0]?.code) // E_DECODE_URI
```

Uma URL lida com um template nunca dá este código. O texto inválido fica como foi escrito.

## E_INPUT_TOO_LONG {#e_input_too_long}

O template ou a URL tem mais de 65.535 caracteres. Os valores continuam sendo lidos, mas a [árvore sintática](/pt-BR/reference/api#ast), usada por editores e linters, fica vazia.

```ts
import { Template } from 'url-ast'

const template = new Template('/files/:name')
const url = template.parse('/files/' + 'a'.repeat(70_000))

console.log(url.getParams().name.length) // 70000
console.log(url.errors[0]?.message) // The input is longer than 65535 characters and has no node tree.
```

Se você não espera URLs desse tamanho, recuse-as no servidor antes de ler.

## E_CAST_NUMBER {#e_cast_number}

Um valor declarado como `number` não é um número decimal.

| Template | URL | Mensagem |
| --- | --- | --- |
| `/users/:id.number` | `/users/ana` | `Invalid numeric value: "ana".` |
| `/products?price.number` | `/products?price=1,5` | `Invalid numeric value: "1,5".` |
| `/search?page.number=1` | `/search?page=` | `Invalid numeric value: "".` |

Para corrigir, envie um número na URL. Se outro texto for um valor válido, tire o tipo do template. A última linha mostra que um valor vazio é recusado mesmo quando existe um valor padrão.

### Valor padrão errado {#number-default}

Quando o próprio valor padrão não é um número, o erro fica registrado no template. Ele também é lançado quando o valor padrão é usado.

| Template | Mensagem | Escreva |
| --- | --- | --- |
| `/search?page.number=first` | `Invalid numeric value: "first".` | `/search?page.number=1` |

## E_CAST_BOOLEAN {#e_cast_boolean}

Um valor declarado como `boolean` não é um dos quatro textos aceitos. Maiúsculas e minúsculas não fazem diferença.

| Texto aceito | Valor |
| --- | --- |
| `true` ou `1` | `true` |
| `false` ou `0` | `false` |

| Template | URL | Mensagem |
| --- | --- | --- |
| `/users?active.boolean` | `/users?active=yes` | `Invalid boolean value: "yes". Expected 'true', 'false', '1', or '0'.` |
| `/users?active.boolean` | `/users?active` | `Invalid boolean value: "". Expected 'true', 'false', '1', or '0'.` |

Para corrigir, envie um dos quatro textos. Uma chave sem valor, como na última linha, não significa `true`.

### Valor padrão errado {#boolean-default}

| Template | Mensagem | Escreva |
| --- | --- | --- |
| `/users?active.boolean=yes` | `Invalid boolean value: "yes". Expected 'true', 'false', '1', or '0'.` | `/users?active.boolean=true` |

## E_CAST_ENUM {#e_cast_enum}

Um valor não está na lista do seu `enum`. A mensagem mostra os valores permitidos.

| Template | URL | Mensagem |
| --- | --- | --- |
| `/products?sort.enum[price,name]` | `/products?sort=age` | `Value "age" is not allowed. Allowed: "price", "name".` |
| `/products?sort.enum[price,name]` | `/products?sort=Price` | `Value "Price" is not allowed. Allowed: "price", "name".` |
| `/products?sort.enum[price,name]` | `/products?sort=` | `Empty segment is not allowed. Allowed: "price", "name".` |
| `/products?sort.enum[price,name]` | `/products?sort=price,` | `Empty segment is not allowed. Allowed: "price", "name".` |
| `/products?sort.enum[]` | `/products?sort=price` | `No values are allowed for this enum (declaration is enum[]).` |

Para corrigir, envie um valor da lista, com as mesmas maiúsculas e minúsculas, ou acrescente o valor ao template. A vírgula separa valores, então uma no final deixa um valor vazio.

### Valor padrão errado {#enum-default}

| Template | Mensagem | Escreva |
| --- | --- | --- |
| `/products?sort.enum[price,name]=age` | `Value "age" is not allowed. Allowed: "price", "name".` | `/products?sort.enum[price,name]=price` |

## E_MISSING_PARAM {#e_missing_param}

Um parâmetro obrigatório está ausente da URL. O caminho é curto demais ou tem um segmento vazio naquele lugar, ou a query não tem a chave.

| Template | URL | Mensagem |
| --- | --- | --- |
| `/users/:id` | `/users` | `Missing value for the parameter "id". Declare it as '~id' to make it optional.` |
| `/search?q` | `/search` | `Missing value for the parameter "q". Declare it as '~q' to make it optional.` |
| `/search?q` | `/search?Q=shoes` | `Missing value for the parameter "q". Declare it as '~q' to make it optional.` |

Os nomes diferenciam maiúsculas de minúsculas, como mostra a última linha. Escolha a correção pelo papel do valor:

| O valor | Correção |
| --- | --- |
| precisa ser enviado | envie-o na URL |
| pode faltar | torne-o opcional: `/users/:~id` |
| tem um valor habitual | dê a ele um valor padrão: `/users/:id=me` |

## Erros sem código {#without-code}

Estes são erros comuns do JavaScript, e não `ErrorLog`. Eles vêm da forma como o pacote foi chamado ou iniciado, exceto o último.

### A entrada precisa ser uma string {#input-type}

O primeiro argumento é uma `URL`, um número ou nada. Passe um texto, como o `href` da URL.

```txt
TypeError: url-ast: the input must be a string, …
```

### O template precisa ser um Analyze {#template-type}

O template foi passado como texto. Vem da classe antiga `Analyze`. Use `new Template(template).parse(url)`.

```txt
TypeError: url-ast: the template must be an Analyze, …
```

### A entrada é longa demais {#input-length}

Um template ou uma URL tem no máximo 4.194.304 caracteres. Um texto maior é recusado antes da leitura:

```text
RangeError: url-ast: the input has 5000000 characters, and the limit is 4194304
```

Limite o tamanho no seu servidor também. URLs reais raramente passam de alguns milhares de caracteres.

### Bytes incompletos em fromBuffer() {#buffer-end}

Os bytes passados a `fromBuffer()` estão incompletos. Passe todos os bytes que `getBuffer()` retornou.

```txt
RangeError: url-ast: the buffer ends before its tree does
```

### O motor não está pronto {#engine-not-ready}

Em um navegador, houve uma chamada antes de iniciar o motor, o programa em WebAssembly que lê o texto. Espere `initWasm()` primeiro, como mostra [Navegador e edge](/pt-BR/guide/browser).

```txt
Error: The url-ast engine is not ready. …
```

### O motor falhou {#engine-failed}

O motor parou e foi iniciado de novo. A próxima chamada funciona; por favor, [avise qual foi a entrada](https://github.com/AsterFlow/url-ast/issues).

```txt
Error: The url-ast engine failed on this input and was restarted.
```
