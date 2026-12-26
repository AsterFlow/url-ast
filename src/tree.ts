import type { Records } from './types/engine'

/** Fields of every node. `input.slice(start, end)` is the text of the node. */
export interface BaseNode {
  readonly type: string
  /** Index of the first character, from 0, in UTF-16 units. */
  readonly start: number
  /** Index after the last character. */
  readonly end: number
}

/** A text. `value` has the percent-encoding decoded; `raw` is the text as written. */
export interface LiteralNode extends BaseNode {
  readonly type: 'Literal'
  readonly value: string
  readonly raw: string
}

/** A piece that the grammar refuses. The reason is in `errors`. */
export interface InvalidNode extends BaseNode {
  readonly type: 'Invalid'
  readonly raw: string
}

export type TypeName = 'string' | 'number' | 'boolean' | 'array' | 'enum'

/** The type after the `.`: `number`, `enum[a,b]`. */
export interface TypeAnnotationNode extends BaseNode {
  readonly type: 'TypeAnnotation'
  readonly name: TypeName
  /** The values of `enum[...]`. `null` without a list, or with a list on another type, which is an error. `[]` in `enum[]` and `enum[,]`. */
  readonly members: readonly LiteralNode[] | null
}

/** A declaration of a template: `:id.number=1`, `[id]`, `[...slug]` or, in the query, `~tab=posts`. */
export interface ParameterNode extends BaseNode {
  readonly type: 'Parameter'
  /** Decoded name. `''` when the name is missing, which is an error. */
  readonly name: string
  readonly optional: boolean
  /** `true` in `[...slug]` and `[[...slug]]`. */
  readonly catchAll: boolean
  readonly typeAnnotation: TypeAnnotationNode | InvalidNode | null
  readonly default: LiteralNode | null
}

/** The `*` of the path. */
export interface WildcardNode extends BaseNode {
  readonly type: 'Wildcard'
}

/** The text between two slashes. `parts` is empty in `//` and in `/~`. */
export interface PathSegmentNode<Part extends PartNode = PartNode> extends BaseNode {
  readonly type: 'PathSegment'
  readonly parts: readonly Part[]
}

export interface PathNode<Part extends PartNode = PartNode> extends BaseNode {
  readonly type: 'Path'
  readonly segments: readonly PathSegmentNode<Part>[]
}

/** A pair in the query of a URL: `tab=posts`. */
export interface QueryPairNode extends BaseNode {
  readonly type: 'QueryPair'
  /** Decoded name. */
  readonly name: string
  /** `null` without `=`; an empty text in `tab=`. */
  readonly value: LiteralNode | null
}

export interface QueryNode<Item extends ItemNode = ItemNode> extends BaseNode {
  readonly type: 'Query'
  readonly parameters: readonly Item[]
}

/** The text between `://` and the path, or the host at the start of an input that does not start with `/`. */
export interface AuthorityNode extends BaseNode {
  readonly type: 'Authority'
  /** Holds the password when the URL has one, so do not log it. */
  readonly userinfo: LiteralNode | null
  readonly host: LiteralNode
  readonly port: LiteralNode | null
}

interface RootNode<Part extends PartNode, Item extends ItemNode> extends BaseNode {
  /** The whole text. */
  readonly raw: string
  readonly scheme: LiteralNode | null
  readonly authority: AuthorityNode | null
  readonly path: PathNode<Part>
  readonly query: QueryNode<Item> | null
  readonly fragment: LiteralNode | null
}

/** Root of a route template. */
export interface UrlTemplateNode extends RootNode<PartNode, ParameterNode> {
  readonly type: 'UrlTemplate'
}

/** Root of a URL, where `:`, `[`, `~` and `*` are plain text. */
export interface UrlNode extends RootNode<LiteralNode, QueryPairNode> {
  readonly type: 'Url'
}

export type PartNode = LiteralNode | ParameterNode | WildcardNode | InvalidNode
export type ItemNode = ParameterNode | QueryPairNode

