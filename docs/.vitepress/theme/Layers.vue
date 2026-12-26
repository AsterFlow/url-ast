<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useData } from 'vitepress'
import { useBlood } from './blood'
import { createFluid, type Edge } from './fluid'
import { english, portuguese } from './layers'
import type { Link } from './links'
import { useReader } from './reader'

const EXAMPLES = [
	['/users/:id.number?tab&page.number', '/users/42?tab=posts&page=2'],
	['/users/:id.number?tab&page.number=1', '/users/42?tab=posts'],
	['/users/:id.number?tab&page.number', '/users/abc?tab=posts&page=2'],
] as const
/** Tilt of the camera at each step. */
const CAMERA = [[50, -16], [44, -12], [58, -24], [58, -22], [57, -20], [56, -18], [0, 0]] as const
const COLORS = [0, 1, 2, 3, 4, 5].map((tint) => `var(--tint-${tint})`)
const LETTER = 16.8

/** The first reading, so the scene has its values before the engine starts. */
const FIRST: Link[] = [
	{ id: 'path-0', name: 'id', tint: 0, state: 'read', template: [7, 17], url: [7, 9], text: '42', type: 'number' },
	{ id: 'query-1', name: 'tab', tint: 1, state: 'read', template: [18, 21], url: [10, 19], text: '"posts"', type: 'string' },
	{ id: 'query-2', name: 'page', tint: 2, state: 'read', template: [22, 33], url: [20, 26], text: '2', type: 'number' },
]

const { lang } = useData()
const texts = computed(() => lang.value === 'pt-BR' ? portuguese : english)
const read = useReader()
const { bleeding } = useBlood()
/** Room between two plates; in the Blood style each one crushes the ones below. */
const rise = computed(() => bleeding.value ? 34 : 96)
const canvas = ref<HTMLCanvasElement>()
const hit = ref(false)
let fluid: ReturnType<typeof createFluid>
const stage = ref<HTMLElement>()
const template = ref<string>(EXAMPLES[0][0])
const url = ref<string>(EXAMPLES[0][1])
const track = ref<HTMLElement>()
/** How far the page has scrolled through the scene, counted in steps. */
const passed = ref(0)
const step = computed(() => Math.min(CAMERA.length - 1, Math.floor(passed.value)))
const width = ref(1200)
const tall = ref(700)
const lean = ref({ x: 0, y: 0 })
let sizes: ResizeObserver | undefined

const reading = computed(() => read(template.value, url.value) ?? { links: FIRST, mistake: undefined })
const typeOf = (text: string) => text.includes('...') ? 'string[]' : { number: 'number', boolean: 'boolean', array: 'string[]', enum: 'string[]' }[text.match(/\.(number|boolean|array|enum)/)?.[1] ?? ''] ?? 'string'

interface Tile { text: string, tint?: string, link?: Link, x: number, packed: number, wide: number }

/** Every column holds one parameter, or the fixed text before it, in both addresses. */
const scene = computed(() => {
	const columns: { template: string, url: string, link?: Link }[] = []
	let [t, u] = [0, 0]
	for (const link of [...reading.value.links].sort((a, b) => a.template[0] - b.template[0])) {
		columns.push({ template: template.value.slice(t, link.template[0]), url: link.url ? url.value.slice(u, Math.max(u, link.url[0])) : '' })
		columns.push({ template: template.value.slice(...link.template), url: link.url ? url.value.slice(...link.url) : '', link })
		t = link.template[1]
		if (link.url) u = link.url[1]
	}
	if (t < template.value.length || u < url.value.length) columns.push({ template: template.value.slice(t), url: url.value.slice(u) })
	let x = 18
	const places = columns.map((column) => {
		const longest = Math.max(column.template.length, column.url.length, ...(column.link ? [column.link.name.length, (column.link.text ?? '').length, 7] : []))
		const wide = longest * LETTER + (column.link ? 36 : 10)
		const place = { x, wide }
		x += wide + 10
		return place
	})
	const row = (side: 'template' | 'url'): Tile[] => {
		let packed = 24
		return columns.map((column, index) => {
			const tile = { ...places[index]!, text: column[side], packed, link: column.link, tint: column.link && COLORS[column.link.tint] }
			packed += column[side].length * LETTER
			return tile
		})
	}
	const own = columns.flatMap(({ link }, index) => link ? [{ ...places[index]!, packed: 0, link, tint: COLORS[link.tint] }] : [])
	return {
		width: x + 8,
		pillars: own,
		sheets: [
			{ name: texts.value.sheets[0]!, from: 0, tiles: row('url') },
			{ name: texts.value.sheets[1]!, from: 0, tiles: row('template') },
			{ name: texts.value.sheets[2]!, from: 3, tiles: own.map((tile) => ({ ...tile, text: tile.link.name })) },
			{ name: texts.value.sheets[3]!, from: 4, tiles: own.map((tile) => ({ ...tile, text: typeOf(template.value.slice(...tile.link.template)) })) },
			{ name: texts.value.sheets[4]!, from: 5, tiles: own.map((tile) => ({ ...tile, text: tile.link.state === 'refused' ? tile.link.url && url.value.slice(...tile.link.url) || texts.value.missing : tile.link.text ?? '—' })) },
		],
	}
})

