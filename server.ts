#!/usr/bin/env node

import { wasmBinaryURL } from "@aiscript-dev/tree-sitter-aiscript";
import { readFile } from "fs/promises";
import { fileURLToPath } from "url";
import { Parser as TreeSitterParser, Language } from "web-tree-sitter";
import { parseModule } from "./src/analysis/parser/block.ts";
import {
  createConnection,
  Diagnostic,
  DiagnosticSeverity,
  ProposedFeatures,
  TextDocuments,
  TextDocumentSyncKind,
  type InitializeResult,
} from "vscode-languageserver/node.js";
import type { Point, Tree } from "web-tree-sitter";
import { TextDocument } from "vscode-languageserver-textdocument";
import { ParserError } from "./src/analysis/errors/parser.ts";
import type { SemanticError } from "./src/analysis/errors/semantic.ts";
import { analyzeCodeBlock, WaitDeclare, type SemanticAnalyzerContext } from "./src/analysis/semantic/SemanticAnalyzer.ts";
import { Console } from "node:console";
import { open } from "node:fs/promises";
import { comparePosition, makeSourceRange, type SourceRange } from "./src/analysis/ast/document.ts";
import { type Type } from "./src/semantics/type.ts";
import type { InferencedBlock, VariableDeclaration } from "./src/analysis/semantic/context.ts";
import { BTree } from "./src/internal/sorted-btree.cjs";
import { StandardTypes } from "./src/environment/typing.ts";
import { TypeKind } from "./src/semantics/type/TypeKind.ts";
import { Computation } from "./src/utils/computation.ts";
import { Writable } from "node:stream";

await TreeSitterParser.init();

const language = await Language.load(
  await readFile(fileURLToPath(wasmBinaryURL)).then(x => new Uint8Array(x.buffer, x.byteOffset, x.byteLength))
);

const parser = new TreeSitterParser().setLanguage(language);

const server = createConnection(ProposedFeatures.all);

server.onInitialize(() => {
  server.console.log("initialize");

  return {
    capabilities: {
      diagnosticProvider: {
        workspaceDiagnostics: false,
        interFileDependencies: true,
      },
      hoverProvider: true,
      textDocumentSync: {
        change: TextDocumentSyncKind.Incremental,
        openClose: true,
      },
    }
  } satisfies InitializeResult;
});

server.onInitialized(() => {
  server.console.log("initialized");

  return;
})

interface DocumentContext {
  tree: Tree | null;
  inferenced: InferencedBlock | null;
  hoverIndex: BTree<Point, { type: "type"; value: Type } | { type: "decl"; value: VariableDeclaration; } | null> | null;
}

const textDocuments = new TextDocuments(TextDocument);

const contexts = new Map<string, DocumentContext>;

async function openLogger() {
  const logPath = process.env.AISCRIPT_LOG;
  
  if (logPath) {
    const fd = await open(logPath, "w+");
    const w = fd.createWriteStream();
    return new Console(w, w);
  } else {
    return new Console(new Writable({ write(_0, _1, cb) { cb(null); } }));
  }
}

const logger = await openLogger();

