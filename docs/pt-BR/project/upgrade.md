---
description: "Como passar da versão 5 (Analyze) para a versão 6 (Template)?"
outline: [2, 3]
---

# Da versão 5 para a 6

A versão 6 corrige nove defeitos da 5.0.0, e cada correção pode mudar um resultado. Ela também tem uma árvore sintática nova. Esta página ajuda você a encontrar as mudanças que afetam o seu código.

## Confira os seus templates {#check-your-templates}

Comece pelos erros que a versão 6 encontra. Coloque os seus templates nesta lista:

```ts
import { Template } from 'url-ast'

for (const text of ['/users/:id.number', '/[id]post', '/users?role.enum[admin,user']) {
	for (const error of new Template(text).errors) console.log(text, error.message)
}
// /[id]post Unexpected 'post' inside a segment. A segment is static text or one declaration.
// /users?role.enum[admin,user Unclosed '[' in enum type annotation.
```

Isso encontra as mudanças 1, 8 e 9. Para as outras, procure no seu código o que cada seção indica.

## Troque `Analyze` por `Template` {#template}

A classe `Analyze` fazia dois trabalhos, e cada um agora tem o próprio nome:

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number')
const url = template.parse('/users/42')

console.log(url.getParams()) // { id: 42 }
```

| Antes | Agora |
| --- | --- |
| `new Analyze(template)` | `new Template(template)` |
| `new Analyze(url, template)` | `template.parse(url)` |
| `new Analyze(url, { mode: 'url' })` | `parseUrl(url)` |
| `analyze.setParser(template)` | `template.parse(url)` |
| `Analyze.create()`, `parseAndAnalyze()` | `new Template(template)`, `template.parse(url)` |
| `Analyze.fromBuffer(bytes)` | `Template.fromBuffer(bytes)` |

Você pode fazer isso depois: os nomes antigos ainda funcionam na versão 6, e o editor os marca como obsoletos. A versão 7 os remove.

`Template.fromBuffer()` só carrega templates. Se você salvava URLs com `getBuffer()`, salve o texto delas.

## Troque a árvore sintática {#syntax-tree}

Pule esta seção se o seu código não lê `ast`, não chama `parse()` e não importa nomes de nós. [A árvore sintática](/pt-BR/reference/api#ast), o template ou a URL dividida em partes, é nova na versão 6, e a antiga não existe mais.

Os nós são objetos simples com um `type` em texto. Comece por `ast.root` e use `walk()` para visitar todos os nós:

```ts
import { Template, walk } from 'url-ast'

const { root } = new Template('/users/:id.number?~tab').ast

console.log(root.path.segments.length) // 2
walk(root, (node) => {
	if (node.type === 'Parameter') console.log(node.name, node.optional)
})
// id false
// tab true
```

### Ler a árvore {#tree-members}

| Antes | Agora |
| --- | --- |
| `ast.nodes`, `ast.flatNodes`, `ast.expressions` | `ast.root`, `walk(ast.root, enter)` |
| `ast.getPathNodes()` | `ast.root.path.segments` |
| `ast.getQueryNode()?.body` | `ast.root.query?.parameters` |
| `ast.getFragmentNode()` | `ast.root.fragment` |
| `ast.getOriginNodes()` | `ast.root.scheme`, `ast.root.authority` |
| `ast.getNode(text)`, `ast.getNodeByType(kind)` | `walk()`, conferindo `node.type` |
| `ast.getContent(node)` | `ast.input.slice(node.start, node.end)` |
| `ast.getType(name)`, `ast.getValue(name)` | `typeAnnotation` e `default` do nó `Parameter` |
| `ast.toJSON(true)` | `ast.toJSON()`, que retorna `ast.root` |
| `ast.toString(nodes, input)` | `ast.toString()`, com os nomes novos |
| `ast.getBuffer()`, `AST.fromBuffer(bytes)` | salve o texto e chame `parse()` |
| `new AST(input, { nodes, isDynamic })`, `new Analyze(input, { ast })` | removido |

`ast.input`, `ast.errors` e `ast.isDynamic` continuam iguais.

### Campos de um nó {#tree-nodes}

| Antes | Agora |
| --- | --- |
| `node.expression` | `node.type`, um texto como `"Parameter"` |
| `node.type`, um número | `typeAnnotation.name` |
| `node.body` | `segments`, `parts`, `parameters`, `members` |
| `loc.start.column`, `loc.end.column` no JSON | `start`, `end` |
| `node.id` | removido |
| a classe `Node`, com os métodos `set`, `writeToBuffer()` e `Node.SIZE` | objetos simples, do tipo `ASTNode` |

As posições da query e do fragmento não incluem mais o `?` e o `#`.

### Nomes exportados {#tree-names}

