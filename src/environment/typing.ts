import type { Type } from "../semantics/type.ts";
import { BooleanType } from "../semantics/type/BooleanType.ts";
import { NumberType } from "../semantics/type/NumberType.ts";
import { StringType } from "../semantics/type/StringType.ts";

export const StandardTypes = new Map<string, Type>([
  ["str", StringType.all],
  ["num", NumberType.all],
  ["bool", BooleanType.all],
]);
