import { type CodeBlockDetail, type SourceRange } from "../ast/document.ts";
import { SemanticError } from "../errors/semantic.ts";
import { ParserError } from "../errors/parser.ts";
import { ArrayExpression, BinaryOperatorExpression, createMissingExpression, EvalExpression, FunctionCallExpression, FunctionExpression, GetMemberExpression, IdentifierExpression, IfExpression, LiteralExpression, MissingExpression, ObjectExpression, StringTemplateExpression, type Expression } from "../ast/expr.ts";
import { type InferencedBlock, type InferencedNamespace, type VariableDeclaration } from "./context.ts";
import { isAssignableFrom, NeverType, type Type } from "../../semantics/type.ts";
import { FunctionType, type FunctionParam } from "../../semantics/type/FunctionType.ts";
import { ReferenceType } from "../../semantics/type/ReferenceType.ts";
import { NamedType } from "../../semantics/type/NamedType.ts";
import { UnionType } from "../../semantics/type/UnionType.ts";
import { ArrayType } from "../../semantics/type/ArrayType.ts";
import { ObjectType } from "../../semantics/type/ObjectType.ts";
import { StringType } from "../../semantics/type/StringType.ts";
import type { Typing } from "../ast/type.ts";
import { BooleanType } from "../../semantics/type/BooleanType.ts";
import { NumberType } from "../../semantics/type/NumberType.ts";
import { NullType } from "../../semantics/type/NullType.ts";
import { TypeKind } from "../../semantics/type/TypeKind.ts";
import { Computation, resume, type Compute, type EffectFactory, type Resume } from "../../utils/computation.ts";

export interface SemanticAnalyzerContext {
  uri: string;
  // isReservedVariable: (name: string[]) => boolean;
  emitLog: (...args: unknown[]) => void;
  emitError: (err: ParserError | SemanticError) => void;
  readType: (range: SourceRange | null, name: string[]) => Type | null;
  emitType: (range: SourceRange | null, type: { type: "type"; value: Type } | { type: "decl"; value: VariableDeclaration }) => void;
}


export interface CodeBlockAnalyzerContext extends SemanticAnalyzerContext {
  state: CodeBlockAnalyzerState;
}

export interface CodeBlockAnalyzeOptions {
  isMutableVariableDeclarationAllowed: boolean;
}

export interface CodeBlockAnalyzerState {
  namespaces: InferencedNamespace[];
  pendingVariables: Map<string, (Compute<void, AnalyzeEffect> & { done: false })[]>;
  variables: Map<string, VariableDeclaration>;
  returnTypes: [Type, SourceRange | null][];
  declaredAt: SourceRange;
}

export type AnalyzeEffect =
  | WaitDeclare
  | ToParent
  ;

export class WaitDeclare {
  static readonly kind: unique symbol = Symbol();

  kind: typeof WaitDeclare.kind = WaitDeclare.kind;
  params: [string];
  result?: Type | null;

  constructor(params: [string]) {
    this.params = params;
  }

  static resume(name: string) {
    return new WaitDeclare([name])
  }
}


export class ToParent {
  static readonly kind: unique symbol = Symbol();

  kind: typeof ToParent.kind = ToParent.kind;
  params: [AnalyzeEffect];
  result?: EffectFactory.ReturnType<Exclude<AnalyzeEffect, ToParent>>;

  constructor(params: [AnalyzeEffect]) {
    this.params = params;
  }

  static resume(x: AnalyzeEffect) {
    return new ToParent([x]);
  }
}

export type Analyze<T> = Computation<T, AnalyzeEffect>;

function appendPendingEffect(state: CodeBlockAnalyzerState, result: Compute<void, AnalyzeEffect> & { done: false, kind: typeof WaitDeclare.kind; }) {
  const [name] = result.params;
  let target = state.pendingVariables.get(name);
  if (target == null) {
    target = [];
    state.pendingVariables.set(name, target);
  }

  target.push(result);
}

function* processPending(state: CodeBlockAnalyzerState, result: Compute<void, AnalyzeEffect> & { done: false }): Analyze<void> {
  switch (result.kind) {
    case WaitDeclare.kind: {
      const x = result.params[0];
      const variable = state.variables.get(x);
      if (variable) {
        const res = result.resume(variable.typeof);
        if (res.done) return;

        return yield* processPending(state, res);
      } else {
        return appendPendingEffect(state, result);
      }
    }

    case ToParent.kind: {
      const x = yield* Computation.yield(result.params[0]);
      const res = result.resume(x);
      if (res.done) return;

      yield* processPending(state, res);
    }
  }
}

function* getVariableType(ctx: CodeBlockAnalyzerContext, name: string[]) {
  if (name.length == 1) {
    const isPending = ctx.state.pendingVariables.has(name[0]!);
    if (isPending) {
      return yield* Computation.yield(new WaitDeclare([name[0]!]));
    } else {
      const variable = ctx.state.variables.get(name[0]!);
      if (variable) {
        return variable.typeof;
      }

      return yield* Computation.yield(ToParent.resume(new WaitDeclare([name[0]!])));
    }
  }

  return yield* Computation.yield(ToParent.resume(new WaitDeclare([name[0]!])));
}

