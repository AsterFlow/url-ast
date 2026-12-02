/**
 * Checks an argument that plain JavaScript may get wrong: a `URL`, a number or `undefined`.
 *
 * @throws {TypeError} When `input` is not a string.
 */
export function assertInput(input: unknown): asserts input is string {
  if (typeof input === 'string') return
  const hint = input instanceof URL ? '; use url.href' : ''
  throw new TypeError(`url-ast: the input must be a string, not ${describe(input)}${hint}`)
}

/**
 * Whether `value` is a template. It may come from another copy of the package (ESM next to CommonJS),
 * where `instanceof` is false.
 */
export function isTemplate(value: unknown): value is { input: string } {
  return typeof value === 'object' && value !== null && typeof (value as { input?: unknown }).input === 'string'
}

/** @throws {TypeError} When `value` is not an `Analyze`. */
export function assertTemplate(value: unknown): void {
  if (isTemplate(value)) return
  const hint = typeof value === 'string' ? '; use new Analyze(template)' : ''
  throw new TypeError(`url-ast: the template must be an Analyze, not ${describe(value)}${hint}`)
}

function describe(value: unknown): string {
  if (value === null || value === undefined) return String(value)
  return typeof value === 'object' ? `an instance of ${value.constructor?.name ?? 'Object'}` : `a ${typeof value}`
}
