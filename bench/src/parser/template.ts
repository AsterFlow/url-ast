/** The route template of the request suites. Each adapter that knows templates reads it once. */
export const TEMPLATE = '/users/:id.number/posts/:slug?page.number=1&q'

type Query = Record<string, unknown>

function toNumber(text: unknown) {
  const value = Number(text)
  if (text === '' || Number.isNaN(value)) throw new TypeError(`not a number: ${String(text)}`)
  return value
}

/**
 * What an application writes to get the result of `TEMPLATE` from a library that has no
 * templates: name the segments, decode them, convert the numbers and fill in the default.
 */
export function readByHand(pathname: string, { page, q }: Query) {
  const segments = pathname.split('/')
  if (segments[2] === undefined || segments[4] === undefined || q === undefined || q === null) throw new TypeError('missing parameter')
  return [
    { id: toNumber(decodeURIComponent(segments[2])), slug: decodeURIComponent(segments[4]) },
    { page: page === undefined || page === null ? 1 : toNumber(page), q },
  ]
}

/** Cuts a URL without a fragment at the `?`, for libraries that read only the query. */
export function cutQuery(input: string): [pathname: string, query: string] {
  const mark = input.indexOf('?')
  return mark < 0 ? [input, ''] : [input.slice(0, mark), input.slice(mark + 1)]
}
