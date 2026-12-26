/** The outline of a red blood cell: thin in the middle and thick near the rim (Evans and Fung, 1972). */
const [THIN, WIDE, FLAT] = [0.207, 2.003, -1.123]

/** The outline at `a`, from the middle of the top (0) over the rim to the middle of the bottom (PI). */
function outline(a: number) {
	const [s, c] = [Math.sin(a), Math.cos(a)]
	const thick = 0.5 * (THIN + WIDE * s ** 2 + FLAT * s ** 4)
	const slope = -s * thick + c * c * (WIDE * s + 2 * FLAT * s ** 3)
	const long = Math.hypot(c, slope)
	return { reach: s, height: c * thick, out: -slope / long, up: c / long }
}

/** `count` circles around the cell, at even distances along its outline, for a line of text each. */
export function cellLines(count: number) {
	const fine = Array.from({ length: 600 }, (_, index) => outline(0.3 + index / 599 * (Math.PI - 0.6)))
	const lengths = [0]
	for (let i = 1; i < fine.length; i++) lengths.push(lengths[i - 1]! + Math.hypot(fine[i]!.reach - fine[i - 1]!.reach, fine[i]!.height - fine[i - 1]!.height))
	return Array.from({ length: count }, (_, line) => fine[Math.max(0, lengths.findIndex((length) => length >= lengths.at(-1)! * line / (count - 1) - 1e-9))]!)
}
