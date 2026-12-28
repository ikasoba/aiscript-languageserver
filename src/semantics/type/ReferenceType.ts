import { simpleComparator } from "sorted-btree";
import { type IType,type Type } from "../type.ts";
import { TypeKind } from "./TypeKind.ts";


export class ReferenceType implements IType<ReferenceType> {
  public readonly type: TypeKind.Reference = TypeKind.Reference;

  name: string;
  actual: Type | null;

  private constructor(name: string, actual: Type | null) {
    this.name = name;
    this.actual = actual;
  }

  compare(y: ReferenceType): number {
    return simpleComparator(this.name, y.name);
  }

  public isAssignableFrom(y: Type): boolean {
    if (y.type === TypeKind.Never) return true;
    if (y.type !== TypeKind.Reference) return false;

    return this.name === y.name && (this.actual === null || this.actual.isAssignableFrom(y));
  }

  apply(target: ReferenceType, replacement: Type): Type {
    return this.isAssignableFrom(target) ? replacement : this;
  }

  toString(): string {
    return `/* ref */ ${this.name}`;
  }

  static from(name: string, actual: Type | null) {
    return new ReferenceType(name, actual);
  }
}
