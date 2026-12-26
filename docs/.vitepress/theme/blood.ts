import { useData } from 'vitepress'
import { onMounted, ref } from 'vue'

const KEY = 'url-ast-blood'
const FALL = 900
const bleeding = ref(false)
let busy = false

/** Paints a sheet of blood whose lower edge runs down in drips, then lets it drain (or the other way). */
function pour(swap: () => void, away: boolean) {
	const sheet = document.createElement('canvas')
	const ink = sheet.getContext('2d')!
	const [width, height] = [innerWidth, innerHeight]
	sheet.width = width
	sheet.height = height
	sheet.setAttribute('aria-hidden', 'true')
	Object.assign(sheet.style, { position: 'fixed', inset: '0', zIndex: '1000', width: '100%', height: '100%', pointerEvents: 'none' })
	document.body.append(sheet)

	const gap = Math.max(26, width / 44)
	const drips = Array.from({ length: Math.ceil(width / gap) + 1 }, (_, index) => 0.12 + 0.5 * Math.abs(Math.sin(index * 2.7) * Math.cos(index * 1.3)) + Math.random() * 0.24)
	const shade = ink.createLinearGradient(0, 0, 0, height)
	shade.addColorStop(0, '#7d0c1c')
	shade.addColorStop(0.7, '#b81730')
	shade.addColorStop(1, '#dc1f3a')

	/** The outline of the drips when the sheet is `part` of the way down. */
	function edge(part: number) {
		const line = new Path2D()
		line.moveTo(0, 0)
		drips.forEach((long, index) => {
			const x = index * gap
			const y = part * height * 1.9 - (1 - long) * height * 0.85
			const [top, end] = [y - height * 0.16 * long - 40, y]
			line.lineTo(x - gap * 0.5, Math.max(0, top))
			line.bezierCurveTo(x - gap * 0.22, Math.max(0, top), x - gap * 0.34, Math.max(0, end), x, Math.max(0, end))
			line.bezierCurveTo(x + gap * 0.34, Math.max(0, end), x + gap * 0.22, Math.max(0, top), x + gap * 0.5, Math.max(0, top))
		})
		line.lineTo(width + gap, 0)
		line.closePath()
		return line
	}

	const start = performance.now()
	let swapped = false
	function draw(now: number) {
		const part = (now - start) / FALL
		ink.clearRect(0, 0, width, height)
		ink.fillStyle = shade
		if (part < 1) ink.fill(edge(part * part * (away ? 1 : 1.05)))
		else {
			if (!swapped) {
				swapped = true
				swap()
			}
			// Leaving, the blood goes back up; arriving, it runs off the bottom.
			const rest = Math.min(1, part - 1)
			if (away) ink.fill(edge((1 - rest) ** 2))
			else {
				ink.fillRect(0, 0, width, height)
				ink.globalCompositeOperation = 'destination-out'
				ink.fill(edge(rest * rest * 1.05))
				ink.globalCompositeOperation = 'source-over'
			}
		}
		if (part < 2) requestAnimationFrame(draw)
		else {
			sheet.remove()
			busy = false
		}
	}
	busy = true
	requestAnimationFrame(draw)
}

/** The Blood style of the whole site, which the reader turns on with the drop. */
export function useBlood() {
	const { isDark } = useData()

	function swap() {
		bleeding.value = !bleeding.value
		document.documentElement.classList.toggle('blood', bleeding.value)
		if (bleeding.value) {
			localStorage.setItem(KEY, isDark.value ? 'dark' : 'light')
			isDark.value = true
		} else {
			isDark.value = localStorage.getItem(KEY) !== 'light'
			localStorage.removeItem(KEY)
		}
	}

	function toggle() {
		if (busy) return
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) swap()
		else pour(swap, bleeding.value)
	}

	onMounted(() => bleeding.value = document.documentElement.classList.contains('blood'))
	return { bleeding, toggle }
}
