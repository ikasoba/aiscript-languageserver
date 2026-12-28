import { simpleComparator } from "sorted-btree";
import { type IType, type Type } from "../type.ts";
import { ReferenceType } from "./ReferenceType.ts";
import { TypeKind } from "./TypeKind.ts";


export class BooleanType implements IType<BooleanType> {
  public readonly type: TypeKind.Boolean = TypeKind.Boolean;
  public readonly actual: boolean | null;

  private constructor(actual: boolean | null) {
    this.actual = actual;
  }

  compare(y: BooleanType): number {
    const a = this.actual, b = y.actual;

    if (a === null && b !== null) return 1;
    if (a !== null && b === null) return -1;
    if (a !== null && b !== null) return simpleComparator(+a, +b);

    return 0;
  }

  isAssignableFrom(y: Type): boolean {
    if (y.type === TypeKind.Never) return true;
    if (y.type !== TypeKind.Boolean) return false;
    return this.actual === null || this.actual === y.actual;
  }

  toString(): string {
    if (this.actual === null) return "bool";

    return this.actual ? "true" : "false";
  }

  apply(_target: ReferenceType, _replacement: Type): Type {
    return this;
  }

  static true = new BooleanType(true);
  static false = new BooleanType(false);
  static all = new BooleanType(null);

  static from(actual: boolean | null): Type {
    return (
      actual === null
        ? BooleanType.all
        : actual
          ? BooleanType.true
          : BooleanType.false
    );
  }
}
