import * as views from "@aiscript-dev/tree-sitter-aiscript/views";
import { BinaryOperatorExpression, createMissingExpression, FunctionCallExpression, FunctionExpression, GetMemberExpression, IdentifierExpression, LiteralExpression, MissingExpression, ObjectExpression, type Expression, type StringLiteral, type StringTemplateExpression } from "../ast/expr.ts";
import { isInvalidNode } from "../../utils/tree-sitter.ts";
import { InvalidSyntaxErrorDetail, ParserError, UnexpectedNodeErrorDetail } from "../errors/parser.ts";
import type { ParserContext } from "./context.ts";
import { emitInvalidNodes } from "../ast/utils.ts";
import { createInvalidNodeError, createMissingNodeError, emitUnexpectedNode, expectOneNode, mustParse } from "./utils.ts";
import { parseLiteral } from "./literal.ts";
import { makeSourceRange, type CodeBlockDetail } from "../ast/document.ts";
import { parseBlockChilds, walkTopLevelChildren } from "./block.ts";
import { CodeBlock } from "../ast/block.ts";
import type { Typing } from "../ast/type.ts";
import { parseTyping } from "./type.ts";

export function parseExpression(ctx: ParserContext, node: views.NodeView_expr): Expression | null {
  const child = node.children[0];
  if (node.children.length > 1 || child == null || isInvalidNode(child) || child.type === "comment") {
    ctx.emitError(new ParserError({
      kind: UnexpectedNodeErrorDetail,
      node: child ?? node
    }));
    return null;
  }

  return parseExpressionChild(ctx, child);
}

export function parseExpressionChild(ctx: ParserContext, node: Exclude<views.NodeView_expr["children"][number], views.InvalidNode>) {
  switch (node.type) {
    case "binary_operator":
      return parseBinaryOperator(ctx, node);

    case "call":
      return parseFunctionCallExpression(ctx, node);

    case "expr_eval":
      break;

    case "expr_function":
      return parseFunctionExpression(ctx, node);

    case "expr_if":
      break;

    case "expr_match":
      break;

    case "literal":
      return parseLiteral(ctx, node);

    case "parentheses": {
      const expr = expectOneNode(
        node.children
          .filter(emitInvalidNodes(ctx))
          .filter(emitUnexpectedNode(ctx, x => x.type !== "comment")),
        x => x
      );

      if (!expr) return null;

      return parseExpression(ctx, expr);
    }

    case "reference":
      return parseReference(ctx, node);

    case "unary_operator":
      break;
  }

  return null;
}

export function parseReference(ctx: ParserContext, node: views.NodeView_reference): IdentifierExpression | GetMemberExpression | null {
  const child = node.children[0];
  if (node.children.length > 1 || child == null || isInvalidNode(child) || child.type === "comment") {
    return null;
  }

  switch (child.type) {
    case "ident":
      return {
        kind: IdentifierExpression,
        name: child.text,
        range: makeSourceRange(ctx.uri, child)
      } satisfies IdentifierExpression;

    case "index_accessor":
      return parseIndexAccesor(ctx, child);

    case "property_accessor":
      return parsePropertyAccesor(ctx, child);

    case "namespace_accessor":
  }

  return null;
}

export function parseIndexAccesor(ctx: ParserContext, node: views.NodeView_index_accessor): GetMemberExpression | null {
  let target = node.childForFieldName("target");
  let index = node.childForFieldName("index");

  if (target && isInvalidNode(target)) {
    ctx.emitError(createInvalidNodeError(target ?? node));
    target = null;
  }

  if (index && isInvalidNode(index)) {
    index = null;
  }

  let targetExpr = target ? parseExpressionChild(ctx, target) : null;
  let indexExpr = index ? parseExpression(ctx, index) : null;

  if (indexExpr == null) {
    ctx.emitError(createMissingNodeError(index ?? node, "expression"));
    indexExpr = {
      kind: MissingExpression,
      range: makeSourceRange(ctx.uri, index ?? node)
    } satisfies MissingExpression;
  }

  if (targetExpr && indexExpr) {
    return {
      kind: GetMemberExpression,
      target: targetExpr,
      member: indexExpr,
      range: makeSourceRange(ctx.uri, node)
    }
  }

  return null;
}

export function parsePropertyAccesor(ctx: ParserContext, node: views.NodeView_property_accessor): GetMemberExpression | null {
  let target = node.childForFieldName("target");
  let property = node.childForFieldName("property");

  if (target && isInvalidNode(target)) {
    ctx.emitError(createInvalidNodeError(target ?? node));
    target = null;
  }

  if (property && isInvalidNode(property)) {
    ctx.emitError(createInvalidNodeError(property ?? node));
    property = null;
  }

  let targetExpr = target ? parseExpression(ctx, target) : null;
  let propertyExpr: IdentifierExpression | null =
    property
      ? {
        kind: IdentifierExpression,
        name: property.text,
        range: makeSourceRange(ctx.uri, property)
      }
      : null
    ;

  if (targetExpr && propertyExpr) {
    return {
      kind: GetMemberExpression,
      target: targetExpr,
      member: propertyExpr,
      range: makeSourceRange(ctx.uri, node)
    }
  }

  return null;
}

