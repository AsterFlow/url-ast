---
description: "Quais tipos de valor existem, o que cada um aceita e o que um valor vazio dá?"
---

# Tipos e valores padrão

Depois desta página, você consegue escolher o tipo de cada parâmetro e sabe o que acontece com um valor ausente, vazio ou errado.

```ts
import { Template } from 'url-ast'

const template = new Template('/search?page.number&safe.boolean=true&~tags.array')
const url = template.parse('/search?page=2&tags=url,parser')

console.log(url.getSearchParams())
// { page: 2, tags: [ "url", "parser" ], safe: true }
```

## Os tipos {#the-types}

O tipo vem depois do nome e de um ponto. Ele funciona do mesmo jeito no caminho e na query.

| Tipo | Aceita | Recusa | No TypeScript |
| --- | --- | --- | --- |
| `string`, ou sem tipo | qualquer texto | nada | `string` |
| `number` | `42`, `-3.5`, `.5`, `1e3`, `007` | texto vazio, `abc`, `12abc`, `1,5`, `1_000`, `0x10`, `NaN`, `Infinity` | `number` |
| `boolean` | `true`, `false`, `1`, `0`, em maiúsculas ou minúsculas | texto vazio, `yes`, `on`, `2` | `boolean` |
| `array` | qualquer texto, separado a cada vírgula | nada | `string[]` |
| `enum[a,b]` | um ou mais dos valores listados, separados por vírgula | qualquer outro valor, texto vazio | `string[]` |

### Valores recusados {#refused-values}

A chamada que lê um valor recusado lança um erro com um código, como `E_CAST_NUMBER`. A página [Erros](/pt-BR/guide/errors) mostra como capturar o erro.

### Inteiros longos {#long-integers}

Os números são números do JavaScript, então inteiros muito longos perdem dígitos. Leia um id longo como string:

```ts
import { Template } from 'url-ast'

const template = new Template('/compare/:first.number/:second')
const url = template.parse('/compare/9007199254740993/9007199254740993')

console.log(url.getParams().first) // 9007199254740992
console.log(url.getParams().second) // 9007199254740993
```

### Outras regras {#other-rules}

Não existem outros tipos, nem regras como valor mínimo ou padrão de texto. Faça essas verificações no seu código, depois de ler o valor.

## Listas {#lists}

`array` e `enum` sempre devolvem uma lista, mesmo com um só valor. Na query, os valores podem vir com vírgulas, com a chave repetida ou com os dois:

```ts
import { Template } from 'url-ast'

const template = new Template('/search?tags.array')

console.log(template.parse('/search?tags=url').getSearchParams()) // { tags: [ "url" ] }
console.log(template.parse('/search?tags=url,ast&tags=wasm').getSearchParams()) // { tags: [ "url", "ast", "wasm" ] }
```

### Valores com vírgula {#values-with-a-comma}

Uma vírgula sempre separa dois valores, mesmo quando vem codificada na URL como `%2C`. Para um texto que pode ter vírgulas, use o tipo `string`.

### Só valores listados {#only-listed-values}

Um `enum` aceita os valores que estão entre os colchetes e recusa qualquer outro. Ele pode receber mais de um por vez, então confira o tamanho da lista se precisar de exatamente um.

```ts
import { Template } from 'url-ast'

const template = new Template('/search?sort.enum[date,name]')

console.log(template.parse('/search?sort=name').getSearchParams()) // { sort: [ "name" ] }
console.log(template.parse('/search?sort=name,date').getSearchParams()) // { sort: [ "name", "date" ] }
```

### Maiúsculas e espaços {#letter-case-and-spaces}

| | `array` | `enum` |
| --- | --- | --- |
| Maiúsculas e minúsculas | mantidas | precisam ser iguais: `Name` é recusado quando a lista tem `name` |
| Espaços em volta de um valor | mantidos | removidos |

## Valores padrão {#defaults}

