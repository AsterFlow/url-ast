<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Mistake } from './evaluate'
import { cut, type Link } from './links'
import type { BoardTexts } from './texts'

const props = defineProps<{
	links: Link[]
	mistakes: Mistake[]
	texts: BoardTexts
	/** Changes when another example is loaded, which draws the wires again. */
	scene: string
	id: string
	retype?: boolean
}>()
const template = defineModel<string>('template', { required: true })
const url = defineModel<string>('url', { required: true })

interface Wire {
	key: string
	link: string
	tint: number
	path: string
	loose: boolean
}

const TYPES = ['string', 'number', 'boolean', 'array']
const root = ref<HTMLElement>()
const wires = ref<Wire[]>([])
const active = ref('')
let observer: ResizeObserver | undefined

const lines = computed(() => [
	{ source: 'template' as const, model: template, runs: cut(template.value, props.links, 'template', props.mistakes) },
	{ source: 'url' as const, model: url, runs: cut(url.value, props.links, 'url', props.mistakes) },
])

function curve(from: DOMRect, to: DOMRect, base: DOMRect) {
	const x1 = from.left + from.width / 2 - base.left
	const y1 = from.bottom - base.top + 3
	const x2 = to.left + to.width / 2 - base.left
	const y2 = to.top - base.top - 3
	const bend = (y2 - y1) / 2
	return `M${x1} ${y1}C${x1} ${y1 + bend} ${x2} ${y2 - bend} ${x2} ${y2}`
}

function measure() {
	const board = root.value
	if (!board) return
	const base = board.getBoundingClientRect()
	const find = (kind: string, link: string) => board.querySelector(`[data-${kind}="${link}"]`)
	const cards = [...board.querySelectorAll('[data-card]')]
	const top = cards[0]?.getBoundingClientRect().top ?? 0
	wires.value = props.links.flatMap(({ id, tint, state }) => {
		const from = [...find('template', id)?.getClientRects() ?? []].at(-1)
		const middle = [...find('url', id)?.getClientRects() ?? []]
		const card = find('card', id)?.getBoundingClientRect()
		if (!from) return []
		const loose = state !== 'read' && state !== 'refused'
		const drawn: Wire[] = []
		if (middle[0]) drawn.push({ key: `${id}-url`, link: id, tint, loose: false, path: curve(from, middle[0], base) })
		const last = middle.at(-1) ?? from
		if (card && card.top - top < 4) drawn.push({ key: `${id}-card`, link: id, tint, loose, path: curve(last, card, base) })
		return drawn
	})
}

function point({ clientX, clientY }: PointerEvent) {
	const piece = document.elementsFromPoint(clientX, clientY).find((element) => element instanceof HTMLElement && element.dataset.link)
	active.value = (piece as HTMLElement | undefined)?.dataset.link ?? ''
}

function write(model: typeof template, event: Event) {
	const field = event.target as HTMLTextAreaElement
	const text = field.value.replace(/\s*\n\s*/g, '')
	if (text !== field.value) field.value = text
	model.value = text
}

function typeOf({ template: [start, end] }: Link) {
	return template.value.slice(start, end).match(/\.(string|number|boolean|array|enum)/)?.[1] ?? 'string'
}

function setType(link: Link, type: string) {
	const [start, end] = link.template
	const piece = template.value.slice(start, end)
	const changed = piece.replace(/^([~:[]*[^.=\]]+)(\.\w+(\[[^\]]*\])?)?/, (_, name: string) => type === 'string' ? name : `${name}.${type}`)
	template.value = template.value.slice(0, start) + changed + template.value.slice(end)
}

const canRetype = (link: Link) => props.retype && !link.id.startsWith('fragment') && !template.value.slice(...link.template).includes('...')

