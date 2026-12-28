import { type IType, type Type, compareType } from "../type.ts";
import { ReferenceType } from "./ReferenceType.ts";
import { StringType } from "./StringType.ts";
import { TypeKind } from "./TypeKind.ts";


export class RecordType implements IType<RecordType> {
  public readonly type: TypeKind.Record = TypeKind.Record;

  key: Type;
  value: Type;

  private constructor(key: Type, value: Type) {
    this.key = key;
    this.value = value;
  }

  compare(y: RecordType): number {
    return compareType(this.key, y.key) || compareType(this.value, y.value);
  }

  isAssignableFrom(y: Type): boolean {
    if (y.type === TypeKind.Never) return true;

    switch (y.type) {
      case TypeKind.Object:
        if (this.key.isAssignableFrom(StringType.all)) {
          return Iterator.from(y.values()).every(x => this.value.isAssignableFrom(x));
        } else {
          return Iterator.from(y).every(([k, v]) => this.key.isAssignableFrom(StringType.from(k)) && this.value.isAssignableFrom(v));
        }

      case TypeKind.Record:
        return this.key.isAssignableFrom(y.key) && this.value.isAssignableFrom(y.value);

      default:
        return false;
    }
  }

  toString(): string {
    return `obj<${this.key.toString()}, ${this.value.toString()}>`;
  }

  apply(target: ReferenceType, replacement: Type): Type {
    return new RecordType(this.key.apply(target, replacement, false), this.value.apply(target, replacement, false));
  }

  static from(key: Type, value: Type): Type {
    return new RecordType(key, value);
  }
}
