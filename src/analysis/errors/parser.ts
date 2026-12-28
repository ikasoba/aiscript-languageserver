import type { Node } from "web-tree-sitter";

export class ParserError extends Error {
  public readonly detail: ParserErrorDetail;

  constructor(detail: ParserErrorDetail) {
    super();

    this.detail = detail;
  }
};

export type ParserErrorDetail =
  | UnexpectedNodeErrorDetail
  | InvalidSyntaxErrorDetail
  | MissingNodeErrorDetail
  | InvalidNamespaceIdentifierDetail
  ;

export type ParserErrorKind = ParserErrorDetail["kind"];

export const UnexpectedNodeErrorDetail: unique symbol = Symbol("Unexpected Node");
export const InvalidSyntaxErrorDetail: unique symbol = Symbol("Invalid Syntax");
export const MissingNodeErrorDetail: unique symbol = Symbol("Missing Node");
export const InvalidNamespaceIdentifierDetail: unique symbol = Symbol("invalid-namespace-identifier");

export const ParserErrorKind = {
  UnexpectedNodeErrorDetail,
  InvalidSyntaxErrorDetail
} as const;

export interface UnexpectedNodeErrorDetail {
  kind: typeof UnexpectedNodeErrorDetail;
  node?: Node;
  expected?: string;
}

export interface InvalidSyntaxErrorDetail {
  kind: typeof InvalidSyntaxErrorDetail;
  node?: Node;
}

export interface MissingNodeErrorDetail {
  kind: typeof MissingNodeErrorDetail;
  expected?: string;
  node?: Node;
}

export interface InvalidNamespaceIdentifierDetail {
  kind: typeof InvalidNamespaceIdentifierDetail;
  node?: Node;
}