/** Every node. `type` tells which one it is. */
export type ASTNode =
  | UrlTemplateNode
  | UrlNode
  | AuthorityNode
  | PathNode
  | PathSegmentNode
  | QueryNode
  | QueryPairNode
  | ParameterNode
  | WildcardNode
  | TypeAnnotationNode
  | LiteralNode
  | InvalidNode

/** The node of a `type`: `NodeOf<'Parameter'>`. */
export type NodeOf<Type extends ASTNode['type']> = Extract<ASTNode, { type: Type }>

/** The fields of each node that hold other nodes, in text order. */
export const visitorKeys = {
  UrlTemplate: ['scheme', 'authority', 'path', 'query', 'fragment'],
  Url: ['scheme', 'authority', 'path', 'query', 'fragment'],
  Authority: ['userinfo', 'host', 'port'],
  Path: ['segments'],
  PathSegment: ['parts'],
  Query: ['parameters'],
  QueryPair: ['value'],
  Parameter: ['typeAnnotation', 'default'],
  TypeAnnotation: ['members'],
  Wildcard: [],
  Literal: [],
  Invalid: [],
} as const satisfies { [Node in ASTNode as Node['type']]: readonly (keyof Node)[] }

/** Visits `node`, such as `template.ast.root`, and everything inside it, in text order. When `enter` returns `false`, the children of that node are skipped. */
export function walk(node: ASTNode, enter: (node: ASTNode, parent?: ASTNode) => boolean | void, parent?: ASTNode): void {
  const keys = visitorKeys[node.type]
  if (keys === undefined) throw new TypeError('url-ast: walk() takes a node; pass `ast.root`')
  if (enter(node, parent) === false) return
  const fields = node as unknown as Record<string, ASTNode | readonly ASTNode[] | null>
  for (const key of keys) {
    for (const child of [fields[key] ?? []].flat() as ASTNode[]) walk(child, enter, node)
  }
}

/** Categories of `engine/syntax.blood`. A `Name` is no node: its text is a field of its parent. */
const Category = {
  Literal: 3, Invalid: 4, Authority: 8, Scheme: 9, UserInfo: 10, Host: 11, Port: 12, Path: 16, PathSegment: 17, Wildcard: 18,
  Parameter: 24, Name: 25, TypeAnnotation: 26, Default: 28, Query: 32, QueryPair: 33, Key: 34, Value: 35, Fragment: 40,
} as const

/** Value types of `engine/syntax.blood`. */
const typeNames: Record<number, TypeName> = { 1: 'string', 4: 'number', 8: 'boolean', 12: 'array', 13: 'enum' }

/** Flags of a record. On a type, the first one tells that it has a list of members, even an empty one. */
const Flag = { Optional: 1, Listed: 1, CatchAll: 2, Coded: 4 } as const
const RECORD_WORDS = 4

/** Fields of a node while it is built. */
type Draft<Node> = { -readonly [Key in keyof Node]: Node[Key] }

/**
 * Builds the tree from the records of the engine, which come in text order. `decode` resolves the escapes of a text, and must
 * leave the records as they are.
 */
