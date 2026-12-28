import type { InvalidNode } from "@aiscript-dev/tree-sitter-aiscript/views";
import { isInvalidNode } from "../../utils/tree-sitter.ts";
import { InvalidSyntaxErrorDetail, ParserError } from "../errors/parser.ts";
import type { ParserContext } from "../parser/context.ts";
import type { Node } from "web-tree-sitter";

export const emitInvalidNodes =
  (ctx: ParserContext) =>
    <T extends Node>(x: T): x is Exclude<typeof x, InvalidNode> => {
      if (!isInvalidNode(x)) {
        return true;
      } else {
        ctx.emitError(new ParserError({
          kind: InvalidSyntaxErrorDetail,
          node: x
        }));
        return false;
      }
    }
