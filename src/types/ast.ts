import type { AllDelimiters, InternalExpression, OriginExpression, ContentTypes, ParameterDelimiters } from './node'
import type { Node } from '../controllers/Node'

export type DisplayRow = {
  idx: string
  symbol: string
  expr: string
  type: string
  optional: string
  start: string
  end: string
}

/**
 * How an input is read.
 *
 * - `'template'`: a route template. `:id`, `[id.number]`, `[...slug]`, `*` and
 *   `?page.number=1` are declarations, and mistakes are reported in `errors`.
 * - `'url'`: a concrete URL, such as a request target. Only the URL delimiters have a
 *   meaning, every other character is text, and any input is accepted.
 */
export type ParseMode = 'template' | 'url'

/** Options of `parse()` and `new AST()`. */
export type ASTOptionalOptions = {
  /** How `input` is read. Default: `'template'`. */
  mode?: ParseMode
  /** Nodes that were already parsed: `input` is not parsed again. */
  nodes?: Node[]
  /** Overrides the flag derived from `nodes`. */
  isDynamic?: boolean
}

export type SourceLocation = {
  line: number
  column: number
}

export type NodeLocation = {
  start: SourceLocation
  end: SourceLocation
}

export interface BaseNode<NodeType extends OriginExpression | InternalExpression | AllDelimiters> {
  type: NodeType
  value: string
  loc: NodeLocation
  optional: boolean
}

export type ProtocolNode = BaseNode<OriginExpression.Protocol>
export type SeparatorNode = BaseNode<OriginExpression.Separator>
export type HostNode = BaseNode<OriginExpression.Hostname>
export type PortNode = BaseNode<OriginExpression.Port>

export interface PathExpressionNode extends BaseNode<InternalExpression.Path> {
  body: PathSegmentNode[]
}
export type PathSegmentNode = BaseNode<InternalExpression.Path>

export interface QueryExpressionNode extends BaseNode<ParameterDelimiters.Query> {
  body: QueryParameterNode[]
}
export interface QueryParameterNode extends BaseNode<InternalExpression.Parameter> {
  parameterType: ContentTypes
}

export type CatchAllSegmentNode = BaseNode<InternalExpression.Dynamic>

export type ASTNode =
  | ProtocolNode
  | SeparatorNode
  | HostNode
  | PortNode
  | PathExpressionNode
  | PathSegmentNode
  | QueryExpressionNode
  | QueryParameterNode
  | CatchAllSegmentNode

export type NodeJSON = {
  id: number
  kind: number | string
  value: string
  type?: number | string
  optional?: boolean
  body?: NodeJSON[]
  loc: NodeLocation
}

export type ASTOriginJSON = {
  type: 'OriginExpression'
  value: string
  loc: NodeLocation
  protocol?: NodeJSON
  hostname?: NodeJSON
  port?: NodeJSON
}

export type ASTPathJSON = {
  type: 'PathExpression'
  value: string
  loc: NodeLocation
  body: NodeJSON[]
}

export type ASTQueryJSON = {
  type: 'QueryExpression'
  value: string
  loc: NodeLocation
  body: NodeJSON[]
}

export type ASTFragmentJSON = {
  type: 'FragmentExpression'
  value: string
  loc: NodeLocation
  body: NodeJSON[]
}

export type ASTJSON = {
  type: 'URLDeclaration'
  input: string
  origin?: ASTOriginJSON
  path?: ASTPathJSON
  query?: ASTQueryJSON
  fragment?: ASTFragmentJSON
}