Escreva o valor padrão depois do `=`. Ele é convertido para o tipo do parâmetro e só é usado quando o parâmetro está ausente:

```ts
import { Template } from 'url-ast'

const template = new Template('/posts/:page.number=1?size.number=20')

const first = template.parse('/posts')
console.log(first.getParams(), first.getSearchParams()) // { page: 1 } { size: 20 }

const third = template.parse('/posts/3?size=50')
console.log(third.getParams(), third.getSearchParams()) // { page: 3 } { size: 50 }
```

### Um valor padrão que não combina {#a-default-that-does-not-fit}

Um valor padrão do tipo errado, como `page.number=one`, é um erro no template. Ele lança um erro sempre que a URL não traz o valor. [Verifique seus templates](/pt-BR/guide/errors#check-your-templates) para encontrá-lo antes disso.

### Um valor padrão vazio {#an-empty-default}

Se não houver nada depois do `=`, não há valor padrão.

## Obrigatório, opcional ou com valor padrão {#required-optional-or-default}

Um parâmetro é obrigatório, a menos que tenha `~` ou um valor padrão. Estes são os resultados para uma chave da query:

| Declaração | `/posts` | `/posts?page=` | `/posts?page=two` |
| --- | --- | --- | --- |
| `page.number` | lança `E_MISSING_PARAM` | lança `E_CAST_NUMBER` | lança `E_CAST_NUMBER` |
| `~page.number` | resultado sem `page` | lança `E_CAST_NUMBER` | lança `E_CAST_NUMBER` |
| `page.number=1` | `1` | lança `E_CAST_NUMBER` | lança `E_CAST_NUMBER` |

### Valores vazios na query {#empty-values-in-the-query}

Uma chave sem texto está vazia, não ausente, por isso o valor padrão não é usado. O resultado depende do tipo:

| Tipo | Resultado de `?key=` ou `?key` |
| --- | --- |
| `string` | `""` |
| `array` | `[ "" ]`, uma lista com uma string vazia |
| `number`, `boolean`, `enum` | lança um erro |

### Segmentos vazios no caminho {#empty-segments-in-the-path}

No caminho, um segmento vazio conta como ausente, então o valor padrão é usado:

```ts
import { Template } from 'url-ast'

const template = new Template('/posts/:page.number=1')

console.log(template.parse('/posts/').getParams()) // { page: 1 }
```

## Tipos no TypeScript {#types-in-typescript}

Os tipos vêm do texto do template, sem nada para gerar ou declarar:

```ts
import { Template } from 'url-ast'

const template = new Template('/search?q&page.number=1&~tags.array')
const { q, page, tags } = template.parse('/search?q=url').getSearchParams()

const next: number = page + 1
const list: string[] = tags ?? []

console.log(q.toUpperCase(), next, list) // URL 2 []
```

Um valor opcional pode ser `undefined`. Sem o `?? []`, o compilador recusa a linha que o usa.

Nos casos abaixo, o tipo diz menos do que o valor, ou algo diferente dele.

### Valores de um enum {#values-of-an-enum}

Um `enum` tem o tipo `string[]`, e não uma união dos seus valores.

### Opcional com valor padrão {#optional-with-a-default}

`~page.number=1` pode ser `undefined` no tipo, embora o valor padrão sempre o preencha. Tire a marca de opcional para ter o tipo simples.

### Um template em uma variável {#a-template-in-a-variable}

O compilador precisa ver o texto do template, então passe-o diretamente ou guarde-o em uma `const`. Quando a variável tem o tipo geral `string`, os resultados não têm nomes conhecidos.

### Nomes codificados {#encoded-names}

Escreva os nomes como texto comum, como `:café`. Na forma codificada `:caf%C3%A9`, o tipo tem a chave codificada, e o resultado tem a decodificada.

### Tipos desconhecidos {#unknown-types}

Um tipo que não existe, como `id.int`, é lido como string. O erro aparece na lista [`template.errors`](/pt-BR/guide/errors#in-the-template).
