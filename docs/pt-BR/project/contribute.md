---
outline: [2, 3]
---

# Como contribuir

Do clone do repositório até uma mudança testada. Com as ferramentas da próxima seção instaladas, os comandos são estes:

```sh
git clone https://github.com/AsterFlow/url-ast.git
cd url-ast
bun install
bun run build
bun run test
```

## Do que você precisa {#what-you-need}

| Ferramenta | Para que serve |
| --- | --- |
| [Bun](https://bun.sh) | instala as dependências e roda os scripts e os testes |
| Node 20 ou mais recente | alguns testes conferem o pacote no Node |
| [Blood 0.0.23](https://github.com/anomalyco/blood/releases/tag/v0.0.23) | a linguagem do motor, com o compilador dela |
| `clang` com o alvo `wasm32` | o Blood o chama para gerar o arquivo WebAssembly |
| `wasm-ld`, do projeto LLVM | faz a ligação do motor |

### Instale o Blood {#install-blood}

1. Baixe o arquivo para o seu sistema na página da versão.
2. Confira-o com o `SHA256SUMS.txt`, da mesma página.
3. Extraia e coloque essa pasta no seu `PATH`.

O Blood está em pré-alfa, e uma versão nova pode mudar a linguagem. Por isso, o build recusa qualquer versão diferente da 0.0.23.

### Instale o clang e o linker {#install-clang}

No Ubuntu, um comando instala os dois:

```sh
sudo apt install clang lld
```

### Ferramentas em outro lugar {#tool-paths}

Quando falta uma ferramenta, o build para com uma mensagem que diz como instalar. Se ela estiver fora do seu `PATH`, informe o caminho em uma variável de ambiente:

| Variável | Ferramenta |
| --- | --- |
| `BLOOD` | Blood |
| `BLOOD_CC` | clang |
| `BLOOD_WASM_LD` | wasm-ld |

## Onde fica cada coisa {#where-things-are}

| Pasta | Conteúdo |
| --- | --- |
| `engine/` | todas as regras de sintaxe, em Blood |
| `src/` | a API pública, em TypeScript |
| `src/types/` | os tipos inferidos |
| `test/` | testes da API pública |
| `bench/` | o [benchmark](/pt-BR/project/performance) |
| `docs/` | este site, em inglês e em português |

### Arquivos principais {#main-files}

| Arquivo | O que faz |
| --- | --- |
| `engine/template.blood` | lê templates |
| `engine/url.blood` | lê URLs |
| `engine/query.blood` | lê a query de uma URL |
| `engine/syntax.blood` | encontra os nós da árvore sintática |
| `engine/cast.blood` | converte valores para os tipos |
| `engine/errors.blood` | tem os textos dos erros |
| `src/api.ts` | tem as classes públicas |
| `src/tree.ts` | tem os tipos dos nós e monta a árvore sintática |
| `src/bridge.ts` | conversa com o motor |

### Mudar a sintaxe {#change-the-syntax}

Uma mudança na sintaxe dos templates pede ao menos duas edições: a regra no motor e o tipo inferido. Um tipo de valor novo pede mais, e o [AGENTS.md](https://github.com/AsterFlow/url-ast/blob/main/AGENTS.md) tem a lista. A página [Como funciona](/pt-BR/project/internals) explica como os dois lados se encontram.

## Build {#build}

| Comando | Resultado |
| --- | --- |
| `bun run build` | tudo em `dist/`: o motor, os bundles para Node e navegadores e as declarações de tipos |
| `bun run build:wasm` | só o motor |

Rode o segundo depois de cada mudança em `engine/`. Os testes leem o motor compilado, então sem essa etapa eles testam o antigo.

## Testes {#test}

| Comando | O que confere |
| --- | --- |
| `bun run test` | todos os testes |
| `bun run test:watch` | os mesmos testes de novo a cada mudança |
| `bun run test:coverage` | todos os testes, com um relatório de cobertura |
| `bun run test:fuzz` | 1.000.000 de entradas geradas, para achar uma que pare o motor |
| `bun run lint` | o estilo do código, e que nenhuma regra de sintaxe está em `src/`, fora os tipos inferidos |
| `bun run type-check` | os tipos |

Um pull request para a `main` roda todos eles, menos o `test:watch`, depois de um build.

### Resultados que mudaram {#parity}

Um dos testes, `test/parity.test.ts`, compara os valores e os erros com os da 5.0.0 publicada. Só as [nove mudanças da versão 6](/pt-BR/project/upgrade) podem ser diferentes, então ele falha quando a sua mudança altera outro resultado que ele cobre. Ele não cobre todas as entradas: crie um teste para a que você mudou.

## Este site {#this-site}

O site é feito com VitePress e tem as próprias dependências. O playground usa o motor compilado, então rode `bun run build` na raiz antes.

```sh
cd docs
bun install
bun run dev
```

Para conferir os links, rode `bun run build` na mesma pasta. Ele para em um link quebrado.

### Dois idiomas {#two-languages}

Cada página em inglês tem uma página em português com o mesmo caminho dentro de `docs/pt-BR/`. Mude as duas.

O histórico de versões é diferente: a página em inglês mostra o `CHANGELOG.md` da raiz, e a em português é `docs/pt-BR/project/changelog.md`.

### Exemplos {#examples}

Um bloco de código marcado com `ts` precisa rodar como está e informar a saída em comentários; os testes o executam. Um trecho que não roda sozinho usa outra marca, como `js`.

## Medições {#measurements}

Se a sua mudança pode afetar a velocidade, rode um destes comandos. Antes, instale as outras bibliotecas com `bun install` em `bench/`.

| Comando | O que mede |
| --- | --- |
| `bun run benchmark` | o url-ast e as outras bibliotecas |
| `bun run benchmark:adversarial` | URLs e templates de 16 KB feitos para serem lentos; nenhuma linha da saída deve se destacar |
| `bun run benchmark:site` | os números da página [Desempenho](/pt-BR/project/performance), que ele atualiza |
