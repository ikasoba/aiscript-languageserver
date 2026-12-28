import type { CodeBlock } from "./block.ts";
import type { SourceRange } from "./document.ts";
import type { Expression, IdentifierExpression } from "./expr.ts";

export type Statement =
  | VariableDeclarationStatement
  | VariableAssignStatement
  | ForStatement
  | EachStatement
  | LoopStatement
  | BreakStatement
  | ContinueStatement
  | ReturnStatement
  ;

export const VariableDeclarationStatement: unique symbol = Symbol();
export interface VariableDeclarationStatement {
  kind: typeof VariableDeclarationStatement;
  isReadonly: boolean;
  id: IdentifierExpression;
  expr: Expression;
  range: SourceRange | null;
}

export const VariableAssignStatement: unique symbol = Symbol();
export interface VariableAssignStatement {
  kind: typeof VariableAssignStatement;
  id: IdentifierExpression;
  expr: Expression;
  range: SourceRange | null;
}

export const ForStatement: unique symbol = Symbol();
export interface ForStatement {
  kind: typeof ForStatement;
  count: Expression;
  id: IdentifierExpression | null;
  body: CodeBlock;
  range: SourceRange | null;
}

export const EachStatement: unique symbol = Symbol();
export interface EachStatement {
  kind: typeof EachStatement;
  target: Expression;
  id: IdentifierExpression;
  body: CodeBlock;
  range: SourceRange | null;
}

export const LoopStatement: unique symbol = Symbol();
export interface LoopStatement {
  kind: typeof LoopStatement;
  condition: Expression;
  body: CodeBlock;
  range: SourceRange | null;
}

export const BreakStatement: unique symbol = Symbol();
export interface BreakStatement {
  kind: typeof BreakStatement;
  range: SourceRange | null;
}

export const ContinueStatement: unique symbol = Symbol();
export interface ContinueStatement {
  kind: typeof ContinueStatement;
  range: SourceRange | null;
}

export const ReturnStatement: unique symbol = Symbol();
export interface ReturnStatement {
  kind: typeof ReturnStatement;
  expr: Expression;
  range: SourceRange | null;
}