export function parseBinaryOperator(ctx: ParserContext, node: views.NodeView_binary_operator): BinaryOperatorExpression | null {
  const left = node.childForFieldName("left");
  let sym = node.childForFieldName("operator_symbol");
  const right = node.childForFieldName("right");

  const leftExpr = mustParse(ctx, parseExpression, left, node);
  const rightExpr = mustParse(ctx, parseExpression, right, node);

  if (sym && isInvalidNode(sym)) {
    ctx.emitError(new ParserError({
      kind: InvalidSyntaxErrorDetail,
      node: sym
    }))

    sym = null;
  }

  if (!sym) return null;

  return {
    kind: BinaryOperatorExpression,
    symbol: sym.type,
    left: leftExpr,
    right: rightExpr,
    range: makeSourceRange(ctx.uri, node)
  };
}

export function parseCodeBlock(ctx: ParserContext, node: views.NodeView_block): CodeBlock | null {
  const body = parseBlockChilds(ctx, node.children.filter(emitInvalidNodes(ctx)), node, { isNamespaceAllowed: false });
  if (body == null) return null;

  return {
    kind: CodeBlock,
    body,
    range: makeSourceRange(ctx.uri, node)
  };
}

export function parseFunctionExpression(ctx: ParserContext, node: views.NodeView_expr_function | views.NodeView_stmt_function): FunctionExpression | null {
  const bodyNode = node.childForFieldName("body");
  const paramsNode = node.childForFieldName("params");
  const returnTypeNode = node.childForFieldName("return_type");

  let body: CodeBlock | undefined | null;

  if (bodyNode == null || isInvalidNode(bodyNode)) {
    ctx.emitError(new ParserError({
      kind: InvalidSyntaxErrorDetail,
      node: bodyNode ?? node
    }));
  } else {
    body = parseCodeBlock(ctx, bodyNode);
  }

  let params: [IdentifierExpression, Typing | null][] | undefined;
  if (paramsNode == null || isInvalidNode(paramsNode)) {
    ctx.emitError(new ParserError({
      kind: InvalidSyntaxErrorDetail,
      node: paramsNode ?? node
    }));
  } else {
    params = [];

    for (const paramNode of paramsNode.children) {
      if (paramNode == null || isInvalidNode(paramNode)) {
        ctx.emitError(new ParserError({
          kind: InvalidSyntaxErrorDetail,
          node: paramNode ?? node
        }));
        continue;
      } else if (paramNode.type === "comment" || !paramNode.isNamed) {
        continue;
      }

      const identNode = paramNode.childForFieldName("name");
      const typeNode = paramNode.childForFieldName("type");

      let ident: IdentifierExpression | undefined;
      let typing: Typing | undefined | null;

      if (identNode == null || isInvalidNode(identNode)) {
        ctx.emitError(new ParserError({
          kind: InvalidSyntaxErrorDetail,
          node: identNode ?? node
        }));
      } else {
        ident = {
          kind: IdentifierExpression,
          name: identNode.text,
          range: makeSourceRange(ctx.uri, identNode)
        };
      }

      if (typeNode != null && isInvalidNode(typeNode)) {
        ctx.emitError(new ParserError({
          kind: InvalidSyntaxErrorDetail,
          node: typeNode ?? node
        }));
      } else if (typeNode) {
        typing = parseTyping(ctx, typeNode);
      }

      if (ident != null) {
        params.push([ident, typing ?? null]);
      }
    }
  }

  if (body != null && params != null) {
    return {
      kind: FunctionExpression,
      body,
      params,
      range: makeSourceRange(ctx.uri, node),
      returnType: null
    }
  }

  return null;
}

export function parseFunctionCallExpression(ctx: ParserContext, node: views.NodeView_call): FunctionCallExpression | null {
  const targetNode = node.childForFieldName("target");
  const paramsNode = node.childForFieldName("params");

  let target: Expression | undefined | null;

  if (targetNode == null || isInvalidNode(targetNode)) {
    ctx.emitError(new ParserError({
      kind: InvalidSyntaxErrorDetail,
      node: targetNode ?? node
    }));
  } else {
    target = targetNode.type == "reference" ? parseReference(ctx, targetNode) : parseExpression(ctx, targetNode);
  }

  let params: Expression[] | undefined;
  if (paramsNode == null || isInvalidNode(paramsNode)) {
    ctx.emitError(new ParserError({
      kind: InvalidSyntaxErrorDetail,
      node: paramsNode ?? node
    }));
  } else {
    params = [];

    for (const paramNode of paramsNode.children) {
      if (paramNode == null || isInvalidNode(paramNode)) {
        ctx.emitError(new ParserError({
          kind: InvalidSyntaxErrorDetail,
          node: paramNode ?? node
        }));
        continue;
      } else if (paramNode.type === "comment" || !paramNode.isNamed) {
        continue;
      }


      let param: Expression | undefined;

      if (paramNode == null || isInvalidNode(paramNode)) {
        ctx.emitError(new ParserError({
          kind: InvalidSyntaxErrorDetail,
          node: paramNode ?? node
        }));
      } else {
        param = parseExpression(ctx, paramNode) ?? createMissingExpression(makeSourceRange(ctx.uri, paramNode));
      }

      if (param != null) {
        params.push(param);
      }
    }
  }

  if (target != null && params != null) {
    return {
      kind: FunctionCallExpression,
      params,
      target,
      range: makeSourceRange(ctx.uri, node),
    }
  }

  return null;
}
