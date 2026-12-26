/** Blood that behaves as a liquid: particles that push, pull and drag each other, drawn as one wet surface. */

/** The front edge of a plate on the screen, from its left corner to its right one. */
export type Edge = readonly [x1: number, y1: number, x2: number, y2: number]

const MOST = 240
const NEAR = 24
const REST = 1.1
const PUSH = 0.05
const PUSH_NEAR = 0.42
const THICK = 0.006
const GRAVITY = 0.75
/** Canvas pixels for each pixel of the page. Blood has soft edges, so fewer are enough. */
const DETAIL = 0.45

const DROPS = `#version 300 es
in vec3 drop; uniform vec2 size; uniform float ratio; out float weight;
void main() {
	gl_Position = vec4(drop.xy / size * vec2(2, -2) + vec2(-1, 1), 0, 1);
	gl_PointSize = 48.0 * ratio * drop.z;
	weight = 1.0;
}`
const FIELD = `#version 300 es
precision highp float; in float weight; out vec4 color;
void main() {
	float d = max(0.0, 1.0 - length(gl_PointCoord * 2.0 - 1.0));
	color = vec4(d * d * 0.5 * weight);
}`
const FILL = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0, 1); }`
const WET = `#version 300 es
precision highp float; uniform sampler2D field; uniform vec2 pixel; out vec4 color;
float tall(vec2 at) { return sqrt(clamp(texture(field, at).r - 0.2, 0.0, 1.4)); }
void main() {
	vec2 at = gl_FragCoord.xy * pixel;
	float depth = texture(field, at).r;
	float cover = smoothstep(0.2, 0.27, depth);
	if (cover == 0.0) discard;
	vec2 step = pixel * 1.3;
	vec3 normal = normalize(vec3(tall(at - vec2(step.x, 0)) - tall(at + vec2(step.x, 0)), tall(at - vec2(0, step.y)) - tall(at + vec2(0, step.y)), 0.34));
	vec3 light = normalize(vec3(-0.45, 0.75, 0.6));
	float shine = pow(max(0.0, dot(reflect(-light, normal), vec3(0, 0, 1))), 26.0);
	vec3 blood = mix(vec3(0.27, 0.01, 0.04), vec3(0.8, 0.07, 0.15), max(0.0, dot(normal, light)) * 0.95);
	color = vec4(blood + vec3(1.0, 0.82, 0.8) * shine * 0.75, 1) * cover;
}`

function link(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
	const program = gl.createProgram()!
	for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
		const shader = gl.createShader(kind)!
		gl.shaderSource(shader, source)
		gl.compileShader(shader)
		gl.attachShader(program, shader)
	}
	gl.linkProgram(program)
	return program
}

/** `look` gives the front edges of the plates in place, from the lowest up. Past them there is only the void. */
export function createFluid(canvas: HTMLCanvasElement, look: () => Edge[]) {
	const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true })
	if (!gl) return
	const deep = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
	const drops = link(gl, DROPS, FIELD)
	const wet = link(gl, FILL, WET)
	const sizeAt = gl.getUniformLocation(drops, 'size')
	const ratioAt = gl.getUniformLocation(drops, 'ratio')
	const pixelAt = gl.getUniformLocation(wet, 'pixel')
	const buffer = gl.createBuffer()
	const sheet = gl.createVertexArray()
	const empty = gl.createVertexArray()
	const texture = gl.createTexture()
	const frame = gl.createFramebuffer()
	gl.bindVertexArray(sheet)
	gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
	const slot = gl.getAttribLocation(drops, 'drop')
	gl.enableVertexAttribArray(slot)
	gl.vertexAttribPointer(slot, 3, gl.FLOAT, false, 0, 0)

	const [x, y, vx, vy, ox, oy, big] = Array.from({ length: 7 }, () => new Float32Array(MOST)) as [Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array]
	const out = new Float32Array(MOST * 3)
	const chain = new Int16Array(MOST)
	let heads = new Int16Array(0)
	let count = 0
	let request = 0
	let [width, height] = [0, 0]
	/** Size of the drops: smaller on a small screen. Everything else is counted in this unit. */
	let zoom = 1
	/** Canvas pixels for each unit. */
	let unit = 1
	let [wide, tall] = [0, 0]

	/** The edges at the last hit, up to the plate that fell. The plates above it are still in the air. */
	let edges: Edge[] = []

	function watch(level: number) {
		edges = look().slice(0, level + 1).map(([x1, y1, x2, y2]) => [x1 / zoom, y1 / zoom, x2 / zoom, y2 / zoom])
	}

	function add(edge: Edge, power: number) {
		if (count === MOST) return
		const t = Math.random()
		x[count] = edge[0] + (edge[2] - edge[0]) * t + (Math.random() - 0.5) * 6
		y[count] = edge[1] + (edge[3] - edge[1]) * t + Math.random() * 4
		vx[count] = ((t - 0.5) * 9 + (Math.random() - 0.5) * 9) * power
		vy[count] = Math.random() * 2 - 5 * Math.random() ** 2 * power
		big[count] = 0.62 + Math.random() * 0.38
		count++
	}

	const on = (edge: Edge, at: number) => edge[1] + (edge[3] - edge[1]) * (at - edge[0]) / (edge[2] - edge[0] || 1)
	/** Some paths are smoother than others, and the blood runs down those in fingers. */
	const smooth = (at: number) => 0.5 + 0.5 * Math.sin(at * 0.051) * Math.sin(at * 0.023 + 1.7) + 0.24 * Math.sin(at * 0.13)

	function move() {
		const [top, base] = [edges.at(-1), edges[0]]
		for (let i = count - 1; i >= 0; i--) {
			// Out of the screen, a drop is gone for good and leaves its place to another.
			if (y[i]! > height + 30 || x[i]! < -40 || x[i]! > width + 40) {
				count--
				for (const list of [x, y, vx, vy, big]) list[i] = list[count]!
				continue
			}
			vy[i] = vy[i]! + GRAVITY
			if (top && base && x[i]! > top[0] && x[i]! < top[2] && y[i]! > on(top, x[i]!) && y[i]! < on(base, x[i]!)) {
				// Down the side of the stack it clings a little and spreads; past the last plate it falls.
				vy[i] = vy[i]! * (0.9 + 0.08 * Math.min(1, Math.max(0, smooth(x[i]!))))
				vx[i] = vx[i]! * 0.99
			}
		}

		// Double density relaxation (Clavet, Beaudoin and Poulin, 2005).
		const columns = Math.ceil((width + 200) / NEAR) + 2
		const rows = Math.ceil((height + 400) / NEAR) + 2
		if (heads.length !== columns * rows) heads = new Int16Array(columns * rows)
		heads.fill(-1)
		const cell = (i: number) => Math.min(columns - 1, Math.max(0, (x[i]! + 100) / NEAR | 0)) + Math.min(rows - 1, Math.max(0, (y[i]! + 300) / NEAR | 0)) * columns
		for (let i = 0; i < count; i++) {
			ox[i] = x[i]!
			oy[i] = y[i]!
			x[i] = x[i]! + vx[i]!
			y[i] = y[i]! + vy[i]!
		}
		for (let i = 0; i < count; i++) {
			const home = cell(i)
			chain[i] = heads[home]!
			heads[home] = i
		}
		const close: number[] = []
		for (let i = 0; i < count; i++) {
			const home = cell(i)
			let [density, tight] = [0, 0]
			close.length = 0
			for (let row = -1; row <= 1; row++) for (let column = -1; column <= 1; column++) {
				for (let j = heads[home + row * columns + column] ?? -1; j >= 0; j = chain[j]!) {
					if (j === i || close.length > 18) continue
					const far = Math.sqrt((x[j]! - x[i]!) ** 2 + (y[j]! - y[i]!) ** 2)
					if (far >= NEAR) continue
					const part = 1 - far / NEAR
					density += part * part
					tight += part * part * part
					close.push(j)
				}
			}
			const press = PUSH * (density - REST) * 4
			const pressNear = PUSH_NEAR * tight
			for (const j of close) {
				const [dx, dy] = [x[j]! - x[i]!, y[j]! - y[i]!]
				const far = Math.sqrt(dx * dx + dy * dy) || 0.01
				const part = Math.max(0, 1 - far / NEAR)
				const shift = Math.min(2.5, (press * part + pressNear * part * part) * 0.5) / far
				x[j] = x[j]! + dx * shift
				y[j] = y[j]! + dy * shift
				x[i] = x[i]! - dx * shift
				y[i] = y[i]! - dy * shift
				const [along, down] = [(vx[j]! - vx[i]!) * THICK * part, (vy[j]! - vy[i]!) * THICK * part]
				ox[i] = ox[i]! - along
				oy[i] = oy[i]! - down
				ox[j] = ox[j]! + along
				oy[j] = oy[j]! + down
			}
		}
		for (let i = 0; i < count; i++) {
			vx[i] = Math.max(-16, Math.min(16, x[i]! - ox[i]!))
			vy[i] = Math.max(-30, Math.min(30, y[i]! - oy[i]!))
		}
	}

	function paint() {
		const ratio = 0.5
		let [from, to, high, low] = [width, 0, height, 0]
		const [w, h] = [Math.ceil(canvas.width * ratio), Math.ceil(canvas.height * ratio)]
		for (let i = 0; i < count; i++) {
			out[i * 3] = x[i]!
			out[i * 3 + 1] = y[i]!
			out[i * 3 + 2] = big[i]!
			from = Math.min(from, x[i]!)
			to = Math.max(to, x[i]!)
			high = Math.min(high, y[i]!)
			low = Math.max(low, y[i]!)
		}
		gl!.bindTexture(gl!.TEXTURE_2D, texture)
		gl!.bindFramebuffer(gl!.FRAMEBUFFER, frame)
		gl!.viewport(0, 0, w, h)
		gl!.clearColor(0, 0, 0, 0)
		gl!.clear(gl!.COLOR_BUFFER_BIT)
		gl!.enable(gl!.BLEND)
		gl!.blendFunc(gl!.ONE, gl!.ONE)
		gl!.useProgram(drops)
		gl!.uniform2f(sizeAt, width, height)
		gl!.uniform1f(ratioAt, ratio * unit)
		gl!.bindVertexArray(sheet)
		gl!.bindBuffer(gl!.ARRAY_BUFFER, buffer)
		gl!.bufferData(gl!.ARRAY_BUFFER, out.subarray(0, count * 3), gl!.DYNAMIC_DRAW)
		gl!.drawArrays(gl!.POINTS, 0, count)
		gl!.bindFramebuffer(gl!.FRAMEBUFFER, null)
		gl!.viewport(0, 0, canvas.width, canvas.height)
		gl!.clear(gl!.COLOR_BUFFER_BIT)
		gl!.disable(gl!.BLEND)
		// Only the part of the canvas that has blood is worth shading.
		gl!.enable(gl!.SCISSOR_TEST)
		gl!.scissor(Math.max(0, (from - 30) * unit), Math.max(0, (height - low - 30) * unit), Math.max(0, (to - from + 60) * unit), Math.max(0, (low - high + 60) * unit))
		gl!.useProgram(wet)
		gl!.uniform2f(pixelAt, 1 / canvas.width, 1 / canvas.height)
		gl!.bindVertexArray(empty)
		gl!.drawArrays(gl!.TRIANGLES, 0, 3)
		gl!.disable(gl!.SCISSOR_TEST)
	}

	function resize() {
		wide = canvas.clientWidth
		tall = canvas.clientHeight
		canvas.width = Math.ceil(wide * DETAIL)
		canvas.height = Math.ceil(tall * DETAIL)
		zoom = Math.min(1, Math.max(0.36, wide / 1200))
		unit = zoom * DETAIL
		width = wide / zoom
		height = tall / zoom
		gl!.bindTexture(gl!.TEXTURE_2D, texture)
		const [w, h] = [Math.ceil(canvas.width / 2), Math.ceil(canvas.height / 2)]
		if (deep) gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA16F, w, h, 0, gl!.RGBA, gl!.HALF_FLOAT, null)
		else gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, w, h, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, null)
		for (const [key, value] of [[gl!.TEXTURE_MIN_FILTER, gl!.LINEAR], [gl!.TEXTURE_MAG_FILTER, gl!.LINEAR], [gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE], [gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE]] as const) gl!.texParameteri(gl!.TEXTURE_2D, key, value)
		gl!.bindFramebuffer(gl!.FRAMEBUFFER, frame)
		gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, texture, 0)
	}

	let before = 0
	function run(now: number) {
		request = 0
		// The same speed on every screen, at most two steps a frame.
		const steps = Math.min(2, Math.max(1, Math.round((now - before) / 16.7)))
		before = now
		for (let i = 0; i < steps; i++) move()
		paint()
		if (count) request = requestAnimationFrame(run)
	}

	return {
		/** The plate of this level has just hit the one under it: blood bursts once, from the line where they touch. */
		burst(level: number) {
			if (canvas.clientWidth !== wide || canvas.clientHeight !== tall) resize()
			watch(level)
			const [plate, under] = [edges[level], edges[level - 1]]
			if (!plate || !under) return
			const line = plate.map((value, i) => (value + under[i]!) / 2) as Edge
			const amount = Math.min(95, (line[2] - line[0]) * 0.095)
			for (let i = 0; i < amount; i++) add(line, 1)
			if (!request) request = requestAnimationFrame(run)
		},
		stop() {
			cancelAnimationFrame(request)
			request = 0
			gl.getExtension('WEBGL_lose_context')?.loseContext()
		},
	}
}
