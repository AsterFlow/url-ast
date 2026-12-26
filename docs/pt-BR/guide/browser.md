---
description: "Como iniciar o motor em um navegador, um bundler ou um runtime de edge?"
---

# Navegador e edge

As regras do url-ast ficam em um motor, um arquivo WebAssembly (WASM) que navegadores e servidores conseguem executar. No Node, no Bun e no Deno, o motor inicia no import. No navegador, o seu código precisa carregá-lo antes. O mesmo vale para alguns ambientes edge, servidores que rodam perto do usuário, como o Cloudflare Workers.

Com o Vite:

```js
import { Template, initWasm } from 'url-ast'
import engine from 'url-ast/wasm/wasm_bg.wasm?url'

initWasm(engine).then(() => {
	const template = new Template('/users/:id.number')
	console.log(template.parse('/users/42').getParams()) // { id: 42 }
})
```

O `?url` no fim do import é um recurso do Vite. Ele copia o arquivo para o site compilado e devolve o endereço. Passe-o sempre: sem o endereço, o servidor de desenvolvimento do Vite não encontra o motor. Isso foi testado com o Vite 5.

O build do Vite 5 recusa `await` fora de uma função, por isso o exemplo usa `.then()`. Para escrever `await initWasm(engine)` no topo de um módulo, defina `build.target` como `'esnext'`.

## Inicie o motor uma vez {#start-the-engine-once}

Chame `initWasm()` quando a página iniciar e espere por ele antes de ler um valor ou `errors`. Você pode criar os templates antes disso, no topo de um módulo. As chamadas seguintes retornam na hora.

### Saiba se ele está pronto {#know-if-it-is-ready}

`isWasmAvailable` é `true` depois que o motor inicia.

### Código que também roda no servidor {#code-that-also-runs-on-a-server}

O mesmo código funciona quando um servidor renderiza a página. No Node, o motor já está rodando, então `initWasm()` não tem nada a fazer.

### Escolha a versão para navegador {#choose-the-browser-version}

Um bundler (empacotador) é a ferramenta que junta os seus arquivos para o navegador. Ele escolhe sozinho a versão do pacote para navegador. Para fazer essa escolha você mesmo, mude o caminho do import; os nomes são os mesmos.

| Importe de | Você recebe |
| --- | --- |
| `url-ast` | a versão para o lugar em que o código roda |
| `url-ast/browser` | sempre a versão para navegador |

## Outros bundlers e arquivos soltos {#other-bundlers-and-plain-files}

Copie o motor para uma pasta que o seu site serve:

```sh
cp node_modules/url-ast/dist/wasm/wasm_bg.wasm public/
```

Depois, passe o endereço:

```js
import { initWasm } from 'url-ast'

await initWasm('/wasm_bg.wasm')
```

Copie de novo quando atualizar o url-ast. O código e o motor precisam ser da mesma versão.

### Uma página sem bundler {#a-page-without-a-bundler}

Essa página também precisa do código, então copie-o para a mesma pasta:

```sh
cp node_modules/url-ast/dist/browser/browser.js public/url-ast.js
```

Importe-o em um script do tipo módulo:

```html
<script type="module">
	import { Template, initWasm } from '/url-ast.js'

	await initWasm('/wasm_bg.wasm')
	const template = new Template('/users/:id.number')
	console.log(template.parse('/users/42').getParams()) // { id: 42 }
</script>
```

### O tipo do arquivo {#the-type-of-the-file}

O servidor deve enviar o motor com o tipo `application/wasm`, para que ele inicie mais cedo. Com outro tipo ele também funciona.

## Ambientes edge {#edge-runtimes}

O Cloudflare Workers e o Vercel Edge ainda não foram testados. Se o seu ambiente entrega um arquivo `.wasm` importado como `WebAssembly.Module`, o motor já compilado, este código deve funcionar:

```js
import { Template, initWasm } from 'url-ast/browser'
import engine from 'url-ast/wasm/wasm_bg.wasm'

await initWasm(engine)
```

## Quando o início falha {#when-the-start-fails}

A promise de `initWasm()` é rejeitada quando o motor não consegue iniciar. Você pode chamar de novo, por exemplo com outro endereço.

| Mensagem | Causa | Correção |
| --- | --- | --- |
| `The url-ast engine is not ready` | um valor foi lido antes de o motor iniciar | espere o `initWasm()` primeiro |
| `the engine could not be fetched (HTTP 404)` | o endereço está errado | abra o endereço no navegador e corrija |
| `expected magic word 00 61 73 6d` | o servidor respondeu com uma página HTML em vez do motor | corrija o endereço; no Vite, passe o import com `?url` |
| `violates the following Content Security policy directive` | a política de segurança da página bloqueia o WebAssembly | adicione `'wasm-unsafe-eval'` a `script-src` |

Os dois últimos textos são do Chrome. Outros navegadores usam outras palavras.
