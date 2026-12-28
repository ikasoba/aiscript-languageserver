import { simpleComparator } from "sorted-btree";
import { type IType, type Type } from "../type.ts";
import { ReferenceType } from "./ReferenceType.ts";
import { TypeKind } from "./TypeKind.ts";


export class StringType implements IType<StringType> {
  public readonly type: TypeKind.String = TypeKind.String;
  public readonly actual: string | null;

  private constructor(actual: string | null) {
    this.actual = actual;
  }

  compare(y: StringType): number {
    const a = this.actual, b = y.actual;

    if (a === null && b !== null) return 1;
    if (a !== null && b === null) return -1;
    if (a !== null && b !== null) return simpleComparator(a, b);

    return 0;
  }

  isAssignableFrom(y: Type): boolean {
    if (y.type === TypeKind.Never) return true;
    if (y.type !== TypeKind.String) return false;
    return this.actual === null || this.actual === y.actual;
  }

  toString(): string {
    if (this.actual === null) return "str";

    return JSON.stringify(this.actual);
  }

  apply(_target: ReferenceType, _replacement: Type): Type {
    return this;
  }

  static all = new StringType(null);

  static from(actual: string | null): Type {
    return actual === null ? StringType.all : new StringType(actual);
  }
}