| Antes | Agora |
| --- | --- |
| `InternalExpression`, `ContentTypes`, `OriginExpression`, `ParameterDelimiters`, `GeneralDelimiters`, `DynamicVariableDelimiters`, `Operators`, `CatchAllExpression` | os textos de [`node.type`](/pt-BR/reference/api#node-kinds) |
| `contentTypeFromAnnotation()`, `typeAnnotationAfterDot()`, `baseTypeKeyFromAnnotation()`, `parseEnumVariantsFromAnnotation()` | `typeAnnotation.name`, `typeAnnotation.members` |
| `SemanticTokens`, `RawTokens`, `grammarTokens`, `DYNAMIC_EXPRESSIONS`, `CONTENT_TYPE_MAP` | removido |
| `ASTJSON`, `NodeJSON`, `ASTOriginJSON`, `ASTPathJSON`, `ASTQueryJSON`, `ASTFragmentJSON`, `NodeLocation`, `SourceLocation` | `UrlTemplateNode`, `UrlNode`, `ASTNode` |
| `ProtocolNode`, `HostNode`, `PortNode`, `SeparatorNode`, `PathExpressionNode`, `QueryExpressionNode`, `QueryParameterNode`, `CatchAllSegmentNode`, `PathSegment` | os [novos tipos de nó](/pt-BR/reference/api#node-kinds), como `AuthorityNode` |
| `DisplayRow`, `AllValues`, `AllDelimiters` | removido |
| `ASTOptionalOptions` | `{ mode?: ParseMode }` |
| `AST<string>`, para um template ou uma URL | `AST<string, ParseMode>` |

`ASTNode`, `BaseNode` e `PathSegmentNode` mantêm o nome e descrevem os nós novos. `AST<string>` agora é só a árvore de um template.

## O que continua igual {#what-stays-the-same}

Estas partes são iguais às da 5.0.0:

- os caminhos de importação
- os nomes e as assinaturas dos métodos que leem valores, como `getParams()` e `getPathname()`
- `ErrorLog` e `formatErrors()`
- os tipos inferidos

Os templates que a 5.0.0 salvou com `getBuffer()` ainda carregam. Na versão 6, um template carregado também lista os seus erros em `errors`, que antes ficava vazio.

Os tipos inferidos agora também funcionam com a opção `exactOptionalPropertyTypes` do TypeScript, em que a 5.0.0 os perdia. O [histórico de versões](/pt-BR/project/changelog) diz se a versão 6 já está no npm.

## 1. Item da query sem nome {#_1-a-query-item-without-a-name}

Na query de template `?q&=1`, o último valor não tem nome. A versão 5 dava esse valor ao item anterior, `q`.

| Template | URL | 5.0.0 | 6 |
| --- | --- | --- | --- |
| `/search?q&=1` | `/search` | `{ q: "1" }` | lança `E_MISSING_PARAM` |

**O que fazer:** o template agora tem um erro em `errors`. Se a ideia era ter um valor padrão, escreva `?q=1`.

## 2. Caractere invisível no começo de um valor {#_2-an-invisible-character-at-the-start-of-a-value}

U+FEFF é um caractere invisível que alguns editores colocam no começo de um texto. A versão 5 o removia do começo de um valor codificado com porcentagem, ou seja, escrito com códigos como `%20`. A versão 6 mantém todos os caracteres que vieram na URL.

| Template | URL | 5.0.0 | 6 |
| --- | --- | --- | --- |
| `/users/:id` | `/users/%EF%BB%BFana` | `{ id: "ana" }` | `{ id: "\uFEFFana" }` |

**O que fazer:** se os seus clientes enviam esse caractere, remova-o com `trim()`, que trata U+FEFF como espaço em branco.

## 3. Valores padrão com `%` {#_3-default-values-with}

Os valores padrão agora são decodificados, como já acontecia com os valores da URL.

| Template | URL | 5.0.0 | 6 |
| --- | --- | --- | --- |
| `/login?next=%2Fhome` | `/login` | `{ next: "%2Fhome" }` | `{ next: "/home" }` |

**O que fazer:** procure um sinal de porcentagem nos seus templates. Se o seu código decodifica o valor padrão depois de ler, remova essa etapa. Para ter um `%2F` literal no valor padrão, escreva `%252F`.

## 4. `?` ou `#` na lista de um parâmetro do caminho {#_4-or-in-the-list-of-a-path-parameter}

Um `enum` no caminho pode listar valores que contêm esses caracteres. A versão 5 conferia os valores corretamente, mas também lia o texto depois do caractere como a query ou o fragmento do template.

| Template | Leitura | 5.0.0 | 6 |
| --- | --- | --- | --- |
| `/:kind.enum[c#,f#]` | `getFragment()` | `",f#]"` | `undefined` |
| `/:kind.enum[why?,how]` | `getSearchParams()` | um `Map` com a chave `",how]"` | um `Map` vazio |

**O que fazer:** nada, a menos que o seu código contornasse a chave errada.

## 5. Nomes com `%` {#_5-names-with}

Um nome codificado com porcentagem agora é decodificado. Na 5.0.0, o caminho devolvia o nome ainda codificado e a query nunca encontrava o parâmetro.

| Template | URL | 5.0.0 | 6 |
| --- | --- | --- | --- |
| `/:caf%C3%A9` | `/1` | `{ "caf%C3%A9": "1" }` | `{ "café": "1" }` |
| `/menu?caf%C3%A9` | `/menu?caf%C3%A9=1` | lança `E_MISSING_PARAM` | `{ "café": "1" }` |

**O que fazer:** escreva o nome sem codificação, como em `/:café`. O TypeScript não decodifica nomes, então o tipo inferido de um nome codificado continua com a chave codificada.

## 6. Nomes na query de um template {#_6-names-in-the-query-of-a-template}

Em um template, `getSearchParams()` devolve um `Map` com o que foi declarado. As chaves agora são só os nomes, sem o tipo e sem a marca de opcional.

| Template | Chaves na 5.0.0 | Chaves na 6 |
| --- | --- | --- |
| `/search?page.number=1&~q` | `page.number`, `~q` | `page`, `q` |

**O que fazer:** se você cortava a chave no ponto ou tirava o `~`, apague esse código. A leitura de uma URL não muda.

## 7. Fragmento que não pode ser decodificado {#_7-a-fragment-that-cannot-be-decoded}

O fragmento é o texto depois de `#`. Quando ele tem um sinal de porcentagem que não inicia um caractere codificado válido, a versão 6 devolve o texto como foi escrito.

| Template | URL | 5.0.0 | 6 |
| --- | --- | --- | --- |
| nenhum, `{ mode: 'url' }` | `/guide#100%` | `undefined` | `"100%"` |
| `/guide#section` | `/guide#100%` | `{}` | `{ section: "100%" }` |

**O que fazer:** revise o código que usa a ausência do fragmento como sinal de que ele estava malformado.

## 8. Lista sem o colchete final {#_8-a-list-without-its-closing-bracket}

As duas versões registram `E_INVALID_SYNTAX` para este template. A versão 5 aceitava qualquer valor depois disso, e a versão 6 aceita só os valores que conseguiu ler.

| Template | URL | 5.0.0 | 6 |
| --- | --- | --- | --- |
| `/users?role.enum[admin,user` | `/users?role=guest` | `{ role: ["guest"] }` | lança `E_CAST_ENUM` |

**O que fazer:** feche o colchete: `role.enum[admin,user]`.

## 9. Erros que não apareciam {#_9-mistakes-that-were-not-reported}

Estes templates não tinham erro na 5.0.0. Na versão 6, cada um registra `E_INVALID_SYNTAX`.

| Template | Erro | Escreva |
| --- | --- | --- |
| `/:a.` | falta o tipo depois do ponto | `/:a` ou `/:a.number` |
| `/?a.` | falta o tipo depois do ponto | `/?a` ou `/?a.number` |
| `/pre[id]` | texto e parâmetro no mesmo segmento | `/pre/:id` |
| `/[id]post` | texto e parâmetro no mesmo segmento | `/:id/post` |
| `/~x` | um `~` antes de texto, que a 5.0.0 removia do caminho | `/:~x`, ou `/%7Ex` para o texto `~x` |
| `/[id(x)]` | um padrão de texto, que os templates não têm | `/:id.enum[a,b]` |
| `/:a b` | espaço no nome | `/:ab` |
| `/:a,b` | vírgula no nome | `/:ab` |
| `/?=1` | falta o nome na query | `/?a=1` |
| `/?a b` | espaço no nome | `/?ab` |

**O que fazer:** corrija cada template. Criar um template com erro não lança nada, por isso [Erros](/pt-BR/guide/errors) mostra como conferi-los em um teste, e [Códigos de erro](/pt-BR/reference/codes) explica cada mensagem.

## No navegador, antes de o motor iniciar {#in-the-browser-before-the-engine-starts}

No navegador, espere `initWasm()` antes de qualquer outra chamada, como mostra a página [Navegador e edge](/pt-BR/guide/browser). Ela inicia o motor, o programa em WebAssembly que lê o texto.

Na 5.0.0, algumas chamadas funcionavam antes disso. Agora elas lançam `The url-ast engine is not ready`. O Node, o Bun e o Deno iniciam o motor com o import, então nada muda neles.

## Da versão 4 ou anterior {#from-4-or-earlier}

A versão 5 mudou mais coisas do que a 6. Ela recusa templates que a versão 4 aceitava e lança um erro quando falta um parâmetro obrigatório.

Leia primeiro [o item da 5.0.0](/pt-BR/project/changelog) no histórico de versões e depois esta página.
