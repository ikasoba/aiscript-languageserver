import type { CodeBlock } from "./block.ts";
import type { SourceRange } from "./document.ts";
import type { Expression, IdentifierExpression } from "./expr.ts";

export type Typing =
  | TypeName
  ;

export const TypeName: unique symbol = Symbol();
export interface TypeName {
  kind: typeof TypeName;
  id: IdentifierExpression;
  generics: Typing[];
  range: SourceRange | null;
}
