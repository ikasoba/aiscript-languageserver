import { simpleComparator } from "sorted-btree";
import { type IType, type Type } from "../type.ts";
import { ReferenceType } from "./ReferenceType.ts";
import { TypeKind } from "./TypeKind.ts";


export class NumberType implements IType<NumberType> {
  public readonly type: TypeKind.Number = TypeKind.Number;
  public readonly actual: number | null;

  private constructor(actual: number | null) {
    this.actual = actual;
  }

  compare(y: NumberType): number {
    const a = this.actual, b = y.actual;

    if (a === null && b !== null) return 1;
    if (a !== null && b === null) return -1;
    if (a !== null && b !== null) return simpleComparator(a, b);

    return 0;
  }

  isAssignableFrom(y: Type): boolean {
    if (y.type === TypeKind.Never) return true;
    if (y.type !== TypeKind.Number) return false;
    return this.actual === null || this.actual === y.actual;
  }

  toString(): string {
    if (this.actual === null) return "num";

    return JSON.stringify(this.actual);
  }

  apply(_target: ReferenceType, _replacement: Type): Type {
    return this;
  }

  static all = new NumberType(null);

  static from(actual: number | null): Type {
    return actual === null ? NumberType.all : new NumberType(actual);
  }
}
