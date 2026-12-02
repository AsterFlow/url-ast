import { AnsiColor, colorize } from '../utils/colors'

/**
 * A mistake in a template, listed in `errors`, or a value refused by `getParams()` and
 * `getSearchParams()`, which throw it.
 *
 * `message` is one line of plain text without the URL, so it can be logged or sent in a response.
 *
 * @example
 * ```ts
 * import { Analyze, ErrorLog } from 'url-ast'
 *
 * try {
 *   new Analyze('/users/abc', new Analyze('/users/:id.number')).getParams()
 * } catch (error) {
 *   if (!(error instanceof ErrorLog)) throw error
 *   console.log(error.code, error.param) // E_CAST_NUMBER id
 * }
 * ```
 */
export class ErrorLog extends Error {
  /** Own and enumerable, unlike in `Error`, so that `JSON.stringify` keeps it. */
  override readonly message: string

  /**
   * @param code - Stable code, such as `E_CAST_NUMBER`.
   * @param message - What is wrong.
   * @param start - Index of the first character of the input it refers to.
   * @param end - Index after the last one.
   * @param param - Name of the parameter, when a value was refused.
   */
  constructor(
    public readonly code: string,
    message: string,
    public readonly start: number,
    public readonly end: number,
    public readonly param?: string
  ) {
    super(message)
    this.message = message
  }

  /**
   * The error as text.
   *
   * @param input - The input it refers to. With it, the text is colored and points at the place, for a terminal.
   */
  override toString(input?: string): string {
    if (input === undefined) return `ErrorLog [${this.code}]: ${this.message}`
    return colorize((
      `Error [${this.code}] at col ${this.start}: ${this.message}\n` +
      `${input}\n` +
      `${' '.repeat(this.start)}${'^'.repeat(Math.max(1, this.end - this.start))}`
    ), AnsiColor.Red)
  }
}

Object.defineProperty(ErrorLog.prototype, 'name', { value: 'ErrorLog', configurable: true, writable: true })
