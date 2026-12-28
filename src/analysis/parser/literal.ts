import * as views from "@aiscript-dev/tree-sitter-aiscript/views";
import { ArrayExpression, BinaryOperatorExpression, GetMemberExpression, IdentifierExpression, LiteralExpression, MissingExpression, ObjectExpression, type Expression, type StringLiteral, type StringTemplateExpression } from "../ast/expr.ts";
import { isInvalidNode } from "../../utils/tree-sitter.ts";
import { InvalidSyntaxErrorDetail, ParserError, UnexpectedNodeErrorDetail } from "../errors/parser.ts";
import type { ParserContext } from "./context.ts";
import { emitInvalidNodes } from "../ast/utils.ts";
import { createInvalidNodeError, createMissingNodeError, emitUnexpectedNode, expectOneNode, mustParse } from "./utils.ts";
import { parseExpression } from "./expr.ts";
import { makeSourceRange } from "../ast/document.ts";

export function parseLiteral(ctx: ParserContext, node: views.NodeView_literal): LiteralExpression | StringTemplateExpression | ObjectExpression | ArrayExpression | null {
  const child = node.children[0];
  if (node.children.length > 1 || child == null || isInvalidNode(child) || child.type === "comment") {
    ctx.emitError(new ParserError({
      kind: UnexpectedNodeErrorDetail,
      node: child ?? node
    }));
    return null;
  }

  switch (child.type) {
    case "array_literal":
      return parseArrayExpression(ctx, child);

    case "bool_literal":
      const isTrue = child.children.some(x => !isInvalidNode(x) && x.type === "bool_true");

      return {
        kind: LiteralExpression,
        value: isTrue,
        range: makeSourceRange(ctx.uri, node)
      };

    case "null_literal":
      return {
        kind: LiteralExpression,
        value: null,
        range: makeSourceRange(ctx.uri, node)
      };

    case "numeric_literal": {
      const x = expectOneNode(child.children, x => !isInvalidNode(x) && x.type !== "comment" ? x : null);
      if (x == null) {
        ctx.emitError(new ParserError({
          kind: UnexpectedNodeErrorDetail,
          node: child.children[0] ?? child
        }));

        return null;
      }

      switch (x.type) {
        case "decimal":
          return {
            kind: LiteralExpression,
            value: +node.text,
        range: makeSourceRange(ctx.uri, node)
          };

        case "hex_decimal":
          return {
            kind: LiteralExpression,
            value: parseInt(node.text.slice(2), 16),
        range: makeSourceRange(ctx.uri, node)
          };

        default:
          return x;
      }
    }

    case "object_literal":
      return parseObjectExpression(ctx, child);

    case "string_literal": {
      const text = parseStringLiteral(ctx, child);

      if (text == null) return null;

      return {
        kind: LiteralExpression,
        value: text,
        range: makeSourceRange(ctx.uri, node)
      } satisfies LiteralExpression;
    }

    default:
      return child;
  }

  return null;
}

export function parseObjectExpression(ctx: ParserContext, node: views.NodeView_object_literal) {
  const objectExpr: ObjectExpression = {
    kind: ObjectExpression,
    properties: [],
    range: makeSourceRange(ctx.uri, node)
  }

  for (const child of node.children) {
    if (isInvalidNode(child)) {
      ctx.emitError(new ParserError({
        kind: UnexpectedNodeErrorDetail,
        node: child ?? node
      }));

      continue;
    } else if (child.type === "comment" || !child.isNamed) {
      continue;
    }

    let keyNode = child.childForFieldName("key");
    let valueNode = child.childForFieldName("value");
    let parsedKey: StringLiteral | IdentifierExpression | undefined | null;
    let parsedExpr: Expression | undefined | null;

    if (!keyNode || isInvalidNode(keyNode)) {
      ctx.emitError(new ParserError({
        kind: UnexpectedNodeErrorDetail,
        node: keyNode ?? child
      }));

      keyNode = null;
    } else {
      switch (keyNode.type) {
        case "ident":
          parsedKey = keyNode.text;
          break;

        case "string_literal":
          parsedKey = parseStringLiteral(ctx, keyNode) ?? null;
          break;
      }
    }

    if (!valueNode || isInvalidNode(valueNode)) {
      ctx.emitError(new ParserError({
        kind: UnexpectedNodeErrorDetail,
        node: valueNode ?? child
      }));

      valueNode = null;
    } else {
      parsedExpr = parseExpression(ctx, valueNode);
    }

    if (parsedKey != null && parsedExpr != null) {
      objectExpr.properties.push([
        parsedKey,
        parsedExpr
      ]);
    }
  }

  return objectExpr;
}

