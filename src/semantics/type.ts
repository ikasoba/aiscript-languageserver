
import { simpleComparator } from "sorted-btree";
import { StringType } from "./type/StringType.ts";
import type { NumberType } from "./type/NumberType.ts";
import { NeverType } from "./type/NeverType.ts";
import type { BooleanType } from "./type/BooleanType.ts";
import type { NullType } from "./type/NullType.ts";
import type { ObjectType } from "./type/ObjectType.ts";
import type { RecordType } from "./type/RecordType.ts";
import type { ArrayType } from "./type/ArrayType.ts";
import type { UnionType } from "./type/UnionType.ts";
import type { NamedType } from "./type/NamedType.ts";
import type { ReferenceType } from "./type/ReferenceType.ts";
import type { FunctionType } from "./type/FunctionType.ts";
import { TypeKind } from "./type/TypeKind.ts";

export interface IType<T extends IType<T>> {
  compare(y: T): number;
  isAssignableFrom(y: Type): boolean;
  apply(target: ReferenceType, replacement: Type, isDirect: boolean): Type;
  toString(): string;
}
export type Type =
  | NeverType
  | NullType
  | BooleanType
  | NumberType
  | StringType
  | ObjectType
  | RecordType
  | ArrayType
  | UnionType
  | NamedType
  | ReferenceType
  | FunctionType
  ;

const TypeKindCategory = {
  [TypeKind.Never]: 0,
  [TypeKind.Null]: 1,
  [TypeKind.Boolean]: 2,
  [TypeKind.Number]: 3,
  [TypeKind.String]: 4,
  [TypeKind.Object]: 5,
  [TypeKind.Record]: 6,
  [TypeKind.Array]: 7,
  [TypeKind.Union]: 8,
  [TypeKind.Named]: 9,
  [TypeKind.Reference]: 10,
  [TypeKind.Function]: 11,
} as const;


export type SameTypePair<T extends Type> = T extends unknown ? [T["type"], T, T] : never;

export const expectSameType = (pair: [Type, Type]): SameTypePair<Type> | null => {
  if (pair[0].type === pair[1].type)
    return [pair[0].type, ...pair] satisfies [Type["type"], Type, Type] as SameTypePair<Type>;
  else return null;
}

export const compareSameType = <T extends IType<T>>(a: T, b: T) => a.compare(b);

export const compareType = (a: Type, b: Type): number => {
  const pair = expectSameType([a, b]);
  if (pair === null) {
    return simpleComparator(TypeKindCategory[a.type], TypeKindCategory[b.type]);
  }

  return compareSameType(a, b);
}

export const isAssignableFrom = (dst: Type, src: Type): boolean => {
  return dst.isAssignableFrom(src);
};
export { NeverType };

