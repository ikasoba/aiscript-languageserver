import type { CodeBlockDetail, SourceRange } from "./document.ts";
import type { Expression } from "./expr.ts";
import type { Statement } from "./stmt.ts";

export const CodeBlock: unique symbol = Symbol();
export interface CodeBlock {
  kind: typeof CodeBlock;
  body: CodeBlockDetail;
  range: SourceRange;
}
