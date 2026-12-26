import type { Source } from './evaluate'
import type { State } from './links'

/** Texts of a board, in one language. */
export interface BoardTexts {
	fields: Record<Source, string>
	states: Record<State, string>
	typeOf: (name: string) => string
}

/** Texts of the playground, in one language. */
export interface Texts {
	board: BoardTexts
	code: string
	examples: string
	pairs: { name: string, template: string, url: string }[]
	loading: string
	ready: string
	found: (count: number) => string
	failed: string
	failedHelp: string
	retry: string
	empty: Record<'both' | Source, string>
	errorIn: Record<Source, string>
	help: string
	tree: string
	trees: Record<Source, string>
	optional: string
	catchAll: string
	codes: string
}

const pairs = {
	user: { template: '/users/:id.number?~tab', url: '/users/42?tab=orders' },
	search: { template: '/search?q&page.number=1&sort.enum[price,name]=price&~tags.array', url: '/search?q=shoes&page=2&tags=red,sale' },
	files: { template: '/files/[...path]', url: '/files/reports/2026/january.pdf' },
	refused: { template: '/orders/:id.number', url: '/orders/seven' },
	mistake: { template: '/users/:id?', url: '/users/42' },
}

export const english: Texts = {
	board: {
		fields: { template: 'Template', url: 'URL' },
		states: { read: 'read', default: 'default value', absent: 'Not in the URL', refused: 'Refused', blocked: 'Waiting for the error to be fixed' },
		typeOf: (name) => `Type of ${name}`,
	},
	code: 'See the code',
	examples: 'Examples',
	pairs: [
		{ name: 'User page', ...pairs.user },
		{ name: 'Search with defaults', ...pairs.search },
		{ name: 'File path', ...pairs.files },
		{ name: 'Refused value', ...pairs.refused },
		{ name: 'Template mistake', ...pairs.mistake },
	],
	loading: 'Loading the engine…',
	ready: 'Read without errors.',
	found: (count) => count === 1 ? '1 error found.' : `${count} errors found.`,
	failed: 'The engine did not start.',
	failedHelp: 'Check your connection and try again. The browser reported:',
	retry: 'Try again',
	empty: {
		both: 'Write a template and a URL, or fill in an example.',
		template: 'Write a template to give the parts of this URL names and types.',
		url: 'Write a URL to read with this template.',
	},
	errorIn: { template: 'in the template', url: 'in the URL' },
	help: 'How to fix it',
	tree: 'See the tree',
	trees: { template: 'Tree of the template', url: 'Tree of the URL' },
	optional: 'optional',
	catchAll: 'catch-all',
	codes: '/reference/codes',
}

export const portuguese: Texts = {
	board: {
		fields: { template: 'Template', url: 'URL' },
		states: { read: 'lido', default: 'valor padrão', absent: 'Não está na URL', refused: 'Recusado', blocked: 'À espera da correção do erro' },
		typeOf: (name) => `Tipo de ${name}`,
	},
	code: 'Ver o código',
	examples: 'Exemplos',
	pairs: [
		{ name: 'Página de usuário', ...pairs.user },
		{ name: 'Busca com valores padrão', ...pairs.search },
		{ name: 'Caminho de arquivo', ...pairs.files },
		{ name: 'Valor recusado', ...pairs.refused },
		{ name: 'Erro no template', ...pairs.mistake },
	],
	loading: 'Carregando o motor…',
	ready: 'Leitura sem erros.',
	found: (count) => count === 1 ? '1 erro encontrado.' : `${count} erros encontrados.`,
	failed: 'O motor não iniciou.',
	failedHelp: 'Verifique sua conexão e tente de novo. O navegador informou:',
	retry: 'Tentar de novo',
	empty: {
		both: 'Escreva um template e uma URL, ou preencha com um exemplo.',
		template: 'Escreva um template para dar nomes e tipos às partes desta URL.',
		url: 'Escreva uma URL para ler com este template.',
	},
	errorIn: { template: 'no template', url: 'na URL' },
	help: 'Como corrigir',
	tree: 'Ver a árvore',
	trees: { template: 'Árvore do template', url: 'Árvore da URL' },
	optional: 'opcional',
	catchAll: 'catch-all',
	codes: '/pt-BR/reference/codes',
}
