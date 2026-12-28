import type { Comment } from "./document.ts";

function* readComment(text: string) {
  if (text.startsWith("//")) {
    yield text.replace(/^\/\/\s+/, "");
    return;
  }
  if (text.startsWith("/*")) {
    yield* text.replace(/^\/\*+\s+/, "").replace(/\*\/$/m, "").split(/[\r\n]/).map(x => x.replace(/^\s*\*+/, ""));
    return;
  }

  yield text;
}

export function* parseComment(text: string): Iterable<Comment> {
  let indent: string | undefined;

  for (let line of readComment(text)) {
    if (indent === undefined) {
      indent = line.match(/^(\s*)/)?.[1] ?? "";
    }
    if (indent !== undefined) {
      line = line.startsWith(indent) ? line.slice(indent.length) : line;
    }

    const m = line.match(/@([a-zA-Z_0-9:-]+)\s*(.*)/);
    if (m) {
      yield { type: "annotation", name: m[1]!, value: m[2]! }
    } else {
      yield { type: "text", value: line };
    }
  }
}
