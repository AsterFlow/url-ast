---
description: "O que significa cada forma de um template, com uma URL e o resultado?"
outline: [2, 3]
---

# Sintaxe dos templates

Todas as formas que um template aceita, cada uma com uma URL e o resultado. Para aprendê-las uma tarefa por vez, leia [Templates](/pt-BR/guide/templates).

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number?~tab#section')
const url = template.parse('/users/42?tab=info#top')

console.log(url.getParams()) // { id: 42 }
console.log(url.getSearchParams()) // { tab: "info" }
console.log(url.getFragment()) // { section: "top" }
```

As tabelas mostram o resultado do método daquela parte da URL. Um resultado que começa com `E_` é o [código do erro](/pt-BR/reference/codes) que o método lança.

## Estrutura completa {#shape}

Um template descreve a forma de uma URL e dá nome aos seus valores. Ele tem as partes de uma URL, na mesma ordem, e todas são opcionais.

```txt
https://example.com:8443 /users/:id.number ?page.number=1&~q #section
origem                   caminho           query             fragmento
```

### Segmentos {#segments}

O caminho é formado por segmentos, os trechos entre duas barras. Um segmento é só texto fixo ou só um parâmetro, nunca os dois.

### Primeira barra {#first-slash}

Comece o caminho com uma barra. Sem ela, o primeiro trecho é lido como host: `users/:id` tem o host `users`.

### Origem {#origin}

Um template pode ter protocolo, host e porta. Eles são guardados, mas não são comparados com os da URL.

### Ordem dentro de um parâmetro {#order}

Só o nome é obrigatório. As outras marcas vêm sempre nesta ordem:

```txt
~name.type=default
```

## Caracteres com significado {#characters}

| Caractere | Significado em um template | Exemplo |
| --- | --- | --- |
| `/` | separa segmentos | `/users/me` |
| `:` | inicia um parâmetro | `/users/:id` |
| `[` `]` | delimitam um parâmetro ou a lista de um `enum` | `/users/[id]` |
| `[[` `]]` | delimitam um parâmetro opcional | `/users/[[id]]` |
| `~` | antes do nome: o parâmetro é opcional | `/users/:~id` |
| `.` | depois do nome: inicia o tipo | `/users/:id.number` |
| `=` | inicia o valor padrão | `/users/:id=me` |
| `...` | antes do nome, entre colchetes: captura o resto do caminho | `/files/[...path]` |
| `*` | como segmento: aceita o resto do caminho | `/files/*` |
| `?` | inicia a query | `/search?q` |
| `&` `;` | separam parâmetros da query | `/search?q&page` |
| `#` | inicia o fragmento | `/guide#section` |

## Caminho {#path}

Os resultados desta seção vêm de `getParams()`.

### Texto fixo {#static}

Um texto sem marca ocupa um segmento e não dá nenhum valor. Ele não é comparado com a URL, como mostra a última linha; [Uso com roteador ou servidor](/pt-BR/guide/server) explica o que fazer.

| Template | URL | Resultado |
| --- | --- | --- |
| `/users/me` | `/users/me` | `{}` |
| `/users/:id` | `/users/42/` | `{ id: "42" }` |
| `/users/:id` | `/orders/42` | `{ id: "42" }` |

Estes caracteres são recusados no texto fixo:

| Recusado | Motivo |
| --- | --- |
| `:` `[` | iniciam um parâmetro, que precisa de um segmento só dele |
| `&` `;` | pertencem à query |
| `~`, no começo de um segmento | torna um parâmetro opcional, como em `:~id` |
| `//` | há um segmento vazio entre as duas barras |

Para escrever um desses caracteres como texto, codifique-o: `%3A` para `:`, `%5B` para `[` e `%7E` para um `~` no começo de um segmento. `/a%3Ab/:id` descreve o caminho `/a:b/42`.

### Parâmetro obrigatório: `:name` ou `[name]` {#required}

Captura um segmento. As duas formas dão o mesmo resultado, e a chamada lança um erro quando o segmento está ausente.

| Template | URL | Resultado |
| --- | --- | --- |
| `/users/:id` | `/users/42` | `{ id: "42" }` |
| `/users/[id]` | `/users/42` | `{ id: "42" }` |
| `/users/:id/posts/:post` | `/users/ana/posts/7` | `{ id: "ana", post: "7" }` |
| `/users/:id` | `/users` | `E_MISSING_PARAM` |
| `/users/:id` | `/users/` | `E_MISSING_PARAM` |

### Parâmetro opcional: `:~name`, `[~name]` ou `[[name]]` {#optional}

Pode estar ausente, e nesse caso não tem chave no resultado. As três formas significam o mesmo.

| Template | URL | Resultado |
| --- | --- | --- |
| `/users/:~id` | `/users/42` | `{ id: "42" }` |
| `/users/:~id` | `/users` | `{}` |
| `/users/[~id]` | `/users` | `{}` |
| `/users/[[id]]` | `/users` | `{}` |

Os parâmetros são preenchidos por posição, da esquerda para a direita. Na próxima tabela, o único segmento vai para o parâmetro opcional e falta o obrigatório:

| Template | URL | Resultado |
| --- | --- | --- |
| `/:~a/:b` | `/1` | `E_MISSING_PARAM` |

Só um parâmetro pode ser opcional, no caminho ou na [query](#query). Texto fixo não pode: `/~v1/users/:id` é um erro, registrado em `template.errors`. Para um prefixo que pode faltar, use dois templates, `/v1/users/:id` e `/users/:id`, e registre os dois caminhos no roteador.

### Tipo: `:name.type` ou `[name.type]` {#path-type}

Converte o texto para o tipo que vem depois do ponto. Os nomes estão em [Nomes dos tipos](#types).

| Template | URL | Resultado |
| --- | --- | --- |
| `/users/:id.number` | `/users/42` | `{ id: 42 }` |
| `/users/[id.number]` | `/users/42` | `{ id: 42 }` |
| `/users/[[id.number]]` | `/users` | `{}` |
| `/users/:id.number` | `/users/ana` | `E_CAST_NUMBER` |

### Valor padrão: `:name=value` ou `[name=value]` {#path-default}

É usado quando o segmento está ausente. Um valor padrão vazio (`:id=`) é o mesmo que nenhum.

| Template | URL | Resultado |
| --- | --- | --- |
| `/users/:id=me` | `/users` | `{ id: "me" }` |
| `/list/:page.number=1` | `/list` | `{ page: 1 }` |
| `/list/[page.number=1]` | `/list/7` | `{ page: 7 }` |
| `/users/:id=` | `/users` | `E_MISSING_PARAM` |

### Catch-all: `[...name]` ou `[[...name]]` {#catch-all}

Captura todos os segmentos restantes, em uma lista. As duas formas dão o mesmo resultado, e a lista fica vazia quando não resta nada.

| Template | URL | Resultado |
| --- | --- | --- |
| `/files/[...path]` | `/files/a/b/c` | `{ path: ["a", "b", "c"] }` |
| `/files/[...path]` | `/files/a//b` | `{ path: ["a", "b"] }` |
| `/files/[...path]` | `/files` | `{ path: [] }` |
| `/files/[[...path]]` | `/files` | `{ path: [] }` |
| `/:org/files/[...path]` | `/acme/files/a/b` | `{ org: "acme", path: ["a", "b"] }` |

Um catch-all precisa ser o último segmento. Ele não tem tipo nem valor padrão.

### Curinga: `*` {#wildcard}

Aceita o resto do caminho e não retorna nada. Também precisa ser o último segmento; para ler o resto do caminho, use um [catch-all](#catch-all).

| Template | URL | Resultado |
| --- | --- | --- |
| `/files/*` | `/files/a/b` | `{}` |
| `/:org/*` | `/acme/files/a` | `{ org: "acme" }` |

## Query {#query}

Os resultados desta seção vêm de `getSearchParams()`.

### Chave obrigatória: `name` {#query-required}

A chave precisa estar na URL, com ou sem valor. Os nomes diferenciam maiúsculas de minúsculas, e as chaves que não estão no template são ignoradas.

| Template | URL | Resultado |
| --- | --- | --- |
| `/search?q` | `/search?q=shoes` | `{ q: "shoes" }` |
| `/search?q` | `/search?q=` | `{ q: "" }` |
| `/search?q` | `/search?q` | `{ q: "" }` |
| `/search?q` | `/search` | `E_MISSING_PARAM` |
| `/search?q` | `/search?Q=shoes` | `E_MISSING_PARAM` |
| `/search?q` | `/search?q=shoes&utm=x` | `{ q: "shoes" }` |

### Chave opcional: `~name` {#query-optional}

Pode estar ausente, e nesse caso não aparece no resultado.

| Template | URL | Resultado |
| --- | --- | --- |
| `/search?~q` | `/search?q=shoes` | `{ q: "shoes" }` |
| `/search?~q` | `/search` | `{}` |

### Tipo e valor padrão: `name.type=value` {#query-type}

Funcionam como no caminho. O valor padrão só é usado quando a chave está ausente, então um valor vazio ainda é convertido.

| Template | URL | Resultado |
| --- | --- | --- |
| `/search?page.number` | `/search?page=2` | `{ page: 2 }` |
| `/search?page.number=1` | `/search` | `{ page: 1 }` |
| `/search?page.number=1` | `/search?page=` | `E_CAST_NUMBER` |
| `/search?at=12:30` | `/search` | `{ at: "12:30" }` |
| `/login?next=%2Fhome` | `/login` | `{ next: "/home" }` |

Como mostra a última linha, uma barra em um valor padrão é escrita `%2F`, sua forma [codificada com porcentagem](#encoding).

### Vários parâmetros: `&` ou `;` {#separators}

Os dois caracteres separam parâmetros em um template. Em uma URL, o ponto e vírgula é texto comum.

| Template | URL | Resultado |
| --- | --- | --- |
| `/search?q&page.number` | `/search?q=shoes&page=2` | `{ q: "shoes", page: 2 }` |
| `/search?q;page.number` | `/search?q=shoes&page=2` | `{ q: "shoes", page: 2 }` |
| `/search?q;page.number=1` | `/search?q=a;page=2` | `{ q: "a;page=2", page: 1 }` |

### Chaves repetidas {#repeated}

Vale o último valor, exceto em `array` e `enum`, que juntam todos. Os colchetes fazem parte do nome da chave.

| Template | URL | Resultado |
| --- | --- | --- |
| `/search?q` | `/search?q=a&q=b` | `{ q: "b" }` |
| `/search?tags.array` | `/search?tags=a&tags=b,c` | `{ tags: ["a", "b", "c"] }` |
| `/search?ids[].array` | `/search?ids[]=1&ids[]=2` | `{ "ids[]": ["1", "2"] }` |

## Fragmento {#fragment}

Todo o texto depois de `#` é o nome. Um fragmento não tem tipo, valor padrão nem marca de opcional: seu valor é texto, e ele não tem chave quando está ausente.

| Template | URL | Resultado de `getFragment()` |
| --- | --- | --- |
| `/guide#section` | `/guide#install` | `{ section: "install" }` |
| `/guide#section` | `/guide#first%20steps` | `{ section: "first steps" }` |
| `/guide#section` | `/guide` | `{}` |
| `/guide#section` | `/guide#` | `{}` |

## Nomes dos tipos {#types}

Os nomes dos tipos são escritos em minúsculas. Sem tipo, o valor é texto. [Tipos e valores padrão](/pt-BR/guide/types) lista os valores que cada tipo aceita.

| Template | URL | Resultado |
| --- | --- | --- |
| `/x?v` | `/x?v=42` | `{ v: "42" }` |
| `/x?v.string` | `/x?v=42` | `{ v: "42" }` |
| `/x?v.number` | `/x?v=42` | `{ v: 42 }` |
| `/x?v.boolean` | `/x?v=true` | `{ v: true }` |
| `/x?v.array` | `/x?v=a,b` | `{ v: ["a", "b"] }` |
| `/x?v.enum[a,b]` | `/x?v=a` | `{ v: ["a"] }` |

### Formas de `enum` {#enum-forms}

O nome também tem um plural, que significa o mesmo. Sem uma lista, qualquer texto é aceito; uma lista vazia não aceita nada.

| Template | URL | Resultado |
| --- | --- | --- |
| `/x?v.enums[a,b]` | `/x?v=a,b` | `{ v: ["a", "b"] }` |
| `/x?v.enum` | `/x?v=a` | `{ v: ["a"] }` |
| `/x?v.enum[]` | `/x?v=a` | `E_CAST_ENUM` |

## Caracteres permitidos em nomes {#names}

Letras, com ou sem acento, dígitos, `_` e `-` funcionam em qualquer lugar. Estes caracteres não são permitidos:

| Onde | Não fazem parte de um nome |
| --- | --- |
| `:name` | espaço em branco, `(` `)` `,` `;` `~` `&` `:` `[` `]` |
| `[name]` | os mesmos, e também `*` `/` `?` `#` |
| query | espaço em branco, `,` `*` `~` `:` `?` `/` |
| fragmento | nada é recusado |

Sem colchetes, um `*` termina o nome e não gera erro: `:path*` declara um parâmetro chamado path.

Fora do fragmento, um ponto também termina o nome e inicia o tipo. Um sinal de igual termina o nome e inicia o valor padrão.

### Nomes com outros caracteres {#encoded-names}

Escreva o caractere [codificado com porcentagem](#encoding). Um ponto, por exemplo, é `%2E`.

| Template | URL | Resultado |
| --- | --- | --- |
| `/search?user%2Ename` | `/search?user.name=ana` | `{ "user.name": "ana" }` |
| `/menu/:café` | `/menu/1` | `{ "café": "1" }` |

O nome só é decodificado em tempo de execução. O tipo do TypeScript o mantém como você escreveu.

## Codificação com porcentagem {#encoding}

Um caractere codificado com porcentagem é escrito como um sinal de porcentagem e seus bytes em hexadecimal, como `%20` para um espaço.

### Na URL {#encoding-url}

A URL é dividida primeiro e decodificada depois, então uma barra codificada não inicia um novo segmento.

| Template | URL | Resultado |
| --- | --- | --- |
| `/users/:name` | `/users/ana%20maria` | `{ name: "ana maria" }` |
| `/files/[...path]` | `/files/a%2Fb/c` | `{ path: ["a/b", "c"] }` |
| `/search?q` | `/search?q=a+b` | `{ q: "a+b" }` |
| `/search?q` | `/search?q=100%` | `{ q: "100%" }` |

As duas últimas linhas mostram que um sinal de mais não é um espaço e que um sinal de porcentagem inválido fica como foi escrito.

### No template {#encoding-template}

Os nomes e os valores padrão são decodificados. A lista de um `enum` não é, então escreva os valores dela sem codificação.

| Template | URL | Resultado |
| --- | --- | --- |
| `/x?v.enum[café]` | `/x?v=caf%C3%A9` | `{ v: ["café"] }` |
| `/x?v.enum[caf%C3%A9]` | `/x?v=caf%C3%A9` | `E_CAST_ENUM` |

## Como uma URL é lida {#url}

Em uma URL, as marcas de um template são texto comum. As tabelas desta seção usam `parseUrl(url)`.

### Protocolo, host e porta {#url-origin}

São retornados como foram escritos: sem verificação e sem alteração.

| URL | Chamada | Resultado |
| --- | --- | --- |
| `https://shop.example.com:8443/orders` | `getPort()` | `"8443"` |
| `https://example.com:99999/` | `getPort()` | `"99999"` |
| `HTTPS://Shop.example.com/orders` | `getProtocol()` | `"HTTPS"` |
| `localhost:3000/orders` | `getHostname()` | `"localhost"` |
| `http://[::1]:80/orders` | `getHostname()` | `"[::1]"` |
| `users/1` | `getHostname()` | `"users"` |

### Usuário e senha {#url-user}

São pulados e ficam só no campo `input`.

| URL | Chamada | Resultado |
| --- | --- | --- |
| `https://user:pw@shop.example.com:8443/orders` | `getHostname()` | `"shop.example.com"` |
| `http://a.com\@b.com/` | `getHostname()` | `"a.com"`, para onde o navegador também vai |

### Caminho {#url-path}

É retornado como foi escrito: não é decodificado, e `..` não é resolvido. Uma URL que começa com duas barras é um caminho, e não um endereço sem protocolo.

| URL | Chamada | Resultado |
| --- | --- | --- |
| `https://example.com` | `getPathname()` | `"/"` |
| `/a//b/` | `getPathname()` | `"/a//b/"` |
| `/a/../caf%C3%A9` | `getPathname()` | `"/a/../caf%C3%A9"` |
| `/:id/[x]/*` | `getPathname()` | `"/:id/[x]/*"` |
| `//cdn.example.com/x` | `getPathname()` | `"//cdn.example.com/x"` |
| `//cdn.example.com/x` | `getHostname()` | `undefined` |

### Query e fragmento {#url-query}

O primeiro sinal de igual termina a chave. Uma chave repetida tem uma lista de valores, e um par sem chave é ignorado.

| URL | Chamada | Resultado |
| --- | --- | --- |
| `/a?x=1=2` | `getSearchParams()` | `Map { "x" => "1=2" }` |
| `/a?x=1&x=2` | `getSearchParams()` | `Map { "x" => ["1", "2"] }` |
| `/a?x&=1` | `getSearchParams()` | `Map { "x" => "" }` |
| `/a#x?y=1` | `getFragment()` | `"x?y=1"` |

## Limites {#limits}

| Limite | Valor | Acima dele |
| --- | --- | --- |
| caracteres em um template ou URL | 65.535 | os valores continuam sendo lidos, mas [`E_INPUT_TOO_LONG`](/pt-BR/reference/codes#e_input_too_long) é registrado e a [árvore sintática](/pt-BR/reference/api#ast) fica vazia |
| caracteres em um template ou URL | 4.194.304 | [`RangeError`](/pt-BR/reference/codes#input-length) |
| erros de um template | 64 | os outros ficam de fora |
