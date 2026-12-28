import type { Node } from "web-tree-sitter";
import type { CodeBlockDetail, SourceRange } from "./document.ts";
import type { CodeBlock } from "./block.ts";
import type { Typing } from "./type.ts";

export type Literal =
  | StringLiteral
  | NumberLiteral
  | BooleanLiteral
  | NullLiteral
  ;

export const LiteralExpression: unique symbol = Symbol();
export interface LiteralExpression {
  kind: typeof LiteralExpression;
  value: Literal;
  range: SourceRange | null;
}

export type Expression =
  | MissingExpression
  | LiteralExpression
  | StringTemplateExpression
  | IdentifierExpression
  | ArrayExpression
  | ObjectExpression
  | EvalExpression
  | IfExpression
  | FunctionCallExpression
  | GetMemberExpression
  | BinaryOperatorExpression
  | FunctionExpression
  ;

export const MissingExpression: unique symbol = Symbol();
export interface MissingExpression {
  kind: typeof MissingExpression;
  range: SourceRange | null;
}

export const createMissingExpression = (range: SourceRange | null): MissingExpression => ({ kind: MissingExpression, range});

export const IdentifierExpression: unique symbol = Symbol();
export interface IdentifierExpression {
  kind: typeof IdentifierExpression;
  name: string;
  range: SourceRange | null;
}

export type StringLiteral = string;
export type NumberLiteral = number;
export type BooleanLiteral = boolean;
export type NullLiteral = null;

export const ArrayExpression: unique symbol = Symbol();
export interface ArrayExpression {
  kind: typeof ArrayExpression;
  children: Expression[];
  range: SourceRange | null;
}

export const ObjectExpression: unique symbol = Symbol();
export interface ObjectExpression {
  kind: typeof ObjectExpression;
  properties: [StringLiteral | IdentifierExpression, Expression][];
  range: SourceRange | null;
}

export const StringTemplateExpression: unique symbol = Symbol();
export interface StringTemplateExpression {
  kind: typeof StringTemplateExpression;
  chunks: Expression[];
  range: SourceRange | null;
}

export const EvalExpression: unique symbol = Symbol();
export interface EvalExpression {
  kind: typeof EvalExpression;
  body: CodeBlockDetail;
  range: SourceRange | null;
}

export const IfExpression: unique symbol = Symbol();
export interface IfExpression {
  kind: typeof IfExpression;
  body: Expression;
  else: Expression | null;
  range: SourceRange | null;
}

export const FunctionCallExpression: unique symbol = Symbol();
export interface FunctionCallExpression {
  kind: typeof FunctionCallExpression;
  target: Expression;
  params: Expression[];
  range: SourceRange | null;
}

export const GetMemberExpression: unique symbol = Symbol();
export interface GetMemberExpression {
  kind: typeof GetMemberExpression;
  target: Expression;
  member: Expression;
  range: SourceRange | null;
}

export type BinaryOperatorKind =
  | "!="
  | "%"
  | "&&"
  | "*"
  | "+"
  | "-"
  | "/"
  | "<"
  | "<="
  | "=="
  | ">"
  | ">="
  | "^"
  | "||"
  ;

export const BinaryOperatorExpression: unique symbol = Symbol();
export interface BinaryOperatorExpression {
  kind: typeof BinaryOperatorExpression;
  symbol: BinaryOperatorKind;
  left: Expression;
  right: Expression;
  range: SourceRange | null;
}

export const FunctionExpression: unique symbol = Symbol();
export interface FunctionExpression {
  kind: typeof FunctionExpression;
  params: [ IdentifierExpression, Typing | null ][];
  body: CodeBlock;
  returnType:Expression | null;
  range: SourceRange | null;
}
