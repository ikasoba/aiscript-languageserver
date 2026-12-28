import { type IType, type Type, compareType } from "../type.ts";
import { ReferenceType } from "./ReferenceType.ts";
import { TypeKind } from "./TypeKind.ts";


export class ArrayType implements IType<ArrayType> {
  public readonly type: TypeKind.Array = TypeKind.Array;

  value: Type;

  private constructor(value: Type) {
    this.value = value;
  }

  compare(y: ArrayType): number {
    return compareType(this.value, y.value);
  }

  public isAssignableFrom(y: Type): boolean {
    if (y.type === TypeKind.Never) return true;
    if (y.type !== TypeKind.Array) return false;

    return this.value.isAssignableFrom(y.value);
  }

  toString(): string {
    return `arr<${this.value.toString()}>`;
  }

  apply(target: ReferenceType, replacement: Type): Type {
    return new ArrayType(this.value.apply(target, replacement, false));
  }

  static from(value: Type): Type {
    return new ArrayType(value);
  }
}
