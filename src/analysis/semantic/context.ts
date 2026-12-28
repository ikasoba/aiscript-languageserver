import type { Point, Range } from "web-tree-sitter";
import type { Expression } from "../ast/expr.ts";
import type { Type } from "../../semantics/type.ts";
import type { Commentable, SourceRange } from "../ast/document.ts";

export interface InferencedBlock {
  namespaces: InferencedNamespace[];
  variables: Map<string, VariableDeclaration>;
  returnTypes: [Type, SourceRange | null][];
  declaredAt: SourceRange;
}

export interface InferencedNamespace extends InferencedBlock {
  name: string;
}

export interface VariableDeclaration extends Commentable {
  name: string;
  typeof: Type;
  isReadonly: boolean;
  declaredAt: SourceRange;
}