export function* analyzeCodeBlock(ctx: SemanticAnalyzerContext | CodeBlockAnalyzerContext, block: CodeBlockDetail, options: CodeBlockAnalyzeOptions): Analyze<InferencedBlock> {
  const state: CodeBlockAnalyzerState = {
    pendingVariables: new Map(block.variables.map(x => [x.name, []] as const)),
    variables: new Map(),
    namespaces: [],
    declaredAt: block.range,
    returnTypes: []
  }
  ctx.emitLog("begin", state.pendingVariables);

  const childCtx: CodeBlockAnalyzerContext = {
    ...ctx,
    state,
  }

  const lastTypes: ([Type, SourceRange | null] | null)[] = [];

  for (const code of block.codes) {
    switch (code[0]) {
      case "code": {
        const nodes = code[1]!;
        for (const child of nodes) {
          const i = lastTypes.push(null) - 1;
          const result = Computation.apply(
            analyzeExpression(childCtx, null, child, { isConst: false }),
            t => {
              lastTypes[i] = [t, child.range];
            }
          );

          if (!result.done) {
            yield* processPending(state, result);
          }
        }
        break;
      }

      case "metadata":
        break;

      case "namespace": {
        const ns = block.namespaces[code[1]]!;
        yield* analyzeCodeBlock(childCtx, ns, { isMutableVariableDeclarationAllowed: false });

        lastTypes.push(null);

        break;
      }

      case "variable": {
        const decl = block.variables[code[1]]!;

        if (!decl.isReadonly && !options.isMutableVariableDeclarationAllowed) {
          ctx.emitError(new SemanticError({
            kind: "mutable-variable-not-allowed",
            range: decl.range
          }))
        }

        let isConst = false;
        let isNamed = false;

        for (const comment of decl.comments ?? []) {
          if (comment.type === "annotation") {
            switch (comment.name) {
              case "const":
                isConst = true;
                break;

              case "as-named":
                isNamed = true;
                break;
            }
          }
        }

        const expectedType = decl.typeOf ? analyzeTyping(childCtx, decl.typeOf) : null;

        const result =
          Computation.then(
            analyzeExpression(
              childCtx,
              expectedType,
              decl.initialOf ?? createMissingExpression(decl.range),
              {
                isConst
              }
            ),
            function*(ty) {
              if (expectedType != null && !isAssignableFrom(expectedType, ty)) {
                ctx.emitError(new SemanticError({
                  kind: "not-assignable-type",
                  dst: expectedType,
                  src: ty,
                  range: decl.range
                }));
              }

              let metadata: { declaration?: VariableDeclaration } | undefined;

              if (isNamed) {
                metadata = {};
                ty = NamedType.from(ctx.uri + "#" + decl.name, decl.name, ty, [], metadata);
              }

              const info: VariableDeclaration = {
                declaredAt: decl.range,
                isReadonly: decl.isReadonly,
                name: decl.name,
                typeof: ty,
                comments: decl.comments
              };

              if (metadata) {
                metadata.declaration = info;
              }

              state.variables.set(decl.name, info);
              const effects = state.pendingVariables.get(decl.name);
              state.pendingVariables.delete(decl.name);

              for (const e of effects ?? []) {
                const result = e.resume(ty);
                if (!result.done) yield* processPending(state, result);
              }

              ctx.emitType(decl.range ?? null, { type: "decl", value: info });
              ctx.emitType(decl.initialOf?.range ?? null, { type: "type", value: ty });
            }
          );

        if (!result.done) {
          yield* processPending(state, result);
        }

        lastTypes.push(null);

        break;
      }
    }
  }

  // TODO: pendingvariables にて残っているものがあったらエラーを表示

  ctx.emitLog("end", state.pendingVariables);

  const lastType = lastTypes.at(-1);

  if (lastType) {
    state.returnTypes.push(lastType);
  }

  return state;
}

export interface ExpressionInferenceOptions {
  isConst: boolean;
}

