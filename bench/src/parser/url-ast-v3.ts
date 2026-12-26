import { AST, Analyze } from 'url-ast-v3';
import type { ParserAdapter } from '../utils/types.js';
import { TEMPLATE } from './template.js';

/**
 * The original pure-TypeScript engine (url-ast@3.0.1), the last release without
 * WebAssembly. Each call constructs a fresh instance and runs the analysis in JS,
 * materializing Node objects on the hot path.
 */
export function createUrlAstV3Adapter(): ParserAdapter {
  const template = new Analyze(TEMPLATE);
  return {
    name: 'url-ast@3.0.1 (ts)',
    request: (input) => {
      const request = new Analyze(input, template);
      return [request.getParams(), request.getSearchParams()];
    },
    parse: (input) => new AST(input),
    params: (input) => new Analyze(input).getParams(),
    query: (input) => new Analyze(input).getSearchParams(),
    fragment: (input) => new Analyze(input).getFragment(),
    hostname: (input) => new Analyze(input).getHostname(),
    port: (input) => new Analyze(input).getPort(),
    protocol: (input) => new Analyze(input).getProtocol(),
    pathname: (input) => new Analyze(input).getPathname(),
  };
}
