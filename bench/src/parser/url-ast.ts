import { Analyze } from '../../../src'
import type { ParserAdapter } from '../utils/types.js'

/**
 * The public API of this package, as an application uses it: each call crosses into
 * the Rust/WASM engine and decodes the answer into JS values. URLs are read with
 * `mode: 'url'`; `params` reads a route template.
 */
export function createUrlAstAdapter(): ParserAdapter {
  return {
    name: 'url-ast',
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