export function* analyzeExpression(ctx: CodeBlockAnalyzerContext, expected: Type | null, expr: Expression, options: ExpressionInferenceOptions): Analyze<Type> {
  switch (expr.kind) {
    case MissingExpression:
      return NeverType.never;

    case LiteralExpression:
      switch (typeof expr.value) {
        case "string":
          if (options.isConst) {
            return StringType.from(expr.value);
          } else {
            return StringType.all;
          }

        case "number":
          if (options.isConst) {
            return NumberType.from(expr.value);
          } else {
            return NumberType.all;
          }

        case "boolean":
          if (options.isConst) {
            return BooleanType.from(expr.value);
          } else {
            return BooleanType.all;
          }
      }

      return NullType.null;

    case StringTemplateExpression:
      for (const chunk of expr.chunks) {
        analyzeExpression(ctx, null, chunk, options);
      }

      return StringType.all;

    case IdentifierExpression: {
      const ty = yield* getVariableType(ctx, [expr.name]);
      if (ty === null && expr.range != null) {
        ctx.emitError(new SemanticError({
          kind: "variable-not-exists",
          name: [expr.name],
          range: expr.range
        }))
      }

      return ty ?? NeverType.never;
    }

    case ArrayExpression: {
      const types: Type[] = [];

      for (const child of expr.children) {
        types.push(yield* analyzeExpression(ctx, null, child, options));
      }

      return ArrayType.from(UnionType.from(types));
    }

    case ObjectExpression: {
      const properties: [string, Type][] = [];

      for (const [k, ex] of expr.properties) {
        const t = yield* analyzeExpression(ctx, null, ex, options);

        properties.push([typeof k === "string" ? k : k.name, t]);
      }

      return ObjectType.from(properties);
    }

    case EvalExpression: {
      const res = yield* analyzeCodeBlock(ctx, expr.body, { isMutableVariableDeclarationAllowed: true });

      const types: Type[] = [];
      for (const [ty, tyRange] of res.returnTypes) {
        const range = tyRange ?? expr.range;
        if (expected && !expected.isAssignableFrom(ty)) {
          if (range)
            ctx.emitError(new SemanticError({
              kind: "not-assignable-type",
              dst: expected,
              src: ty,
              range
            }));
        } else {
          types.push(ty);
        }
      }

      return UnionType.from(types);
    }

    case IfExpression:
    case GetMemberExpression:
    case BinaryOperatorExpression:
      return NeverType.never;

    case FunctionCallExpression: {
      const f = yield* analyzeExpression(ctx, null, expr.target, options);
      if (f.type !== TypeKind.Function) {
        if (expr.range !== null) {
          ctx.emitError(new SemanticError({
            kind: "unexpected-type",
            actual: f,
            expected: "function",
            range: expr.range
          }));
        }

        return NeverType.never;
      }

      let fnType: Type = f;

      let i = 0;
      for (const paramExpr of expr.params) {
        const fnParam = f.params[i];
        const paramType = fnParam?.type ?? fnParam?.reference ?? null;
        const requiredType = paramType?.type === TypeKind.Reference ? paramType.actual : paramType;
        const param = yield* analyzeExpression(ctx, requiredType, paramExpr, options);

        const paramExprRange = paramExpr.range ?? expr.range;

        if (requiredType != null && !isAssignableFrom(requiredType, param) && paramExprRange != null) {
          ctx.emitError(new SemanticError({
            kind: "not-assignable-type",
            dst: requiredType,
            src: param,
            range: paramExprRange
          }));
        }

        ctx.emitLog(paramType);

        if (paramType?.type === TypeKind.Reference) {
          fnType = fnType.apply(paramType, param, true);
        }

        i++;
      }

      ctx.emitLog(fnType)

      if (fnType.type === TypeKind.Function) {
        return fnType.returnType;
      } else {
        return f.returnType;
      }
    }

    case FunctionExpression: {
      const paramDeclarations: Map<string, VariableDeclaration> = new Map();
      const params: Map<string, FunctionParam> = new Map();

      for (const [name, ty] of expr.params) {
        const range = name.range ?? expr.range;
        if (params.has(name.name) && range !== null) {
          ctx.emitError(new SemanticError({
            kind: "variable-already-exists",
            name: [name.name],
            range
          }));
        }

        const paramType = ty ? analyzeTyping(ctx, ty) : null;
        let referenceType = ty === null ? ReferenceType.from(name.name, paramType) : null;

        if (name.range != null) {
          const decl: VariableDeclaration = {
            comments: [],
            name: name.name,
            declaredAt: name.range,
            isReadonly: true,
            typeof: paramType ?? referenceType ?? NeverType.never
          };

          paramDeclarations.set(name.name, decl);

          ctx.emitType(name.range, { type: "decl", value: decl });
        }

        params.set(name.name, {
          name: name.name,
          type: paramType,
          isOptional: false,
          reference: referenceType
        });
      }

      const fnCtx: SemanticAnalyzerContext = {
        ...ctx,
      }

      const inferenced = yield* Computation.map(
        analyzeCodeBlock(fnCtx, expr.body.body, { isMutableVariableDeclarationAllowed: true }),
        function* (eff) {
          switch (eff.kind) {
            case WaitDeclare.kind: {
              const ty = paramDeclarations.get(eff.params[0])?.typeof ?? (yield* getVariableType(ctx, eff.params));

              return eff.resume(ty);
              }
              

            default:
              return eff.resume(yield* Computation.yield<Resume<AnalyzeEffect>>(eff.params[0]));
          }
        }
      );

      const t = FunctionType.from([...params.values()], UnionType.from(inferenced.returnTypes.map(([t]) => t)));

      return t;
    }
  }
}

export function analyzeTyping(ctx: SemanticAnalyzerContext, expr: Typing): Type {
  const ty = ctx.readType(expr.range, [expr.id.name]);
  if (ty == null && expr.range) {
    ctx.emitError(new SemanticError({
      kind: "type-not-exists",
      name: [expr.id.name],
      range: expr.range
    }));
  }

  return ty ?? NeverType.never;
}