const caption = computed(() => {
	const { links, mistake } = reading.value
	if (mistake && !links.length) return mistake.message
	if (!links.length) return texts.value.empty
	if (mistake && step.value === 5) return links.some(({ state, url: span }) => state === 'refused' && !span) ? texts.value.absent : texts.value.refused
	if (mistake && step.value === 6) return texts.value.failed
	return texts.value.steps[step.value]![1]
})

const answers = computed(() => ([['getParams()', 'path'], ['getSearchParams()', 'query'], ['getFragment()', 'fragment']] as const).flatMap(([call, part]) => {
	const own = reading.value.links.filter(({ id }) => id.startsWith(part))
	const refused = own.find(({ state }) => state === 'refused')
	const fields = own.filter(({ text }) => text !== undefined)
	return own.length ? [{ call, refused: refused?.message, fields }] : []
}))

/** Height of a sheet: far apart at first, then one on the other, then under the new ones. */
function height(level: number) {
	// In the Blood style a plate waits high above, then falls on the stack.
	if (bleeding.value && level > 1 && step.value < level + 1) return (level - 1) * rise.value + 380
	if (level === 0) return 0
	if (level === 1) return step.value === 0 ? 330 : step.value === 1 ? 250 : rise.value
	return Math.min(level, Math.max(1, step.value - 1)) * rise.value
}
/** Light fills a floor when the sheet above it is in place; a refused value stops it. */
function lit(floor: number, { state }: Link) {
	const floors = step.value < 2 || step.value === 6 ? 0 : step.value - 1
	return floor <= (state === 'refused' || state === 'blocked' ? Math.min(3, floors) : floors)
}
const top = computed(() => step.value < 2 ? 0 : height(Math.min(4, step.value - 1)))
const fit = computed(() => Math.min(
	width.value * (width.value < 760 ? 0.92 : 0.8) / scene.value.width,
	tall.value * 0.94 / (400 + scene.value.width * 0.17),
))
const camera = computed(() => {
	const [x, z] = CAMERA[step.value]!
	const give = step.value === 6 ? 0.35 : 1
	const down = step.value === 6 ? -70 : (step.value < 2 ? 125 : top.value * 0.4) * fit.value
	const own = scene.value.pillars
	const aside = step.value === 6 && own.length ? (scene.value.width - own[0]!.x - own.at(-1)!.x - own.at(-1)!.wide) / 2 * fit.value : 0
	return `translate(${aside}px, ${down}px) scale(${fit.value}) rotateX(${x - lean.value.y * 16 * give}deg) rotateZ(${z + lean.value.x * 22 * give}deg)`
})

function follow() {
	const { top, height: length } = track.value!.getBoundingClientRect()
	const room = length - stage.value!.parentElement!.offsetHeight
	passed.value = Math.min(1, Math.max(0, -top / room)) * CAMERA.length
}

function jump(to: number, behavior: ScrollBehavior = 'smooth') {
	const { top, height: length } = track.value!.getBoundingClientRect()
	const room = length - stage.value!.parentElement!.offsetHeight
	const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
	scrollTo({ top: scrollY + top + room * (to + 0.5) / CAMERA.length, behavior: calm ? 'instant' : behavior })
}

function load([nextTemplate, nextUrl]: typeof EXAMPLES[number]) {
	template.value = nextTemplate
	url.value = nextUrl
}

/** Where the front edges of the plates are on the screen now. */
function look() {
	const box = canvas.value!.getBoundingClientRect()
	return [...stage.value!.querySelectorAll('.sheet.on')].map((plate): Edge => {
		const [from, to] = [...plate.querySelectorAll(':scope > .corner')].map((corner) => corner.getBoundingClientRect()) as [DOMRect, DOMRect]
		return [from.x - box.x, from.y - box.y, to.x - box.x, to.y - box.y]
	})
}

/** Plates on their way down. Each one bleeds once, when it lands. */
const falling = new Set<number>()
watch(step, (now, before) => {
	hit.value = false
	for (const level of falling) if (level >= now) falling.delete(level)
	if (bleeding.value) for (let level = Math.max(1, before); level < Math.min(now, 5); level++) falling.add(level)
})

/** Runs when a plate stops, so the blood comes out at the hit and never before. */
function land({ propertyName, target }: TransitionEvent) {
	const level = Number((target as HTMLElement).dataset.level)
	if (propertyName !== 'transform' || !falling.delete(level)) return
	hit.value = true
	fluid ??= createFluid(canvas.value!, look)
	fluid?.burst(level)
}

