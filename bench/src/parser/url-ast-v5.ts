import { Analyze } from 'url-ast-v5'
import type { ParserAdapter } from '../utils/types.js'
import { TEMPLATE } from './template.js'

/** The release before the Blood engine (url-ast@5.0.0), called exactly like the current one. */
export function createUrlAstV5Adapter(): ParserAdapter {
  const template = new Analyze(TEMPLATE)
  return {
    name: 'url-ast@5.0.0',
    request: (input) => {
      const request = new Analyze(input, template)
      return [request.getParams(), request.getSearchParams()]
    },
    parse: (input) => new Analyze(input, { mode: 'url' }).ast,
    params: (input) => new Analyze(input).getParams(),
    query: (input) => new Analyze(input, { mode: 'url' }).getSearchParams(),
    fragment: (input) => new Analyze(input, { mode: 'url' }).getFragment(),
    hostname: (input) => new Analyze(input, { mode: 'url' }).getHostname(),
    port: (input) => new Analyze(input, { mode: 'url' }).getPort(),
    protocol: (input) => new Analyze(input, { mode: 'url' }).getProtocol(),
    pathname: (input) => new Analyze(input, { mode: 'url' }).getPathname(),
  }
}
