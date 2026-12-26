import { Analyze } from '../../../dist/mjs/index.js'
import type { ParserAdapter } from '../utils/types.js'
import { TEMPLATE } from './template.js'

/**
 * The public API of this package, as an application uses it. `request` reads a URL with
 * a template compiled once; the other methods read a URL with `mode: 'url'`, and `params`
 * compiles a route template on each call.
 */
export function createUrlAstAdapter(): ParserAdapter {
  const template = new Analyze(TEMPLATE)
  return {
    name: 'url-ast',
    request: (input) => {
      const request = new Analyze(input, template)
      return [request.getParams(), request.getSearchParams()]
    },
    parse: (input) => new Analyze(input, { mode: 'url' }).ast.root,
    params: (input) => new Analyze(input).getParams(),
    query: (input) => new Analyze(input, { mode: 'url' }).getSearchParams(),
    fragment: (input) => new Analyze(input, { mode: 'url' }).getFragment(),
    hostname: (input) => new Analyze(input, { mode: 'url' }).getHostname(),
    port: (input) => new Analyze(input, { mode: 'url' }).getPort(),
    protocol: (input) => new Analyze(input, { mode: 'url' }).getProtocol(),
    pathname: (input) => new Analyze(input, { mode: 'url' }).getPathname(),
  }
}
