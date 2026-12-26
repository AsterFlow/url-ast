import type { DefaultTheme } from 'vitepress'

type Page = [text: string, link: string]

/** Texts of the site around the pages, in one language. */
export interface Labels {
	description: string
	nav: Page[]
	groups: { text: string, pages: Page[] }[]
	edit: string
	theme?: DefaultTheme.Config
}

export const english: Labels = {
	description: 'Read typed parameters from a URL with a route template.',
	nav: [['Guide', 'guide/start'], ['Reference', 'reference/api'], ['Playground', 'playground']],
	groups: [
		{
			text: 'Guide',
			pages: [
				['Get started', 'guide/start'],
				['Templates', 'guide/templates'],
				['Types and defaults', 'guide/types'],
				['Errors', 'guide/errors'],
				['Use with a router or server', 'guide/server'],
				['Browser and edge', 'guide/browser'],
				['Playground', 'playground'],
			],
		},
		{
			text: 'Reference',
			pages: [
				['API', 'reference/api'],
				['Template syntax', 'reference/syntax'],
				['Error codes', 'reference/codes'],
			],
		},
		{
			text: 'Project',
			pages: [
				['Performance', 'project/performance'],
				['Move from 5 to 6', 'project/upgrade'],
				['How it works', 'project/internals'],
				['Contribute', 'project/contribute'],
				['Changelog', 'project/changelog'],
			],
		},
	],
	edit: 'Edit this page on GitHub',
}

export const portuguese: Labels = {
	description: 'Leia parâmetros tipados de uma URL com um template de rota.',
	nav: [['Guia', 'guide/start'], ['Referência', 'reference/api'], ['Playground', 'playground']],
	groups: [
		{
			text: 'Guia',
			pages: [
				['Primeiros passos', 'guide/start'],
				['Templates', 'guide/templates'],
				['Tipos e valores padrão', 'guide/types'],
				['Erros', 'guide/errors'],
				['Uso com roteador ou servidor', 'guide/server'],
				['Navegador e edge', 'guide/browser'],
				['Playground', 'playground'],
			],
		},
		{
			text: 'Referência',
			pages: [
				['API', 'reference/api'],
				['Sintaxe dos templates', 'reference/syntax'],
				['Códigos de erro', 'reference/codes'],
			],
		},
		{
			text: 'Projeto',
			pages: [
				['Desempenho', 'project/performance'],
				['Da versão 5 para a 6', 'project/upgrade'],
				['Como funciona', 'project/internals'],
				['Como contribuir', 'project/contribute'],
				['Histórico de versões', 'project/changelog'],
			],
		},
	],
	edit: 'Editar esta página no GitHub',
	theme: {
		outline: { label: 'Nesta página' },
		docFooter: { prev: 'Página anterior', next: 'Próxima página' },
		darkModeSwitchLabel: 'Aparência',
		lightModeSwitchTitle: 'Mudar para o tema claro',
		darkModeSwitchTitle: 'Mudar para o tema escuro',
		sidebarMenuLabel: 'Menu',
		returnToTopLabel: 'Voltar ao topo',
		langMenuLabel: 'Mudar idioma',
		skipToContentLabel: 'Pular para o conteúdo',
		notFound: {
			title: 'PÁGINA NÃO ENCONTRADA',
			quote: 'O endereço pode ter mudado. Volte ao início ou use a busca.',
			linkLabel: 'Ir para o início',
			linkText: 'Voltar ao início',
		},
	},
}

export const searchPortuguese: Partial<Omit<DefaultTheme.LocalSearchOptions, 'locales'>> = {
	translations: {
		button: { buttonText: 'Buscar', buttonAriaLabel: 'Buscar' },
		modal: {
			displayDetails: 'Mostrar detalhes',
			resetButtonTitle: 'Limpar a busca',
			backButtonTitle: 'Fechar a busca',
			noResultsText: 'Nenhum resultado para',
			footer: {
				selectText: 'para abrir',
				selectKeyAriaLabel: 'enter',
				navigateText: 'para navegar',
				navigateUpKeyAriaLabel: 'seta para cima',
				navigateDownKeyAriaLabel: 'seta para baixo',
				closeText: 'para fechar',
				closeKeyAriaLabel: 'esc',
			},
		},
	},
}
