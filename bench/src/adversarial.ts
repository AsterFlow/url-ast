/**
 * Worst time of one full read of a 16 KB hostile input (the default header limit of
 * Node), per repeated unit. The cost must stay linear: no unit may stand out.
 *
 * bun bench/src/adversarial.ts
 */
import { Analyze } from '../../src'

const SIZE = 16 * 1024
const template = new Analyze('/users/:~id/[...rest]?page.number=1&~q')
/** Many cheap pairs and one escape at the end: the escape must not make each pair rescan the input. */
const endings = ['', '%41', '%']
const units = ['a', '?', ':', '#', '[', ']', '~', '/', '&', ';', '=', '.', '*', '%', '[[', '[a]', '[a].', '/:a', '/[a]', '&a=b', 'a&', '.x[', '%41', 'é']

function read(run: () => void): number {
  let best = Infinity
  for (let round = 0; round < 5; round++) {
    const start = Bun.nanoseconds()
    run()
    best = Math.min(best, Bun.nanoseconds() - start)
  }
  return best / 1e6
}

console.log('unit    request (ms)  template (ms)')
for (const unit of units) {
  const worst = { request: 0, template: 0 }
  for (const prefix of ['/users/', '/users/1?', '/users/1?a=', '/[', '/:a']) {
    for (const ending of endings) {
      const input = (prefix + unit.repeat(SIZE)).slice(0, SIZE - ending.length) + ending
      worst.request = Math.max(worst.request, read(() => {
        const request = new Analyze(input, template)
        request.getParams()
        request.getSearchParams()
        void request.ast.root
        new Analyze(input, { mode: 'url' }).getSearchParams()
      }))
      worst.template = Math.max(worst.template, read(() => {
        const analyzer = new Analyze(input)
        analyzer.getParams()
        analyzer.getSearchParams()
        analyzer.getPathname()
        void analyzer.ast.root
      }))
    }
  }
  console.log(unit.padEnd(8), worst.request.toFixed(2).padStart(8), worst.template.toFixed(2).padStart(14))
}
