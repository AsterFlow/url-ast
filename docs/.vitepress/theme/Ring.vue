<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { cellLines } from './cell'
import { circles } from './routes'

const SLOTS = 190
/** The farthest the ring reaches from its centre at any tilt, in sizes, letters included. */
const REACH = 1.56
/** In the Blood style the text takes the shape of a red blood cell, in these colours. */
const RED: Record<string, string> = { '#ff935f': '#ff4059', '#ffd36e': '#ffd8cc', '#86c5ff': '#f0283f', '#ff9ec4': '#ff7d8e', '#cbb9ff': '#ff5a5a', '#978d83': '#b0353f' }
/** The same colours for the light theme, dark enough to read on its ground. */
const DAY: Record<string, string> = { '#ff935f': '#b83c06', '#ffd36e': '#855600', '#86c5ff': '#1463a5', '#ff9ec4': '#ad2467', '#cbb9ff': '#6640bd', '#978d83': '#6b635b' }
const canvas = ref<HTMLCanvasElement>()
let stop = () => {}

onMounted(() => {
	const board = canvas.value!
	const ink = board.getContext('2d')!
	const still = matchMedia('(prefers-reduced-motion: reduce)').matches
	const lines = circles(SLOTS)
	const cell = cellLines(lines.length)
	const mouse = { x: 0, y: 0 }
	const goal = { x: 0, y: 0 }
	const start = performance.now()
	let request = 0
	let seen = true

	function paint(width: number, height: number, time: number) {
		const narrow = width < 960
		const { classList } = document.documentElement
		const blood = classList.contains('blood')
		const shades = blood ? RED : classList.contains('dark') ? undefined : DAY
		// Beside the text, the ring has the room from the end of the column to the edge.
		const left = narrow ? 0 : Math.max(24, (width - 1232) / 2) + 560
		const size = Math.min((width - left) / 2, height / 2) / REACH
		const tube = size * 0.43
		const cx = (left + width) / 2
		const cy = height / 2
		const tiltX = (blood ? 0.8 : 1.02) + mouse.y * 0.35 + Math.sin(time * 0.23) * 0.1
		const tiltY = -0.42 + mouse.x * 0.5
		const [sx, kx, sy, ky] = [Math.sin(tiltX), Math.cos(tiltX), Math.sin(tiltY), Math.cos(tiltY)]
		const turn = (x: number, y: number, z: number) => {
			const deep = y * sx + z * kx
			return [x * ky + deep * sy, y * kx - z * sx, deep * ky - x * sy] as const
		}
		const glow = ink.createRadialGradient(cx, cy, 0, cx, cy, size * 1.6)
		glow.addColorStop(0, blood ? 'rgb(220 31 58 / 0.3)' : 'rgb(255 107 44 / 0.12)')
		glow.addColorStop(1, blood ? 'rgb(220 31 58 / 0)' : 'rgb(255 107 44 / 0)')
		ink.fillStyle = glow
		ink.fillRect(0, 0, width, height)

		const place = (x: number, y: number, z: number) => [cx + x * (1 + z / (size * 4.2)), cy + y * (1 + z / (size * 4.2))] as const
		const wide = size + tube

		const drawn: { x: number, y: number, z: number, light: number, small: number, letter: string, color: string }[] = []
		lines.forEach((glyphs, line) => {
			const theta = line / lines.length * Math.PI * 2 + time * 0.12
			// The ring turns inside out for ever; the cell keeps its shape and spins on its axis.
			const { reach, height, out, up } = cell[line]!
			const [far, high] = blood ? [reach * wide, height * wide] : [size + tube * Math.cos(theta), tube * Math.sin(theta)]
			const [nr, nu] = blood ? [out, up] : [Math.cos(theta), Math.sin(theta)]
			const small = blood ? Math.min(1, reach / 0.62) : 1
			for (const { letter, color, slot } of glyphs) {
				const phi = time * (blood ? 0.16 : 0.12) - slot / SLOTS * Math.PI * 2
				const [sp, kp] = [Math.sin(phi), Math.cos(phi)]
				const [nx, ny, nz] = turn(nr * kp, nr * sp, nu)
				if (nz < 0.04) continue
				const [x, y, z] = turn(far * kp, far * sp, high)
				// Seen from behind, an address would read backwards, so it becomes points of light.
				const forward = turn(sp, -kp, 0)[0] > -0.12
				drawn.push({ x, y, z, light: (nz * 0.65 + Math.max(0, -ny * 0.5 - nx * 0.25) + 0.1) * (forward ? 1.15 : 0.6), small, letter: forward ? letter : '·', color })
			}
		})
		drawn.sort((a, b) => a.z - b.z)
		ink.textAlign = 'center'
		ink.textBaseline = 'middle'
		const shown = still ? 1 : Math.min(1, time / 0.8)
		for (const { x, y, z, light, small, letter, color } of drawn) {
			const scale = 1 + z / (size * 4.2)
			const at = place(x, y, z)
			ink.globalAlpha = Math.min(1, light) * shown
			ink.fillStyle = shades?.[color] ?? color
			ink.font = `600 ${(size / (blood ? 20 : 23) * scale * small).toFixed(1)}px 'Geist Mono', monospace`
			ink.fillText(letter, ...at)
		}
		ink.globalAlpha = 1
	}

	function draw(now: number) {
		request = 0
		const { clientWidth: width, clientHeight: height } = board
		if (!width) return
		const ratio = Math.min(devicePixelRatio, 2)
		board.width = Math.round(width * ratio)
		board.height = Math.round(height * ratio)
		mouse.x += (goal.x - mouse.x) * 0.05
		mouse.y += (goal.y - mouse.y) * 0.05
		ink.setTransform(ratio, 0, 0, ratio, 0, 0)
		paint(width, height, still ? 6 : (now - start) / 1000)
		if (!still) next()
	}

	function next() {
		if (!request && seen) request = requestAnimationFrame(draw)
	}

	function aim({ clientX, clientY }: PointerEvent) {
		goal.x = clientX / innerWidth * 2 - 1
		goal.y = clientY / innerHeight * 2 - 1
	}

	const watcher = new IntersectionObserver(([entry]) => {
		seen = entry!.isIntersecting
		next()
	})
	const sizes = new ResizeObserver(next)
	watcher.observe(board)
	sizes.observe(board)
	document.fonts.load("600 16px 'Geist Mono'").then(next)
	addEventListener('pointermove', aim)
	stop = () => {
		cancelAnimationFrame(request)
		watcher.disconnect()
		sizes.disconnect()
		removeEventListener('pointermove', aim)
	}
})
onBeforeUnmount(() => stop())
</script>

<template>
	<canvas ref="canvas" aria-hidden="true" />
</template>
