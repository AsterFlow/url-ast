---
layout: home
home:
  title:
    - "Toda URL,"
    - "já com tipos."
  drop:
    "on": "Escrito em Blood. Aperte a gota."
    "off": "Estancar o sangue"
  lead: "Escreva o formato da URL uma vez. O url-ast entrega cada valor pelo nome: convertido, conferido e com o tipo certo no TypeScript."
  actions:
    - { text: "Primeiros passos", link: /pt-BR/guide/start }
    - { text: "Playground", link: /pt-BR/playground }
  install:
    label: "Copiar o comando de instalação"
    done: "Copiado"
  ranking:
    faster: "mais rápido que o segundo colocado"
    title: "Leitura do caminho e da query de uma requisição. Menor é melhor."
    native: "URL nativa"
    note: "Todas devolvem os mesmos valores."
    more: "Como foi medido"
    runtime: "Ambiente"
    link: /pt-BR/project/performance
---

<div class="bleed">

## O template pousa na URL. Os valores sobem. {#layers}

Role a página para acompanhar a leitura, camada por camada.

<Layers />

</div>

## No seu código {#in-your-code}

```ts
import { Template } from 'url-ast'

const template = new Template('/users/:id.number?tab&page.number')
const request = template.parse('/users/42?tab=posts&page=2')

const { id } = request.getParams()
const { tab, page } = request.getSearchParams()

console.log(id, tab, page) // 42 posts 2
```

Aponte para um nome e veja o tipo dele.

## O que continua com você {#what-it-does-not-do}

- **Escolher a rota.** Mantenha o seu roteador e [use o url-ast junto com ele](/pt-BR/guide/server).
- **Montar URLs.** O url-ast só lê.
- **As suas regras.** Ele confere tipos; "maior que zero" continua no seu código.
