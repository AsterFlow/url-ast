---
description: "O que mudou em cada versão?"
---

# Histórico de versões

As versões seguem o [Versionamento Semântico](https://semver.org/lang/pt-BR/). As datas são as das publicações no npm, em UTC.

## 6.0.3 (2026-12-27)

- O pacote instalado ficou 48% menor: 270 KB, contra 524 KB na 6.0.2. Os arquivos de `import` e de `require` compartilham um só motor comprimido, `dist/cjs/engine.js`, e as declarações de tipos não se repetem mais. Em troca, a importação leva alguns milissegundos a mais, para descomprimir o motor.

## 6.0.2 (2026-12-26)

- `getStaticProps()` aceita o resto do caminho quando o template termina em `*`. Para `/:org/*` e `/acme/files/a` ele dava `{}`, porque procurava uma estrela na URL. Agora dá `{ org: "acme" }`, como `getParams()`.
- No Node.js, URLs de 17 a 32 caracteres são lidas mais rápido.
- A engine consegue ler os valores em posições que um roteador já encontrou.

## 6.0.1 (2026-12-26)

Correções de um teste de segurança da biblioteca. Não foi encontrado nenhum caso em que uma URL leia ou escreva memória fora do lugar.

- `getHostname()` encerra o host em uma barra invertida, como os navegadores. Para `http://good.com\@evil.com/` ele dava `evil.com`, mas um navegador vai para `good.com`.
- `ast.toString()` corta cada texto da tabela em 80 caracteres. Uma URL de 16 KB gerava uma tabela de 257 milhões de caracteres e parava o processo por cerca de 8 segundos.
- `error.toString(url)`, `formatErrors()` e `ast.toString()` trocam os caracteres de controle da URL. Eles podiam limpar um terminal ou escrever uma linha falsa em um log.
- As mensagens de erro também escapam os caracteres que invertem a direção do texto.
- Um template ou uma URL com mais de 4.194.304 caracteres lança um `RangeError` antes da leitura. Vários textos seguidos de dezenas de megabytes podiam usar toda a memória do processo.
- Um parâmetro chamado `__proto__` é devolvido como os outros. Ele se perdia, e uma lista com esse nome trocava o protótipo do resultado.

## 6.0.0 (2026-12-26)

A árvore sintática é nova, a antiga foi removida e alguns resultados mudaram. O motor, o programa em WebAssembly que lê o texto, foi reescrito de Rust para [Blood](https://github.com/anomalyco/blood).

Uma correção está nos tipos inferidos. Eles agora funcionam com `exactOptionalPropertyTypes`, uma opção que o `tsc --init` liga. Com ela, a 5.0.0 dava `string[]` em `getParams()` e um `Map` em `getSearchParams()`, mesmo com um template.

Estes resultados mudaram. A página [Da versão 5 para a 6](/pt-BR/project/upgrade) traz um exemplo e uma correção para cada um.

- Um item da query sem nome (`?q&=1`) é um erro, e o valor dele não vai mais para o item anterior.
- Um valor mantém um caractere invisível (U+FEFF) no começo, que antes era removido.
- Os valores padrão são decodificados: `?next=%2Fhome` dá `/home`.
- `?` e `#` dentro da lista `enum[...]` de um parâmetro do caminho não iniciam mais uma query ou um fragmento no template.
- Os nomes codificados com porcentagem são decodificados, no caminho e na query.
- `getSearchParams()` de um template lista `page`, onde antes listava `page.number`.
- Um fragmento com um `%` inválido é devolvido como foi escrito.
- Uma lista `enum[` sem o colchete final aceita só os valores listados.
- Tipos vazios e nomes inválidos, como `/:a.` e `/pre[id]`, são registrados em `errors`.
- Um `~` no começo de um segmento de texto, como em `/~x/:id`, é um erro e continua no caminho. Antes ele sumia.
- No navegador, [mais algumas chamadas](/pt-BR/project/upgrade#in-the-browser-before-the-engine-starts) precisam de `initWasm()` antes.

### Mudanças incompatíveis

Todas, menos a última, só afetam o código que usa a árvore sintática. A seção [Troque a árvore sintática](/pt-BR/project/upgrade#syntax-tree) lista o que usar no lugar de cada nome removido.

- `ast.root` contém a árvore nova: objetos simples com um `type` em texto, como `Parameter`, e os nomes da norma de URLs, a RFC 3986.
- A classe `Node`, `ast.nodes`, `ast.flatNodes`, `ast.expressions` e os métodos que encontravam nós, como `getPathNodes()` e `getContent()`, foram removidos.
- `InternalExpression`, `ContentTypes` e as outras listas de tipos de nó foram removidas, com as funções auxiliares delas e os tipos dos nós antigos.
- `ast.toJSON()` retorna `ast.root` e não tem argumento. `ast.toString()` também não tem argumentos.
- `ast.getBuffer()`, `AST.fromBuffer()` e as opções `nodes`, `isDynamic` e `ast`, que recebiam uma árvore pronta, foram removidos.
- `AST<string>` é o tipo da árvore de um template. Para um template ou uma URL, escreva `AST<string, ParseMode>`.
- `getBuffer()` de um template salva só o texto e o modo, então os bytes são diferentes. Os bytes salvos pela 5.0.0 ainda carregam, e um template carregado agora lista os seus erros em `errors`.

### Outras mudanças

- O pacote não traz mais os source maps, que eram um terço do tamanho.

### Novidades

- [`walk()`](/pt-BR/reference/api#ast-find) visita os nós de uma árvore, e `visitorKeys` lista os campos que contêm outros nós.
- [`Template`](/pt-BR/reference/api#template) é criado uma vez, e o `parse(url)` dele lê cada URL.
- [`parseUrl(url)`](/pt-BR/reference/api#parseurl) lê uma URL sem template.
- `Template.fromBuffer()` carrega um template salvo com `getBuffer()`.
- O `GUIDE.md`, no pacote, explica a biblioteca em uma página (em inglês), para pessoas e agentes de IA. O site também tem o [`llms.txt`](https://asterflow.github.io/url-ast/llms.txt).

### Obsoletos

- `Analyze` e `parseAndAnalyze()` ainda funcionam, e a versão 7 os remove. Veja [como trocá-los](/pt-BR/project/upgrade#template).

## 5.0.0 (2026-12-03)

Esta versão recusa templates que a versão 4 aceitava e muda a leitura das URLs.

### Segurança

- Um caminho seguido de cerca de 2.200 `?` parava o motor das versões 4.x, e todas as chamadas seguintes do processo falhavam. Agora uma URL assim é lida normalmente. Se o motor falhar com outra entrada, só aquela chamada falha.
- A mensagem de um valor recusado não contém mais a URL inteira nem cores de terminal.

### Mudanças incompatíveis

- Uma URL lida com um template é texto comum: `/u/~me` dá `~me`. A versão 4 lia o `~` como sintaxe de template e dava `me`.
- `getParams()` e `getSearchParams()` lançam `E_MISSING_PARAM` quando falta um parâmetro obrigatório. Marque-o com `~` ou dê a ele um valor padrão se ele puder faltar.
- `[id].number` é recusado. Escreva `[id.number]`.
- Tipos desconhecidos (`:id.foo`), padrões de texto (`:id(\d+)`), nomes repetidos e valores padrão que não cabem no tipo são registrados em `errors`.
- Uma `/` na query de um template, como em `?next=/home`, é um erro. Escreva `?next=%2Fhome`.
- Um `?` depois de um parâmetro, como em `/:id?`, é um erro. Escreva `/:~id`.
- `getPathname()` de uma URL lida com um template mantém as barras repetidas: `/a//b`, onde a versão 4 dava `/a/b`.
- Um segmento vazio (`/a//b`) mantém a sua posição. Antes ele era pulado, e o segmento seguinte ocupava o lugar dele.
- Um valor recusado lança um `ErrorLog` com `code`, `start`, `end` e `param`. `ErrorLog` agora é um `Error`.
- Uma chave repetida declarada como `.array` dá todos os valores. A versão 4 dava o último.
- Uma entrada que não é string lança um `TypeError`.
- `.number` recusa `inf`.
- `@asterflow/url-parser`, o segundo nome deste pacote, parou na 4.1.3. Instale `url-ast`.

### Novidades

- `{ mode: 'url' }` lê uma URL sem template.
- As URLs podem ter um host IPv6 e `user:password@`.
- Uma entrada com mais de 65.535 caracteres registra `E_INPUT_TOO_LONG`.

### Outras mudanças

- O bundle para Node contém o motor e não lê mais um arquivo separado.
- O TypeScript não é mais uma peer dependency.

## 4.1.3 (2026-11-04)

- `ast.isDynamic` diz se um template tem um parâmetro ou um curinga.
- Os valores padrão são usados quando o parâmetro está ausente. As versões anteriores deixavam a chave de fora.

## 4.1.1 (2026-07-06)

- Os bundlers conseguem encontrar o arquivo do motor da versão para navegador.

## 4.1.0 (2026-07-06)

- `url-ast/browser` e `initWasm()` rodam o pacote em navegadores.
- `getBuffer()` devolve um `Uint8Array`. Antes devolvia um `Buffer` do Node.

## 4.0.0 (2026-07-06)

- O parser foi reescrito em Rust e compilado para WebAssembly.

## 3.0.1 (2026-03-30)

- O pacote inclui um source map.

## 3.0.0 (2026-03-30)

- Os tipos são escritos depois de um ponto: `:id.number` substitui `:id=number`. O `=` passa a definir um valor padrão.
- `~` marca um parâmetro opcional, e `enum[...]` lista os valores aceitos.
- Os valores são decodificados: `ana%20b` dá `ana b`.
- `display()` agora é `toString()`, e `displayErrors()` agora é `formatErrors()`.

## 2.0.0 a 2.0.6 (2025-06-13 a 2026-03-17)

- A 2.0.0 permite importar a árvore sintática, a classe `AST`, sem `Analyze`. Dessa versão até a 4.1.3, o pacote também foi publicado como `@asterflow/url-parser`.
- A 2.0.2 e a 2.0.3 exportam mais tipos do TypeScript.
- A 2.0.4 lê valores com caracteres como `õ`, que antes faziam o parâmetro sumir, e registra uma `/` dentro de colchetes.
- A 2.0.5 adiciona `Analyze.fromBuffer()`, que restaura o que `getBuffer()` salvou.

## 1.0.0 a 1.0.3 (2025-06-10 a 2025-06-11)

- Primeiras versões: parâmetros tipados a partir de um template, com o tipo depois de `=`.
- A 1.0.2 exporta `ErrorLog`.
