import { onMounted } from 'vue'
import { useEngine } from './engine'
import { evaluate } from './evaluate'
import { connect } from './links'

/** Reads addresses with the library of the page; `undefined` until its engine starts. */
export function useReader() {
	const { engine, start } = useEngine()
	onMounted(start)
	return (template: string, url: string) => {
		if (!engine.value) return
		const reading = evaluate(engine.value, template, url)
		return { links: connect(reading, template), mistake: reading.mistakes[0] }
	}
}