export function parseArrayExpression(ctx: ParserContext, node: views.NodeView_array_literal) {
  const arrayExpr: ArrayExpression = {
    kind: ArrayExpression,
    children: [],
    range: makeSourceRange(ctx.uri, node)
  }

  for (const child of node.children) {
    if (isInvalidNode(child)) {
      ctx.emitError(new ParserError({
        kind: UnexpectedNodeErrorDetail,
        node: child ?? node
      }));

      continue;
    } else if (child.type === "comment" || !child.isNamed) {
      continue;
    }

    let valueNode = child;
    let parsedExpr: Expression | undefined | null;

    if (!valueNode || isInvalidNode(valueNode)) {
      ctx.emitError(new ParserError({
        kind: UnexpectedNodeErrorDetail,
        node: valueNode ?? child
      }));
    } else {
      parsedExpr = parseExpression(ctx, valueNode);
    }

    if (parsedExpr != null) {
      arrayExpr.children.push(parsedExpr);
    }
  }

  return arrayExpr;
}

export function parseStringLiteral(ctx: ParserContext, node: views.NodeView_string_literal) {
  const child = node.children[0];
  if (node.children.length > 1 || child == null || isInvalidNode(child) || child.type === "comment") {
    ctx.emitError(new ParserError({
      kind: UnexpectedNodeErrorDetail,
      node: child ?? node
    }));
    return null;
  }

  switch (child.type) {
    case "back_quote_string_literal":
      break;
    case "double_quote_string_literal":
      return parseDoubleStringLiteral(ctx, child);
    case "single_quote_string_literal":
      return parseSingleStringLiteral(ctx, child);
  }
}

export function parseDoubleStringLiteral(ctx: ParserContext, node: views.NodeView_double_quote_string_literal): StringLiteral {
  const chunks: string[] = [];

  for (const child of node.childrenForFieldName("content")) {
    if (isInvalidNode(child)) {
      ctx.emitError(new ParserError({
        kind: UnexpectedNodeErrorDetail,
        node: child ?? node
      }));
      continue;
    }

    const datas =
      child.children
        .filter((x): x is Exclude<typeof x, views.InvalidNode | views.NodeView_comment> => {
          if (isInvalidNode(x) || x.type === "comment") {
            ctx.emitError(new ParserError({
              kind: UnexpectedNodeErrorDetail,
              node: child ?? node
            }));
            return false;
          } else {
            return true;
          }
        })
        .map(parseStringContent);

    chunks.push(...datas);
  }

  return chunks.join("");
}

export function parseSingleStringLiteral(ctx: ParserContext, node: views.NodeView_single_quote_string_literal): StringLiteral {
  const chunks: string[] = [];

  for (const child of node.childrenForFieldName("content")) {
    if (isInvalidNode(child)) {
      ctx.emitError(new ParserError({
        kind: UnexpectedNodeErrorDetail,
        node: child ?? node
      }));
      continue;
    }

    const datas =
      child.children
        .filter((x): x is Exclude<typeof x, views.InvalidNode | views.NodeView_comment> => {
          if (isInvalidNode(x) || x.type === "comment") {
            ctx.emitError(new ParserError({
              kind: UnexpectedNodeErrorDetail,
              node: child ?? node
            }));
            return false;
          } else {
            return true;
          }
        })
        .map(parseStringContent);

    chunks.push(...datas);
  }

  return chunks.join("");
}

export function parseStringContent(node: views.NodeView_single_quote_string_text | views.NodeView_double_quote_string_text | views.NodeView_string_escape) {
  switch (node.type) {
    case "string_escape":
      switch (node.text) {
        case "\\r": return "\r";
        case "\\n": return "\n";
        default: return node.text.slice(1);
      }

    case "double_quote_string_text":
    case "single_quote_string_text":
      return node.text
  }
}