watch(bleeding, (on) => {
	if (on) return
	fluid?.stop()
	fluid = undefined
})

function aim({ clientX, clientY }: PointerEvent) {
	lean.value = { x: clientX / innerWidth - 0.5, y: clientY / innerHeight - 0.5 }
}

watch([template, url], () => {
	if (document.activeElement instanceof HTMLInputElement && step.value !== 5) jump(5, 'instant')
})

onMounted(() => {
	sizes = new ResizeObserver(() => {
		if (!stage.value) return
		width.value = stage.value.clientWidth
		tall.value = stage.value.clientHeight
		follow()
	})
	sizes.observe(stage.value!)
	addEventListener('scroll', follow, { passive: true })
	follow()
})
onBeforeUnmount(() => {
	removeEventListener('scroll', follow)
	fluid?.stop()
	sizes?.disconnect()
})
</script>

<template>
	<div ref="track" class="layers" :style="{ '--steps': CAMERA.length }">
	<div class="pin">
		<div class="entry">
			<label><span>{{ texts.sheets[1] }}</span><input v-model="template" spellcheck="false" autocapitalize="off" autocomplete="off"></label>
			<label><span>{{ texts.sheets[0] }}</span><input v-model="url" spellcheck="false" autocapitalize="off" autocomplete="off"></label>
			<div role="group" :aria-label="texts.examples">
				<button v-for="(example, index) in EXAMPLES" :key="index" type="button" :aria-pressed="template === example[0] && url === example[1]" @click="load(example)">{{ texts.cases[index] }}</button>
			</div>
		</div>

		<div ref="stage" class="space" :data-step="step" :class="{ hit }" aria-hidden="true" @pointermove="aim" @transitionend="land">
			<!-- One 3D space for each layer, painted from the ground up: browsers sort crossed planes badly. -->
			<div class="object" :style="{ width: `${scene.width}px`, marginLeft: `${-scene.width / 2}px`, transform: camera }"><i class="floor" /></div>
			<template v-for="({ name, from, tiles }, level) in scene.sheets" :key="name">
				<div class="object" :style="{ width: `${scene.width}px`, marginLeft: `${-scene.width / 2}px`, transform: camera }">
					<i v-for="({ x, wide, tint, link }, index) in level ? scene.pillars : []" :key="link!.id" class="pillar" :class="{ on: lit(level, link!), wrong: link!.state === 'refused' }" :style="{ '--tint': tint, '--floor': level, left: `${x + 8}px`, width: `${wide - 16}px`, height: `${rise}px`, transform: `translateZ(${(level - 1) * rise}px) rotateX(90deg) scaleY(${lit(level, link!) ? 1 : 0})`, transitionDelay: `${index * 110 + (level === step - 1 ? 250 : 0)}ms` }" />
				</div>
				<div class="object" :style="{ width: `${scene.width}px`, marginLeft: `${-scene.width / 2}px`, transform: camera }">
				<div class="sheet" :class="{ on: step >= from, gone: step === 6 && level < 4, cut: step > 0, crushed: bleeding && step > 1 && step < 6 && level < step - 1, faded: level < 2 && step > 2 }" :data-level="level" :style="{ transform: `translateZ(${height(level) - (step === 6 && level < 4 ? 260 : 0)}px)` }">
					<b>{{ name }}</b>
					<i class="corner" /><i class="corner" />
					<span v-for="({ text, tint, link, x, packed, wide }, index) in tiles" :key="index" :class="{ part: link, wrong: level === 4 && link?.state === 'refused', mute: level === 4 && link?.text === undefined && link?.state !== 'refused', given: level === 4 && link?.state === 'default', none: !text }" :style="{ '--tint': tint, width: `${wide}px`, transform: `translateX(${step > 0 || level > 1 ? x : packed}px)`, transitionDelay: `${index * 70}ms` }">{{ text }}</span>
				</div>
				</div>
			</template>
			<div class="result" :class="{ on: step === 6 }">
				<p v-for="{ call, refused, fields } in answers" :key="call" :class="{ refused }"><small>request.{{ call }}</small><template v-if="refused">{{ refused }}</template><template v-else-if="!fields.length">{}</template><template v-else>{ <template v-for="({ id, name, text, tint }, index) in fields" :key="id">{{ index ? ', ' : '' }}<em :style="{ color: COLORS[tint] }">{{ name }}</em>: {{ text }}</template> }</template></p>
			</div>
		</div>

		<canvas v-if="bleeding" ref="canvas" class="fluid" aria-hidden="true" />

		<div class="track">
			<p role="status">{{ caption }}</p>
			<ol>
				<li v-for="([name], index) in texts.steps" :key="name"><button type="button" :aria-current="step === index ? 'step' : undefined" :style="{ '--fill': Math.min(1, Math.max(0, passed - index)) }" @click="jump(index)">{{ name }}</button></li>
			</ol>
		</div>
	</div>
	</div>
</template>
