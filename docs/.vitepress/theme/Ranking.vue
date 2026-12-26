<script setup lang="ts">
import { withBase } from 'vitepress'
import { computed, ref } from 'vue'
import Drop from './Drop.vue'
import numbers from '../../data/numbers.json'

export interface RankingTexts {
	title: string
	faster: string
	native: string
	note: string
	more: string
	link: string
	runtime: string
}

const { locale } = defineProps<{ texts: RankingTexts, locale: string }>()

/** Each engine url-ast has had, by its name in the benchmark. */
const VERSIONS: Record<string, string> = {
	'url-ast': 'url-ast v6 · Blood',
	'url-ast@5.0.0': 'url-ast v5 · Rust',
	'url-ast@4.1.3': 'url-ast v4 · Rust',
	'url-ast@3.0.1 (ts)': 'url-ast v3 · TS',
}

/** Bun comes first and is the one shown: the lead is larger there. */
const cases = numbers.cases.filter(({ method, input }) => method === 'request' && !input.includes('%'))
	.sort((a, b) => a.runtime.localeCompare(b.runtime))
const picked = ref(0)

const rows = computed(() => Object.entries(cases[picked.value]!.times as Record<string, number>)
	.sort(([, a], [, b]) => a - b))
const slowest = computed(() => rows.value.at(-1)![1])
const lead = computed(() => {
	const own = rows.value.find(([name]) => name === 'url-ast')![1]
	const rival = Math.min(...rows.value.filter(([name]) => !VERSIONS[name]).map(([, time]) => time))
	return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(Math.floor(rival / own * 10) / 10)
})
const format = (time: number) => `${new Intl.NumberFormat(locale).format(time)} ns`
</script>

<template>
	<section class="ranking" aria-labelledby="ranking-title">
		<header>
			<h2 id="ranking-title"><b>{{ lead }}x</b> {{ texts.faster }}</h2>
			<div role="group" :aria-label="texts.runtime">
				<button v-for="({ runtime }, index) in cases" :key="runtime" type="button" :aria-pressed="picked === index" @click="picked = index">{{ runtime.split(' ')[0] }}</button>
			</div>
		</header>
		<p>{{ texts.title }}</p>
		<dl>
			<div v-for="[name, time] in rows" :key="name" :class="{ own: name === 'url-ast', past: name !== 'url-ast' && VERSIONS[name] }">
				<dt v-if="name === 'url-ast'">url-ast v6 · <Drop on="Blood" off="Blood" /></dt>
				<dt v-else>{{ name === 'native-url' ? texts.native : VERSIONS[name] ?? name }}</dt>
				<dd><i :style="{ width: `${time / slowest * 100}%` }" /><span>{{ format(time) }}</span></dd>
			</div>
		</dl>
		<p class="note">{{ texts.note }} <a :href="withBase(texts.link)">{{ texts.more }}</a></p>
	</section>
</template>

<style scoped>
header {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 8px 16px;
}

h2 {
	font-size: 1.1875rem;
	font-weight: 600;
	line-height: 1.3;
	color: var(--board-text);
}

b {
	color: var(--action-ink);
}

button {
	min-height: 32px;
	padding: 2px 12px;
	border-radius: 999px;
	font-size: 0.875rem;
	font-weight: 600;
	color: var(--board-soft);
}

button[aria-pressed='true'] {
	background: var(--board-line);
	color: var(--board-text);
}

p {
	font-size: 0.875rem;
	line-height: 1.5;
	color: var(--board-soft);
}

dl {
	display: grid;
	gap: clamp(0px, calc(1.4vh - 9px), 6px);
	margin: clamp(8px, 1.4vh, 14px) 0 clamp(6px, 1.2vh, 12px);
}

dl > div {
	display: grid;
	grid-template-columns: 9.25rem minmax(0, 1fr);
	align-items: center;
	gap: 12px;
	font-size: 0.9375rem;
	line-height: 1.45;
	color: var(--board-soft);
}

dd {
	display: grid;
	grid-template-columns: minmax(0, 1fr) 5.5rem;
	align-items: center;
	gap: 12px;
	margin: 0;
}

i {
	height: 10px;
	border-radius: 3px;
	background: #6b6058;
	transition: width 0.5s cubic-bezier(0.16, 1, 0.3, 1);
}

dd span {
	font-family: var(--vp-font-family-mono);
	font-size: 0.875rem;
	font-variant-numeric: tabular-nums;
	text-align: right;
	white-space: nowrap;
}

.own {
	font-weight: 700;
	color: var(--board-text);
}

.own i {
	background: var(--action);
}

dt {
	white-space: nowrap;
}

dt .drop {
	align-items: center;
	vertical-align: middle;
	gap: 0.25em;
	margin-left: 0.3em;
	min-height: 0;
	padding: 0;
	background: none;
	font: inherit;
	color: inherit;
}

.past {
	color: var(--board-text);
}

.past i {
	background: #9a4a26;
}

a {
	color: var(--board-text);
	text-decoration: underline;
	text-underline-offset: 3px;
}

@media (max-width: 479px) {
	dl > div {
		grid-template-columns: 8.5rem minmax(0, 1fr);
		gap: 8px;
		font-size: 0.875rem;
	}

	dd {
		grid-template-columns: minmax(0, 1fr) 5.25rem;
		gap: 8px;
	}
}
</style>
