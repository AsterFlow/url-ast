---
aside: false
---

# Playground

Teste um template em uma URL e veja o que o seu código receberia. A página executa a versão do url-ast para navegadores, e o que você digita não sai do seu navegador.

<Playground />

## Como ler o quadro {#what-the-results-show}

Cada parâmetro tem uma cor. As linhas vão do lugar dele no template até o texto na URL, e dali até o valor que o seu código recebe.

- **Aponte para um pedaço** para destacar o caminho dele.
- **Troque o tipo** em um cartão para reescrever o template.
- **Borda tracejada** indica que a URL não trouxe o valor: é um valor padrão ou está ausente.
- **Vermelho** marca um valor ou um pedaço do template que foi recusado.

O texto fixo do caminho não é comparado, então qualquer URL com o mesmo formato dá valores. A página [Uso com roteador ou servidor](/pt-BR/guide/server) explica o motivo.
