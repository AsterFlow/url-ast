---
description: "Qual a velocidade em relação a outras bibliotecas, e onde outra é mais rápida?"
---

<script setup>
import Results from '../../data/results.vue'
</script>

# Desempenho

Quanto tempo o url-ast leva para ler uma URL, ao lado de outras bibliotecas, e onde outra biblioteca é mais rápida.

## O que é medido {#what-is-measured}

Cada biblioteca lê as mesmas URLs, e os resultados mostram o tempo médio de uma leitura. Quanto menor o tempo, melhor.

| Caso | O que lê |
| --- | --- |
| request | os parâmetros do caminho e a query de uma URL, com um template |
| query | a query |
| parse | a URL inteira |
| pathname | o caminho |
| hostname | o host |

O caso "request" é o mais próximo do uso real. O template dele é criado uma vez, antes das leituras, [como no seu código](/pt-BR/guide/start#keep-the-template):

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number/posts/:slug?page.number=1&q')
const url = template.parse('/users/1000/posts/hello-world?page=10&q=searchterm')

console.log(url.getParams()) // { id: 1000, slug: "hello-world" }
console.log(url.getSearchParams()) // { page: 10, q: "searchterm" }
```

### Outras bibliotecas {#libraries}

Cada biblioteca só participa dos casos que oferece.

| Nome nos resultados | O que é |
| --- | --- |
| `native-url` | `URL`, a classe que vem com o Node, o Bun e os navegadores |
| `url-parse` | lê URLs |
| `qs`, `fast-querystring`, `query-string` | leem queries |
| `url-ast@5.0.0` | a versão 5 |
| `url-ast@4.1.3` | a última versão 4 |
| `url-ast@3.0.1 (ts)` | a última versão 3 |

### Diferenças no trabalho {#differences}

As bibliotecas nem sempre fazem o mesmo trabalho, então leia estes casos com cuidado:

| Caso | Diferença |
| --- | --- |
| request | as outras bibliotecas não têm templates, então cada uma recebe [o código extra](https://github.com/AsterFlow/url-ast/blob/main/bench/src/parser/template.ts) que uma aplicação escreveria para o mesmo resultado |
| parse | o url-ast também registra a posição de cada parte da URL, e a `URL` não |
| parse | `qs` e `fast-querystring` leem a URL inteira como se fosse uma query |
| query | o `qs` também pode devolver objetos aninhados |

## Resultados {#results}

<Results />

## Onde o url-ast perde {#where-url-ast-loses}

Outras bibliotecas são mais rápidas em duas tarefas. Para dividir uma URL inteira em partes, use `new URL()`. Para ler só a query, como texto, o `fast-querystring` leva menos tempo no Bun.

A tabela mostra todos os casos em que outra biblioteca foi mais rápida.

<Results losses />

## URLs feitas para serem lentas {#hard-inputs}

Alguém pode enviar a um servidor uma URL montada para demorar a ser lida, como uma com milhares de `[`. Medimos URLs desse tipo com 16 KB, o limite padrão do Node para os cabeçalhos de uma requisição.

Nenhuma levou mais de 3 ms no computador citado nos resultados. O tempo cresce na proporção do tamanho da URL.

## Faça a sua medição {#run-it-yourself}

Prepare o repositório como mostra a página [Como contribuir](/pt-BR/project/contribute) e rode:

```sh
cd bench && bun install && cd ..
bun run benchmark
```

O comando imprime uma tabela para cada caso e grava todas em `BENCHMARK.md`. Só compare resultados do mesmo computador.
