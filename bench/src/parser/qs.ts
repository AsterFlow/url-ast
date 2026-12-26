import qs from 'qs';
import type { ParserAdapter } from '../utils/types.js';
import { cutQuery, readByHand } from './template.js';

/**
 * Adapter for the `qs` library.
 * Only exposes query parsing — calls qs.parse directly on the raw input.
 */
export function createQsAdapter(): ParserAdapter {
  return {
    name: 'qs',
    request: (input) => {
      const [pathname, query] = cutQuery(input);
      return readByHand(pathname, qs.parse(query));
    },
    parse: (input) => qs.parse(input),
    query: (input) => qs.parse(input),
  };
}
