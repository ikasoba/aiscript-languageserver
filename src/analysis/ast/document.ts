import type { Node, Point, Range } from "web-tree-sitter";
import * as views from "@aiscript-dev/tree-sitter-aiscript/views";
import type { Expression } from "./expr.ts";
import type { Typing } from "./type.ts";

export interface SourceRange {
  uri: string;
  range: Range;
}

export const comparePosition = (a: Point, b: Point): number => {
  if (a.row < b.row) return -1;
  if (a.row > b.row) return 1;
  if (a.column < b.column) return -1;
  if (a.column > b.column) return 1;

  return 0;
}

export const makeSourceRange = (uri: string, node: Range): SourceRange => ({
  uri,
  range: {
    startIndex: node.startIndex,
    startPosition: node.startPosition,
    endIndex: node.endIndex,
    endPosition: node.endPosition
  }
})

export type TopLevelCode =
  | [kind: "code", node: Expression[]]
  | [kind: "metadata", i: number]
  | [kind: "namespace", i: number]
  | [kind: "variable", i: number]
  ;

export interface ScriptDocument extends CodeBlockDetail {
  uri: string;
}

export interface CodeBlockDetail {
  codes: TopLevelCode[];
  metadatas: views.NodeView_metadata[];
  namespaces: NamespaceDeclaration[];
  variables: VariableDeclration[];
  range: SourceRange;
}

export type Comment =
  | { type: "text"; value: string; }
  | { type: "annotation"; name: string; value: string; }
  ;

export interface Commentable {
  comments: Comment[] | null;
}

export interface NamespaceDeclaration extends CodeBlockDetail, Commentable {
  name: string;
}

export interface VariableDeclration extends Commentable {
  name: string;
  typeOf: Typing | null;
  initialOf: Expression | null;
  destructure: ObjectPath | null;
  isReadonly: boolean;
  range: SourceRange;
}

export type ObjectPath = readonly (string | number)[];
