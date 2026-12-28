import type { Node } from "web-tree-sitter";
import { isInvalidNode } from "../../utils/tree-sitter.ts";
import { MissingNodeErrorDetail, ParserError, UnexpectedNodeErrorDetail } from "../errors/parser.ts";
import type { ParserContext } from "./context.ts";
import { createMissingExpression, type MissingExpression } from "../ast/expr.ts";
import * as views from "@aiscript-dev/tree-sitter-aiscript/views";
import { makeSourceRange } from "../ast/document.ts";

export function emitUnexpectedNode<T extends Node, R extends T>(ctx: ParserContext, isOK: (x: T) => x is R) {
  return (x: T): x is R => {
    if (isOK(x)) return true;

    ctx.emitError(new ParserError({
      kind: UnexpectedNodeErrorDetail,
      node: x
    }))

    return false;
  }
}

export function expectOneNode<T extends Node, R extends T>(node: T[], filter: (node: T) => R | null): R | null {
  const child = node[0];
  if (node.length > 1 || child == null || isInvalidNode(child)) {
    return null;
  }

  return filter(child);
}

export const createInvalidNodeError = (node: Node | null) => {
  if (node?.isMissing) {
    return new ParserError({
      kind: MissingNodeErrorDetail,
      node: node
    });
  } else {
    return new ParserError({
      kind: UnexpectedNodeErrorDetail,
      node: node ?? undefined
    });
  }
}

export const createMissingNodeError = (node: Node, expected?: string) => {
  return new ParserError({
    kind: MissingNodeErrorDetail,
    expected,
    node: node
  });
}

export function mustParse<T extends Node, R extends {}>(ctx: ParserContext, fn: (ctx: ParserContext, node: T) => R | null, node: views.InvalidNode | T | null, parent: Node) {
  let expr: R | MissingExpression | null;
  if (node && !isInvalidNode(node)) {
    expr = fn(ctx, node);
    if (expr == null) {
      ctx.emitError(createMissingNodeError(node ?? parent, "expression"));
      expr = createMissingExpression(makeSourceRange(ctx.uri, node ?? parent));
    }
  } else {
    expr = createMissingExpression(makeSourceRange(ctx.uri, node ?? parent));
  }

  return expr;
}
