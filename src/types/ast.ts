/**
 * How an input is read.
 *
 * - `'template'`: a route template. `:id`, `[id.number]`, `[...slug]`, `*` and
 *   `?page.number=1` are declarations, and mistakes are reported in `errors`.
 * - `'url'`: a concrete URL, such as a request target. Only the URL delimiters have a
 *   meaning, every other character is text, and any input is accepted.
 */
export type ParseMode = 'template' | 'url'
