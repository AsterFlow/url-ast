/** What the layers of the home page say, by language. */
export const english = {
	steps: [
		['Arrive', 'Above, the template you wrote. Below, the URL that came in.'],
		['Split', 'Both texts are cut into the parts that can change.'],
		['Apply', 'The template comes down on the URL, and each part finds its pair.'],
		['Name', 'Each part takes the name written in the template.'],
		['Type', 'With the name comes the type you asked for.'],
		['Convert', 'Text becomes a value. What the URL left out comes from the default.'],
		['Deliver', 'Your code gets the finished result.'],
	],
	sheets: ['Incoming URL', 'Template (parser)', 'Names', 'Types', 'Values'],
	cases: ['All good', 'With a default', 'With an error'],
	examples: 'Examples',
	missing: 'missing',
	empty: 'This template has no parameters. Write one, such as /users/:id.',
	absent: 'The URL lacks a required value, so its column stops here.',
	refused: 'One value does not fit its type, so its column stops here.',
	failed: 'Instead of the value, your code gets a clear error.',
}

export const portuguese: typeof english = {
	steps: [
		['Chegam', 'Em cima, o template que você escreveu. Embaixo, a URL que chegou.'],
		['Separa', 'Os dois textos são cortados nas partes que podem mudar.'],
		['Aplica', 'O template desce sobre a URL, e cada parte encontra o seu par.'],
		['Nomeia', 'Cada parte recebe o nome que está no template.'],
		['Tipa', 'Junto com o nome vem o tipo pedido.'],
		['Converte', 'O texto vira valor. O que faltou na URL vem do padrão.'],
		['Entrega', 'O seu código recebe o resultado pronto.'],
	],
	sheets: ['URL recebida', 'Template (parser)', 'Nomes', 'Tipos', 'Valores'],
	cases: ['Tudo certo', 'Com padrão', 'Com erro'],
	examples: 'Exemplos',
	missing: 'falta',
	empty: 'Este template não tem parâmetros. Escreva um, como /users/:id.',
	absent: 'Falta um valor obrigatório na URL, e a coluna dele para aqui.',
	refused: 'Um valor não serve para o tipo, e a coluna dele para aqui.',
	failed: 'No lugar do valor, o seu código recebe um erro claro.',
}
