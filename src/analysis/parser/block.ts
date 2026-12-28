import { Node, Tree, type Range } from "web-tree-sitter";
import { makeSourceRange, type CodeBlockDetail, type Comment, type NamespaceDeclaration, type ObjectPath, type ScriptDocument, type VariableDeclration } from "../ast/document.ts";
import type * as views from "@aiscript-dev/tree-sitter-aiscript/views";
import { isInvalidNode } from "../../utils/tree-sitter.ts";
import { InvalidNamespaceIdentifierDetail, InvalidSyntaxErrorDetail, ParserError, ParserErrorKind, UnexpectedNodeErrorDetail } from "../errors/parser.ts";
import { Seq } from "../../utils/iterator.ts";
import { isKnownNodeType } from "@aiscript-dev/tree-sitter-aiscript";
import type { AnalysisContext, ParserContext } from "./context.ts";
import { emitInvalidNodes } from "../ast/utils.ts";
import { createMissingExpression, type Expression } from "../ast/expr.ts";
import { parseExpression, parseFunctionExpression } from "./expr.ts";
import { parseComment } from "../ast/comment.ts";
import type { Typing } from "../ast/type.ts";
import { parseTyping } from "./type.ts";

export function* walkSourceFileChildren(root: views.NodeView_source_file) {
  for (const child of root.children) {
    if (isInvalidNode(child)) {
      yield child;
      continue;
    }

    switch (child.type) {
      case "comment":
        yield child;
        break;

      case "global":
        yield* child.children;
        break;
    }
  }
}

export function* walkTopLevelChildren(root: views.NodeView_global | views.NodeView_block) {
  for (const child of root.children) {
    if (isInvalidNode(child)) {
      yield child;
      continue;
    }

    switch (child.type) {
      case "comment":
        yield child;
        break;

      case "global_block_child":
      case "block_child":
        yield* walkBlockChildChildren(child);
        break;
    }
  }
}

export function* walkBlockChildChildren(
  root: views.NodeView_global_block_child | views.NodeView_block_child
) {
  for (const child of root.children) {
    if (isInvalidNode(child)) {
      yield child;
      continue;
    }

    switch (child.type) {
      case "comment":
        yield child;
        break;

      case "expr":
      case "metadata":
      case "namespace":
        yield child;
        break;

      case "stmt":
        yield* child.children;
    }
  }
}

export type DestructureDetail = [name: string, path: ObjectPath, node: Node];

export interface ParserModuleOptions {
  isNamespaceAllowed: boolean;
}

export function parseModule(ctx: AnalysisContext, tree: Tree): ScriptDocument | null {
  const root = tree.rootNode;
  if (!isKnownNodeType(root)) {
    ctx.emitError(new ParserError({
      kind: ParserErrorKind.UnexpectedNodeErrorDetail,
    }));
    return null;
  }

  if (root.type !== "source_file") {
    ctx.emitError(new ParserError({
      kind: ParserErrorKind.UnexpectedNodeErrorDetail,
      node: root,
      expected: "source_file",
    }));
    return null;
  }

  const parsedBlock =
    parseBlockChilds(
      ctx,
      walkSourceFileChildren(root).filter(emitInvalidNodes(ctx)),
      tree.rootNode,
      { isNamespaceAllowed: true }
    );

  if (parsedBlock == null) return null;

  return { uri: ctx.uri, ...parsedBlock };
}

export function parseNamespace(ctx: ParserContext, node: views.NodeView_namespace): NamespaceDeclaration | null {
  let parsedName: string | undefined;
  const name = node.childForFieldName("name")
  let body = node.childForFieldName("body")
  if (name && !isInvalidNode(name)) {
    parsedName = name.text;
  }

  if (!body || isInvalidNode(body)) {
    body = null;
  }

  if (node.hasError) {
    for (const child of node.children) {
      if (isInvalidNode(child)) {
        if (name && child.previousSibling?.equals(name)) {
          ctx.emitError(new ParserError({
            kind: InvalidNamespaceIdentifierDetail,
            node: child
          }))
        } else {
          ctx.emitError(new ParserError({
            kind: UnexpectedNodeErrorDetail,
            node: child
          }))
        }
      }
    }
  }

  if (parsedName == null || body == null) {
    return null;
  }

  const parsedBlock =
    parseBlockChilds(
      ctx,
      body.children.filter(emitInvalidNodes(ctx)),
      body,
      { isNamespaceAllowed: true }
    );

  if (parsedBlock == null) return null;

  return { name: parsedName, comments: null, ...parsedBlock };
}

