import urlParse from 'url-parse';
import type { ParserAdapter } from '../utils/types.js';
import { readByHand } from './template.js';

/**
 * Adapter for the `url-parse` library.
 * Each method calls url-parse directly — no post-processing.
 */
export function createUrlParseAdapter(): ParserAdapter {
  return {
    name: 'url-parse',
    request: (input) => {
      const { pathname, query } = urlParse(input, true);
      return readByHand(pathname, query);
    },
    parse: (input) => urlParse(input, true),
    query: (input) => urlParse(input, true).query,
    fragment: (input) => urlParse(input).hash,
    hostname: (input) => urlParse(input).hostname,
    port: (input) => urlParse(input).port,
    protocol: (input) => urlParse(input).protocol,
    pathname: (input) => urlParse(input).pathname,
  };
}