watch([lines, () => props.links], () => nextTick(measure))
onMounted(() => {
	observer = new ResizeObserver(measure)
	observer.observe(root.value!)
	document.fonts.ready.then(measure)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
	<div ref="root" class="board" :data-active="active || undefined" @pointermove="point" @pointerleave="active = ''">
		<svg :key="scene" aria-hidden="true">
			<path
				v-for="wire in wires" :key="wire.key" :d="wire.path" :data-tint="wire.tint"
				:class="{ loose: wire.loose, on: active === wire.link }"
			/>
		</svg>

		<div v-for="{ source, model, runs } in lines" :key="source" class="line">
			<label :for="`${id}-${source}`">{{ texts.fields[source] }}</label>
			<div class="field">
				<div class="ink" aria-hidden="true">
					<span
						v-for="(run, index) in runs" :key="index" :data-tint="run.tint" :data-link="run.link || undefined"
						:[`data-${source}`]="run.link || undefined" :class="{ piece: run.link, wrong: run.wrong, on: run.link && active === run.link }"
					>{{ run.text }}</span>
				</div>
				<textarea
					:id="`${id}-${source}`" :value="model.value" rows="1" autocapitalize="off" autocomplete="off" autocorrect="off"
					spellcheck="false" @input="write(model, $event)"
				/>
			</div>
		</div>

		<ul v-if="links.length" class="cards">
			<li
				v-for="link in links" :key="link.id" :data-card="link.id" :data-link="link.id" :data-tint="link.tint"
				:class="[link.state, { on: active === link.id }]"
			>
				<span class="name">{{ link.name }}</span>
				<output v-if="link.text !== undefined">{{ link.text }}</output>
				<p v-else>{{ link.message ?? texts.states[link.state] }}</p>
				<span class="foot">
					<select v-if="canRetype(link)" :value="typeOf(link)" :aria-label="texts.typeOf(link.name)" @change="setType(link, ($event.target as HTMLSelectElement).value)">
						<option v-if="typeOf(link) === 'enum'">enum</option>
						<option v-for="type in TYPES" :key="type">{{ type }}</option>
					</select>
					<template v-else>{{ link.type }}</template>
					<em v-if="link.state === 'default'">{{ texts.states.default }}</em>
				</span>
			</li>
		</ul>
	</div>
</template>

<style scoped>
.board {
	position: relative;
	isolation: isolate;
	display: grid;
	gap: 60px;
	font-family: var(--vp-font-family-mono);
	color: var(--board-text);
}

svg {
	position: absolute;
	z-index: -1;
	inset: 0;
	width: 100%;
	height: 100%;
	pointer-events: none;
	animation: draw 1.1s cubic-bezier(0.16, 1, 0.3, 1) backwards;
}

path {
	fill: none;
	stroke: var(--tint);
	stroke-width: 2;
	transition: opacity 0.2s, stroke-width 0.2s;
}

path.loose {
	stroke-dasharray: 3 7;
	opacity: 0.6;
}

path.on {
	stroke-width: 4;
}

.board[data-active] path:not(.on) {
	opacity: 0.2;
}

@keyframes draw {
	from {
		clip-path: inset(0 0 100%);
	}
}

.line {
	display: grid;
	gap: 6px;
}

label {
	font-family: var(--vp-font-family-base);
	font-size: 0.875rem;
	color: var(--board-soft);
}

.field {
	display: grid;
	border-bottom: 1px solid var(--board-line);
}

.field:focus-within {
	border-color: var(--board-text);
}

.ink,
textarea {
	grid-area: 1 / 1;
	width: 100%;
	margin: 0;
	padding: 4px 0 12px;
	border: 0;
	font: 500 var(--board-size, 1.5rem) / 1.6 var(--vp-font-family-mono);
	letter-spacing: 0;
	white-space: pre-wrap;
	word-break: break-all;
	overflow-wrap: anywhere;
}

textarea {
	overflow: hidden;
	background: none;
	color: transparent;
	caret-color: var(--board-text);
	outline: 0;
	resize: none;
}

textarea::selection {
	background: color-mix(in srgb, var(--board-text) 22%, transparent);
	color: transparent;
}

.ink {
	color: var(--board-soft);
}

.piece {
	border-radius: 4px;
	color: var(--tint);
	background: color-mix(in srgb, var(--tint) 14%, transparent);
	transition: background-color 0.2s, color 0.2s;
}

.piece.on {
	background: var(--tint);
	color: var(--board-ground);
}

.wrong {
	color: var(--board-wrong);
	text-decoration: underline wavy 2px;
	text-underline-offset: 6px;
}

.cards {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr));
	gap: 12px;
	margin: 0;
	padding: 0;
	list-style: none;
}

.board li {
	display: flex;
	flex-direction: column;
	gap: 6px;
	min-width: 0;
	margin: 0;
	padding: 14px 16px;
	border: 1px solid var(--tint);
	border-radius: 12px;
	background: var(--board-ground);
	transition: background-color 0.2s;
}

li.on {
	background: color-mix(in srgb, var(--tint) 18%, var(--board-ground));
}

li.absent,
li.blocked,
li.default {
	border-style: dashed;
}

li.refused {
	border-color: var(--board-wrong);
}

.name {
	font-size: 0.9375rem;
	color: var(--tint);
}

output {
	font-size: 1.25rem;
	font-weight: 600;
	line-height: 1.35;
	overflow-wrap: anywhere;
}

li p {
	margin: 0;
	font: 0.9375rem / 1.45 var(--vp-font-family-base);
	color: var(--board-soft);
}

li.refused p {
	color: var(--board-wrong);
}

.foot {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 4px 8px;
	margin-top: auto;
	padding-top: 4px;
	font-size: 0.875rem;
	color: var(--board-soft);
}

em {
	font: 0.8125rem var(--vp-font-family-base);
}

select {
	appearance: auto;
	min-height: 32px;
	padding: 2px 6px;
	border: 1px solid var(--board-line);
	border-radius: 6px;
	background: var(--board-ground);
	font: inherit;
	color: var(--board-text);
	cursor: pointer;
}

@media (max-width: 639px) {
	.board {
		gap: 28px;
	}

	svg {
		display: none;
	}

	textarea,
	.ink {
		font-size: 1.125rem;
	}
}

@media (prefers-reduced-motion: reduce) {
	svg {
		animation: none;
	}
}
</style>
