<script setup lang="ts">
import { useData, withBase } from 'vitepress'
import { computed, onMounted, ref } from 'vue'
import Board from './Board.vue'
import { useEngine } from './engine'
import { evaluate } from './evaluate'
import { connect, shape } from './links'
import { english, portuguese } from './texts'
import TreeList from './TreeList.vue'

const { lang } = useData()
const { engine, failure, start } = useEngine()
const texts = computed(() => lang.value === 'pt-BR' ? portuguese : english)

const template = ref(english.pairs[0]!.template)
const url = ref(english.pairs[0]!.url)
const scene = ref('0')

const reading = computed(() => engine.value && evaluate(engine.value, template.value, url.value))
const links = computed(() => reading.value ? connect(reading.value, template.value) : [])

const current = computed(() => texts.value.pairs.findIndex((pair) => pair.template === template.value && pair.url === url.value))

const status = computed(() => {
	if (failure.value) return ''
	if (!reading.value) return texts.value.loading
	if (!template.value || !url.value) return texts.value.empty[template.value ? 'url' : url.value ? 'template' : 'both']
	const { length } = reading.value.mistakes
	return length ? texts.value.found(length) : texts.value.ready
})

const quote = (text: string) => `'${text.replace(/[\\']/g, '\\$&')}'`

const code = computed(() => [
	`const template = new Template(${quote(template.value)})`,
	`const request = template.parse(${quote(url.value)})`,
	'',
	...(reading.value?.results ?? []).filter(({ declared }) => declared).map(({ part, call }) => `request.${call} // ${shape(links.value, part, template.value)}`),
].join('\n'))

function load(index: number) {
	const pair = texts.value.pairs[index]!
	template.value = pair.template
	url.value = pair.url
	scene.value = `${index}-${Date.now()}`
}

onMounted(start)
</script>

<template>
	<div class="playground">
		<div class="examples" role="group" :aria-label="texts.examples">
			<button v-for="(pair, index) in texts.pairs" :key="pair.name" type="button" :aria-pressed="index === current" @click="load(index)">
				{{ pair.name }}
			</button>
		</div>

		<div class="stage">
			<Board id="playground" v-model:template="template" v-model:url="url" :links="links" :mistakes="reading?.mistakes ?? []" :texts="texts.board" :scene="scene" retype />
			<p class="status" role="status" :class="{ bad: reading?.mistakes.length }">{{ status }}</p>
			<div v-if="failure" role="alert" class="failure">
				<strong>{{ texts.failed }}</strong>
				<p>{{ texts.failedHelp }} {{ failure }}</p>
				<button type="button" @click="start">{{ texts.retry }}</button>
			</div>
			<ul v-if="reading?.mistakes.length" class="mistakes">
				<li v-for="(error, index) in reading.mistakes" :key="index">
					{{ error.message }} ({{ texts.errorIn[error.source] }})
					<a :href="`${withBase(texts.codes)}#${error.code.toLowerCase()}`">{{ texts.help }}</a>
				</li>
			</ul>
		</div>

		<details>
			<summary>{{ texts.code }}</summary>
			<pre tabindex="0"><code>{{ code }}</code></pre>
		</details>
		<details v-if="reading?.trees.length">
			<summary>{{ texts.tree }}</summary>
			<div class="trees">
				<div v-for="{ source, branches } in reading.trees" :key="source">
					<h3>{{ texts.trees[source] }}</h3>
					<TreeList :branches="branches" :optional="texts.optional" />
				</div>
			</div>
		</details>
	</div>
</template>

<style scoped>
.playground {
	margin-top: 28px;
}

.examples {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
	margin-bottom: 16px;
}

button {
	min-height: 40px;
	padding: 6px 14px;
	border: 1px solid var(--vp-c-border);
	border-radius: 999px;
	font-weight: 600;
	color: var(--vp-c-text-1);
	transition: background-color 0.2s, color 0.2s;
}

button:hover {
	background: var(--vp-c-brand-soft);
}

button[aria-pressed='true'] {
	border-color: var(--action);
	background: var(--action);
	color: var(--action-text);
}

.stage {
	--board-size: 1.375rem;
	padding: clamp(20px, 4vw, 40px);
	border-radius: 16px;
	background: var(--board-ground);
	color: var(--board-text);
}

.vp-doc .status {
	margin: 28px 0 0;
	font-size: 0.9375rem;
	color: var(--board-soft);
}

.vp-doc .status.bad {
	color: var(--board-wrong);
}

.failure button {
	border-color: var(--board-text);
	color: var(--board-text);
}

.vp-doc .mistakes {
	margin: 8px 0 0;
	padding: 0;
	list-style: none;
}

.mistakes a {
	color: var(--board-text);
}

details {
	border-bottom: 1px solid var(--vp-c-divider);
}

summary {
	padding: 16px 0;
	font-weight: 700;
	cursor: pointer;
}

pre {
	margin: 0 0 20px;
	padding: 16px 20px;
	border-radius: 12px;
	background: var(--vp-c-bg-alt);
	overflow-x: auto;
}

.vp-doc pre code {
	padding: 0;
	background: none;
	color: var(--vp-c-text-1);
}

.trees {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
	gap: 24px;
	padding-bottom: 20px;
}

.vp-doc h3 {
	margin-top: 0;
}
</style>
