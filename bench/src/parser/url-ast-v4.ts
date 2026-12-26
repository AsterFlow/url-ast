import { Analyze } from 'url-ast-v4'
import type { ParserAdapter } from '../utils/types.js'
import { TEMPLATE } from './template.js'

/** The last release of the first Rust engine (url-ast@4.1.3). */
export function createUrlAstV4Adapter(): ParserAdapter {
  const template = new Analyze(TEMPLATE)
  return {
    name: 'url-ast@4.1.3',
    request: (input) => {
      const request = new Analyze(input, template)
      return [request.getParams(), request.getSearchParams()]
    },
    parse: (input) => new Analyze(input).ast,
    params: (input) => new Analyze(input).getParams(),
    query: (input) => new Analyze(input).getSearchParams(),
    fragment: (input) => new Analyze(input).getFragment(),
    hostname: (input) => new Analyze(input).getHostname(),
    port: (input) => new Analyze(input).getPort(),
    protocol: (input) => new Analyze(input).getProtocol(),
    pathname: (input) => new Analyze(input).getPathname(),
  }
}