export function parseBlockChilds(
  ctx: ParserContext,
  blockChildren: Iterable<views.NodeView_comment | views.NodeView_global_block_child | views.NodeView_block_child>,
  range: Range,
  { isNamespaceAllowed }: ParserModuleOptions,
): CodeBlockDetail | null {
  const doc: CodeBlockDetail = {
    codes: [],
    metadatas: [],
    namespaces: [],
    variables: [],
    range: makeSourceRange(ctx.uri, range)
  };

  let comments: Comment[] = [];
  let codes: Expression[] = [];
  const pushCodes = () => {
    if (codes.length > 0) {
      doc.codes.push(["code", codes]);
      codes = [];
    }
  }

  for (const child of new Seq(blockChildren).flatMap(
    x => x.type === "comment" ? [x] : walkBlockChildChildren(x)
  )) {
    if (child.isError || child.isMissing) {
      ctx.emitError(new ParserError({
        kind: ParserErrorKind.UnexpectedNodeErrorDetail,
        node: child,
      }));
      continue;
    }

    switch (child.type) {
      case "comment":
        pushCodes();

        comments.push(...parseComment(child.text));
        break;

      case "namespace": {
        pushCodes();

        if (!isNamespaceAllowed) {
          ctx.emitError(new ParserError({
            kind: ParserErrorKind.UnexpectedNodeErrorDetail,
            node: child,
          }));
        } else {
          const ns = parseNamespace(ctx, child);
          if (ns) {
            const i = doc.namespaces.push(ns);
            doc.codes.push(["namespace", i - 1]);
          }
        }

        break;
      }

      case "stmt_let":
      case "stmt_var": {
        pushCodes();

        for (const decl of parseVariableDeclaration(ctx, child, comments.length ? comments : null)) {
          const i = doc.variables.push(decl);
          doc.codes.push(["variable", i - 1]);
        }

        if (comments.length) {
          comments = [];
        }

        break;
      }
      case "stmt_function": {
        pushCodes();

        const nameNode = child.childForFieldName("name");
        if (nameNode == null || isInvalidNode(nameNode)) {
          ctx.emitError(new ParserError({
            kind: InvalidSyntaxErrorDetail,
            node: nameNode ?? child
          }));

          break;
        }

        const fn = parseFunctionExpression(ctx, child);
        if (fn == null) {
          ctx.emitError(new ParserError({
            kind: InvalidSyntaxErrorDetail,
            node: child
          }));

          break;
        }

        const i = doc.variables.push({
          comments: comments.length ? comments : null,
          destructure: null,
          initialOf: fn,
          isReadonly: true,
          name: nameNode.text,
          range: makeSourceRange(ctx.uri, nameNode ?? child),
          typeOf: null
        })

        doc.codes.push(["variable", i - 1]);

        if (comments.length) {
          comments = [];
        }

        break;
      }

      case "metadata": {
        pushCodes();

        const i = doc.metadatas.push(child);
        doc.codes.push(["metadata", i - 1]);

        break;
      }

      case "expr":
        codes.push(parseExpression(ctx, child) ?? createMissingExpression(makeSourceRange(ctx.uri, child)));
        break;

      case "stmt_assign":
      case "stmt_do_while":
      case "stmt_each":
      case "stmt_for":
      case "stmt_for_let":
      case "stmt_loop":
      case "stmt_print":
      case "stmt_while":
        codes.push(createMissingExpression(makeSourceRange(ctx.uri, child)));
        break;

      case "stmt_break":
      case "stmt_continue":
      case "stmt_return":
        ctx.emitError(new ParserError({
          kind: ParserErrorKind.InvalidSyntaxErrorDetail,
          node: child
        }));
        break;
    }
  }

  pushCodes();

  return doc;
}

export function* parseNamespaceDeclaration(
  ctx: ParserContext,
  node: views.NodeView_namespace
) {
  const body = node.childForFieldName("body");
  if (body == null || isInvalidNode(body)) {
    yield new ParserError({
      kind: ParserErrorKind.UnexpectedNodeErrorDetail,
      node
    });

    return;
  }

  const children: (views.NodeView_comment | views.NodeView_block_child)[] = [];

  for (const x of body.children) {
    if (isInvalidNode(x)) {
      yield new ParserError({
        kind: ParserErrorKind.UnexpectedNodeErrorDetail,
        node
      });
      continue;
    }

    children.push(x);
  }

  return parseBlockChilds(ctx, children, node, { isNamespaceAllowed: false });
}