export function buildRoot(
  { words: records, from, to }: Records,
  input: string,
  type: 'UrlTemplate' | 'Url',
  decode: (text: string) => string
): UrlTemplateNode | UrlNode {
  const isWellFormed = input.isWellFormed()
  let at = from

  /** The text of a record, without its escapes. */
  const text = (record: number, raw: string) => {
    if (((records[record]! >> 16) & Flag.Coded) !== 0) return decode(raw)
    return isWellFormed ? raw : raw.toWellFormed()
  }

  const literal = (): LiteralNode => {
    const start = records[at + 1]!
    const end = records[at + 2]!
    const raw = input.slice(start, end)
    const node: LiteralNode = { type: 'Literal', start, end, value: text(at, raw), raw }
    at += RECORD_WORDS
    return node
  }

  const name = (): string => {
    const value = text(at, input.slice(records[at + 1], records[at + 2]))
    at += RECORD_WORDS
    return value
  }

  const list = <Node>(count: number, next: () => Node): Node[] => {
    const nodes: Node[] = []
    for (let index = 0; index < count; index++) nodes.push(next())
    return nodes
  }

  const authority = (start: number, end: number, count: number): AuthorityNode => {
    const node: Draft<AuthorityNode> = { type: 'Authority', start, end, userinfo: null, host: null as unknown as LiteralNode, port: null }
    for (let index = 0; index < count; index++) {
      const category = records[at]! & 255
      if (category === Category.UserInfo) node.userinfo = literal()
      else if (category === Category.Host) node.host = literal()
      else node.port = literal()
    }
    return node
  }

  const annotation = (): TypeAnnotationNode | InvalidNode => {
    const head = records[at]!
    const start = records[at + 1]!
    const end = records[at + 2]!
    const count = records[at + 3]!
    at += RECORD_WORDS
    if ((head & 255) === Category.Invalid) return { type: 'Invalid', start, end, raw: input.slice(start, end) }
    const members = list(count, literal)
    return { type: 'TypeAnnotation', start, end, name: typeNames[(head >> 8) & 255]!, members: ((head >> 16) & Flag.Listed) !== 0 ? members : null }
  }

  const part = (): PartNode => {
    const head = records[at]!
    if ((head & 255) === Category.Literal) return literal()
    const start = records[at + 1]!
    const end = records[at + 2]!
    const count = records[at + 3]!
    at += RECORD_WORDS
    if ((head & 255) === Category.Wildcard) return { type: 'Wildcard', start, end }
    if ((head & 255) === Category.Invalid) return { type: 'Invalid', start, end, raw: input.slice(start, end) }
    const flags = head >> 16
    const optional = (flags & Flag.Optional) !== 0
    const catchAll = (flags & Flag.CatchAll) !== 0
    const node: Draft<ParameterNode> = { type: 'Parameter', start, end, name: '', optional, catchAll, typeAnnotation: null, default: null }
    for (let index = 0; index < count; index++) {
      const category = records[at]! & 255
      if (category === Category.Name) node.name = name()
      else if (category === Category.Default) node.default = literal()
      else node.typeAnnotation = annotation()
    }
    return node
  }

  const item = (): ItemNode => {
    if ((records[at]! & 255) !== Category.QueryPair) return part() as ParameterNode
    const node: Draft<QueryPairNode> = { type: 'QueryPair', start: records[at + 1]!, end: records[at + 2]!, name: '', value: null }
    const count = records[at + 3]!
    at += RECORD_WORDS
    for (let index = 0; index < count; index++) {
      if ((records[at]! & 255) === Category.Key) node.name = name()
      else node.value = literal()
    }
    return node
  }

  const segment = (): PathSegmentNode => {
    const start = records[at + 1]!
    const end = records[at + 2]!
    const count = records[at + 3]!
    at += RECORD_WORDS
    return { type: 'PathSegment', start, end, parts: list(count, part) }
  }

  const root: Draft<RootNode<PartNode, ItemNode>> & { type: 'UrlTemplate' | 'Url' } = {
    type, start: 0, end: input.length, raw: input,
    scheme: null, authority: null, path: { type: 'Path', start: 0, end: 0, segments: [] }, query: null, fragment: null,
  }
  while (at < to) {
    const category = records[at]! & 255
    if (category === Category.Scheme) root.scheme = literal()
    else if (category === Category.Fragment) root.fragment = literal()
    else {
      const start = records[at + 1]!
      const end = records[at + 2]!
      const count = records[at + 3]!
      at += RECORD_WORDS
      if (category === Category.Authority) root.authority = authority(start, end, count)
      else if (category === Category.Path) root.path = { type: 'Path', start, end, segments: list(count, segment) }
      else root.query = { type: 'Query', start, end, parameters: list(count, item) }
    }
  }
  return root as UrlTemplateNode | UrlNode
}
