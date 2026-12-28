import type { ParserError } from "../errors/parser.ts";

export interface ParserContext {
  uri: string;
  emitError: (err: ParserError) => void;
}

export interface AnalysisContext extends ParserContext {}
