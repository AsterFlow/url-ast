<script setup lang="ts">
import { useData } from 'vitepress'
import { computed } from 'vue'
import data from './numbers.json'

interface Case { method: string, input: string, runtime: string, times: Record<string, number> }
interface Numbers { status: string, date?: string, machine?: string, cases?: Case[] }

const { losses } = defineProps<{ losses?: boolean }>()
const { lang } = useData()
const { status, date, machine, cases = [] } = data as Numbers
const texts = {
	'en-US': {
		pending: 'The final measurements of version 6 are not ready, so this section has no numbers yet.',
		none: 'No case was slower than another library in this measurement.',
		source: 'Measured on', headers: ['Library', 'ns per read'],
	},
	'pt-BR': {
		pending: 'As medições finais da versão 6 não estão prontas, por isso esta seção ainda não tem números.',
		none: 'Nenhum caso foi mais lento que outra biblioteca nesta medição.',
		source: 'Medido em', headers: ['Biblioteca', 'ns por leitura'],
	},
}
const text = computed(() => texts[lang.value as keyof typeof texts])
const rows = cases.map(({ times, ...rest }) => {
	const own = times['url-ast']!
	const results = Object.entries(times).sort(([, a], [, b]) => a - b)
	return { ...rest, results: losses ? results.filter(([, time]) => time <= own) : results }
}).filter(({ results }) => results.length > (losses ? 1 : 0))
const format = (time: number) => new Intl.NumberFormat(lang.value).format(Math.round(time))
</script>

<template>
	<div v-if="status === 'pending'" class="custom-block info"><p>{{ text.pending }}</p></div>
	<p v-else-if="rows.length === 0">{{ text.none }}</p>
	<template v-else>
		<p>{{ text.source }} {{ date }}, {{ machine }}.</p>
		<table tabindex="0">
			<thead><tr><th v-for="header in text.headers" :key="header" scope="col">{{ header }}</th></tr></thead>
			<tbody v-for="{ method, input, runtime, results } in rows" :key="method + input + runtime">
				<tr><th colspan="2" scope="rowgroup">{{ method }}, {{ runtime }}<br><code>{{ input }}</code></th></tr>
				<tr v-for="[library, time] in results" :key="library">
					<td>{{ library }}</td>
					<td>{{ format(time) }}</td>
				</tr>
			</tbody>
		</table>
	</template>
</template>

<style scoped>
code { overflow-wrap: anywhere; }
</style>
