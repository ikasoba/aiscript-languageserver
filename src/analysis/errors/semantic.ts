import type { Type } from "../../semantics/type.ts";
import type { SourceRange } from "../ast/document.ts";

export class SemanticError extends Error {
  public readonly detail: SemanticErrorDetail;

  constructor(detail: SemanticErrorDetail) {
    super();

    this.detail = detail;
  }
};

export type SemanticErrorDetail =
  | ExpressionRequiredErrorDetail
  | MutableVariableDeclarationNotAllowedDetail
  | NotAssignableTypeDetail
  | VariableNotExistsDetail
  | TypeNotExistsDetail
  | VariableAlreadyExistsDetail
  | UnexpectedTypeDetail
  ;

export interface ExpressionRequiredErrorDetail {
  kind: "expr-required";
  range: SourceRange;
}

export interface MutableVariableDeclarationNotAllowedDetail {
  kind: "mutable-variable-not-allowed";
  range: SourceRange;
}

export interface NotAssignableTypeDetail {
  kind: "not-assignable-type";
  dst: Type | null;
  src: Type | null;
  range: SourceRange;
}

export interface VariableNotExistsDetail {
  kind: "variable-not-exists";
  name: string[];
  range: SourceRange;
}

export interface TypeNotExistsDetail {
  kind: "type-not-exists";
  name: string[];
  range: SourceRange;
}

export interface VariableAlreadyExistsDetail {
  kind: "variable-already-exists";
  name: string[];
  range: SourceRange;
}

export interface UnexpectedTypeDetail {
  kind: "unexpected-type";
  expected: string | Type;
  actual: Type | null;
  range: SourceRange;
}