async function analyze(ctx: DocumentContext, uri: string) {
  if (!ctx.tree) return;

  const errors: (ParserError | SemanticError)[] = [];

  ctx.hoverIndex = new BTree(undefined, comparePosition);

  const actx: SemanticAnalyzerContext = {
    uri,
    emitError: x => errors.push(x),
    emitLog: (...args: unknown[]) => {
      logger.log(new Date().toLocaleString(), ...args);
    },
    readType(_range, name) {
      if (name.length === 1) return StandardTypes.get(name[0]!) ?? null;

      return null;
    },
    emitType(range, type) {
      if (!range) return;

      ctx.hoverIndex?.set({
        column: range.range.endPosition.column + 1,
        row: range.range.endPosition.row
      }, null);

      ctx.hoverIndex?.set(range.range.startPosition, type);
      ctx.hoverIndex?.set(range.range.endPosition, type);
    },
  };

  const result = parseModule(actx, ctx.tree.copy());
  const diagnostics: Diagnostic[] = [];

  if (result) {
    let res = Computation.do(analyzeCodeBlock(actx, result, { isMutableVariableDeclarationAllowed: true }));
    loop: while (!res.done) {
      switch (res.kind) {
        case WaitDeclare.kind:
          res = res.resume(null)
          break

        default: break loop
      }
    }

    if (!res.done) {
      actx.emitLog("FAIL", res, ctx.hoverIndex.toArray());
    } else {
      const block = res.value;

      actx.emitLog("OK", block, ctx.hoverIndex.toArray());

      ctx.inferenced = block;
    }
  }

  for (const err of errors) {
    let range: SourceRange | undefined;
    let message: string;
    let severity: DiagnosticSeverity = DiagnosticSeverity.Warning;

    if (err instanceof ParserError) {
      const { node, ...data } = err.detail ?? {};
      message = `${data.kind.description} ${"expected" in data ? data.expected : node?.type} ${JSON.stringify(data)}`;
      range = node && makeSourceRange(uri, node);
    } else {
      range = err.detail.range;
      message = `${err.detail.kind}`
      severity = DiagnosticSeverity.Error;
    }

    diagnostics.push({
      severity,
      message,
      range: {
        start: {
          character: range?.range.startPosition.column ?? 0,
          line: range?.range.startPosition.row ?? 0
        },
        end: {
          character: range?.range.endPosition.column ?? 0,
          line: range?.range.endPosition.row ?? 0
        }
      }
    })
  }

  await server.sendDiagnostics({
    uri,
    diagnostics
  });
}

textDocuments.onDidOpen(async req => {
  const ctx: DocumentContext = {
    tree: parser.parse(req.document.getText()),
    inferenced: null,
    hoverIndex: null
  };

  contexts.set(req.document.uri, ctx);

  server.console.log("open");

  await analyze(ctx, req.document.uri);
});

textDocuments.onDidChangeContent(async req => {
  const ctx = contexts.get(req.document.uri);
  if (ctx == null) return;

  server.console.log("change");

  ctx.tree = parser.parse(req.document.getText());

  await analyze(ctx, req.document.uri);
});

textDocuments.listen(server);

server.onHover(async req => {
  const ctx = contexts.get(req.textDocument.uri);
  if (ctx == null || ctx.inferenced == null) return;

  let entry: { type: "decl"; value: VariableDeclaration } | { type: "type"; value: Type } | undefined;

  if (entry == null) {
    const p: Point = {
      column: req.position.character,
      row: req.position.line
    }

    const pair = ctx.hoverIndex?.getPairOrNextHigher(p);

    entry = pair?.[1] ?? undefined;
  }

  if (entry?.type == "decl") {
    const decl = entry.value;

    const contents: string[] = [];
    const comments = decl.comments?.map(x => x.type === "text" ? x.value : `@${x.name} ${x.value}`) ?? [];

    if (decl.typeof.type === TypeKind.Named && decl.typeof.metadata && "declaration" in decl.typeof.metadata && decl.typeof.metadata.declaration === decl) {
      contents.push(
        "```aiscript",
        `${decl.isReadonly ? "let" : "var"} ${decl.name} = ${decl.typeof.actual}`,
        "```",
      )
    } else {
      contents.push(
        "```aiscript",
        `${decl.isReadonly ? "let" : "var"} ${decl.name} = ${decl.typeof}`,
        "```",
      )
    }

    return {
      contents: [
        ...contents,
        ...comments
      ].join("\n")
    }
  } else {
    const ty = entry?.value;
    if (!ty) return;

    return {
      contents: [
        "```aiscript",
        `type = ${ty}`,
        "```",
      ].join("\n")
    }
  }
})

server.listen();