export function* parseVariableDeclaration(
  ctx: ParserContext,
  node: views.NodeView_stmt_var | views.NodeView_stmt_let,
  comments: Comment[] | null
): Generator<VariableDeclration> {
  const isReadonly = node.type === "stmt_let";

  const nameNode = node.childForFieldName("name");
  const initialNode = node.childForFieldName("initial");
  const typeNode = node.childForFieldName("type");

  let expr: Expression = createMissingExpression(makeSourceRange(ctx.uri, initialNode ?? node));
  let typing: Typing | undefined | null;

  if (initialNode == null || isInvalidNode(initialNode)) {
    ctx.emitError(new ParserError({
      kind: ParserErrorKind.UnexpectedNodeErrorDetail,
      node: initialNode ?? node
    }));
  } else {
    expr = parseExpression(ctx, initialNode) ?? expr;
  }

  if (typeNode != null && isInvalidNode(typeNode)) {
    ctx.emitError(new ParserError({
      kind: ParserErrorKind.UnexpectedNodeErrorDetail,
      node: typeNode ?? node
    }));
  } else if (typeNode) {
    typing = parseTyping(ctx, typeNode) ?? null;
  }

  if (nameNode == null || isInvalidNode(nameNode)) {
    ctx.emitError(new ParserError({
      kind: ParserErrorKind.UnexpectedNodeErrorDetail,
      node
    }));
  } else {
    for (const detail of parseDestructuring(ctx, nameNode, [])) {
      const [name, path, node] = detail;

      yield {
        name,
        comments,
        initialOf: expr,
        typeOf: typing ?? null,
        isReadonly,
        destructure: path,
        range: makeSourceRange(ctx.uri, nameNode)
      } satisfies VariableDeclration;
    }
  }
}

export function* parseDestructuring(
  ctx: ParserContext,
  destructuring: views.NodeView_destructuring,
  objectPath: ObjectPath
): Generator<DestructureDetail> {
  const node = destructuring.children[0];
  if (destructuring.children.length > 1 || node == null || isInvalidNode(node)) {
    ctx.emitError(new ParserError({
      kind: ParserErrorKind.UnexpectedNodeErrorDetail,
      node: destructuring,
    }));
    return null;
  }

  switch (node.type) {
    case "comment":
      ctx.emitError(new ParserError({
        kind: ParserErrorKind.UnexpectedNodeErrorDetail,
        node: node
      }));
      return null;

    case "destructuring_array":
      yield* parseArrayDestructuring(ctx, node, objectPath);
      break;

    case "destructuring_object":
      yield* parseObjectDestructuring(ctx, node, objectPath);
      break;

    case "ident":
      yield [node.text, objectPath, node];
      break;
  }
}

export function* parseArrayDestructuring(
  ctx: ParserContext,
  node: views.NodeView_destructuring_array,
  objectPath: ObjectPath
): Generator<DestructureDetail> {
  let i = 0;
  for (const field of node.children) {
    if (isInvalidNode(field)) {
      ctx.emitError(new ParserError({
        kind: ParserErrorKind.UnexpectedNodeErrorDetail,
        node
      }));
      continue;
    }

    switch (field.type) {
      case "comment":
        break;

      case "destructuring_array_field": {
        const d = field.childForFieldName("destructured");
        const index = i;
        i++;

        if (d == null || isInvalidNode(d)) {
          ctx.emitError(new ParserError({
            kind: ParserErrorKind.InvalidSyntaxErrorDetail,
            node: d ?? field
          }));
          break;
        }

        yield* parseDestructuring(ctx, d, [...objectPath, index]);
      }
    }
  }
}

export function* parseObjectDestructuring(
  ctx: ParserContext,
  node: views.NodeView_destructuring_object,
  objectPath: ObjectPath
): Generator<DestructureDetail> {
  for (const field of node.children) {
    if (isInvalidNode(field)) {
      ctx.emitError(new ParserError({
        kind: ParserErrorKind.UnexpectedNodeErrorDetail,
        node
      }));
      continue;
    }

    switch (field.type) {
      case "comment":
        break;

      case "destructuring_object_field": {
        const d = field.childForFieldName("destructured");

        if (d == null || isInvalidNode(d)) {
          ctx.emitError(new ParserError({
            kind: ParserErrorKind.InvalidSyntaxErrorDetail,
            node: d ?? field
          }));
          break;
        }

        if (d.type !== "ident") {
          const target = field.childForFieldName("target_name");

          if (target == null || isInvalidNode(target)) {
            ctx.emitError(new ParserError({
              kind: ParserErrorKind.InvalidSyntaxErrorDetail,
              node: target ?? field
            }));
            break;
          }
          yield* parseDestructuring(ctx, d, [...objectPath, target.text]);
        } else {
          yield [d.text, [...objectPath, d.text], node];
        }
      }
    }
  }
}
