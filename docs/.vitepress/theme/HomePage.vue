<script setup lang="ts">
import { withBase } from 'vitepress'
import { ref } from 'vue'
import Drop from './Drop.vue'
import Ranking, { type RankingTexts } from './Ranking.vue'
import Ring from './Ring.vue'

defineProps<{
	title: string[]
	lead: string
	drop: { on: string, off: string }
	install: { label: string, done: string }
	actions: { text: string, link: string }[]
	ranking: RankingTexts
	locale: string
}>()

const COMMAND = 'npm install url-ast'
const copied = ref(false)

async function copy() {
	await navigator.clipboard.writeText(COMMAND)
	copied.value = true
	setTimeout(() => copied.value = false, 2000)
}
</script>

<template>
	<section class="hero">
		<Ring class="ring" />
		<div class="intro">
			<Drop class="tease" v-bind="drop" />
			<h1><span v-for="line in title" :key="line">{{ line }}</span></h1>
			<p>{{ lead }}</p>
			<nav :aria-label="title.join(' ')">
				<a v-for="{ text, link } in actions" :key="link" :href="withBase(link)">{{ text }}</a>
				<button type="button" :aria-label="install.label" @click="copy">
					<code>{{ COMMAND }}</code>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path v-if="copied" d="M5 12.5l4.5 4.5L19 7.5" /><path v-else d="M9 9h11v11H9zM5 15H4V4h11v1" /></svg>
				</button>
				<span class="copied" role="status">{{ copied ? install.done : '' }}</span>
			</nav>
			<Ranking class="ranking" :texts="ranking" :locale="locale" />
		</div>
	</section>
</template>

<style scoped>
.hero {
	position: relative;
	isolation: isolate;
	overflow: hidden;
	padding: clamp(16px, calc(14vh - 80px), 72px) 24px 72px;
	background: var(--board-ground);
	color: var(--board-text);
}

.ring {
	position: absolute;
	z-index: -1;
	top: 0;
	left: 0;
	width: 100%;
	height: min(100vh - 64px, 860px);
	min-height: 700px;
}

.intro {
	max-width: 1232px;
	margin: 0 auto;
}

.intro > * {
	max-width: 560px;
}

h1 {
	font-family: 'Archivo', sans-serif;
	font-size: clamp(2.75rem, min(1rem + 5vw, 10.5vh), 5.25rem);
	font-stretch: 112%;
	font-weight: 800;
	line-height: 0.98;
	letter-spacing: -0.035em;
}

h1 span {
	display: block;
}

.intro > p {
	margin-top: clamp(14px, 2.5vh, 22px);
	font-size: 1.125rem;
	line-height: 1.6;
	color: var(--board-lead);
	text-wrap: pretty;
}

.intro nav {
	display: flex;
	flex-wrap: wrap;
	gap: 12px;
	max-width: 600px;
	margin-top: clamp(16px, 3vh, 26px);
}

nav a,
nav button {
	display: inline-flex;
	align-items: center;
	gap: 10px;
	min-height: 46px;
	padding: 0 20px;
	border: 1px solid var(--board-edge);
	border-radius: 999px;
	background: var(--board-ground);
	font-weight: 600;
	color: var(--board-text);
	transition: background-color 0.2s, border-color 0.2s;
}

nav a:first-child {
	border-color: var(--action);
	background: var(--action);
	color: var(--action-text);
}

nav a:hover,
nav button:hover {
	border-color: var(--board-text);
}

nav a:first-child:hover {
	border-color: var(--action-hover);
	background: var(--action-hover);
}

nav code {
	font: 500 0.9375rem var(--vp-font-family-mono);
}

nav svg {
	width: 18px;
	fill: none;
	stroke: currentColor;
	stroke-width: 2;
	stroke-linecap: round;
	stroke-linejoin: round;
}

.copied {
	position: absolute;
	clip-path: inset(50%);
	width: 1px;
	height: 1px;
	overflow: hidden;
}

.ranking {
	margin-top: clamp(20px, 4.5vh, 48px);
}


h2 {
	font-size: clamp(1.75rem, 1.2rem + 1.8vw, 2.75rem);
	font-weight: 600;
	line-height: 1.1;
	letter-spacing: -0.035em;
	text-wrap: balance;
}



@media (max-width: 959px) {
	.hero {
		display: flex;
		flex-direction: column;
		padding-top: 24px;
	}

	.ring {
		position: static;
		order: 1;
		width: calc(100% + 48px);
		height: min(92vw, 560px);
		min-height: 0;
		margin: 40px -24px 0;
	}

	.intro {
		width: 100%;
	}
}

.tease {
	margin-bottom: 4px;
	font-size: 1.0625rem;
}
</style>
