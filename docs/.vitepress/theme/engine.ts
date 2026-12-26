import { ref, shallowRef } from 'vue'
import type { Engine } from './evaluate'

const engine = shallowRef<Engine>()
const failure = ref('')

async function start() {
	if (engine.value) return
	failure.value = ''
	try {
		const module = await import('url-ast')
		await module.initWasm()
		engine.value = module
	} catch (error) {
		failure.value = error instanceof Error ? error.message : String(error)
	}
}

/** The engine of the page, shared by every board. */
export const useEngine = () => ({ engine, failure, start })
