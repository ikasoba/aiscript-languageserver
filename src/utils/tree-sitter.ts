import type * as views from "@aiscript-dev/tree-sitter-aiscript/views";
import type { Node } from "web-tree-sitter";

export const isInvalidNode = (x: Node): x is views.InvalidNode => x.isError || x.isMissing;
