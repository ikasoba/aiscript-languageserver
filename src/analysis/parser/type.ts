import { isInvalidNode } from "../../utils/tree-sitter.ts";
import { makeSourceRange } from "../ast/document.ts";
import { IdentifierExpression } from "../ast/expr.ts";
import { TypeName, type Typing } from "../ast/type.ts";
import { InvalidSyntaxErrorDetail, ParserError } from "../errors/parser.ts";
import type { ParserContext } from "./context.ts";
import * as views from "@aiscript-dev/tree-sitter-aiscript/views";

export function parseTyping(ctx: ParserContext, node: views.NodeView_type_annotation): Typing | null {
  const child = node.children.find(x => x.isNamed);
  if (child == null || isInvalidNode(child) || child.type == "comment") {
    ctx.emitError(new ParserError({
      kind: InvalidSyntaxErrorDetail,
      node: child
    }));

    return null;
  }

  return {
    kind: TypeName,
    id: {
      kind: IdentifierExpression,
      name: child.text,
      range: makeSourceRange(ctx.uri, child)
    },
    generics: [],
    range: makeSourceRange(ctx.uri, node)
  }
}
