import { type IType,type Type } from "../type.ts";
import { ReferenceType } from "./ReferenceType.ts";
import { TypeKind } from "./TypeKind.ts";


export class NullType implements IType<NullType> {
  public readonly type: TypeKind.Null = TypeKind.Null;

  private constructor() { }

  compare(_: NullType): number {
    return 0;
  }

  isAssignableFrom(y: Type): boolean {
    return y.type === TypeKind.Never || y.type === TypeKind.Null;
  }

  toString(): string {
    return "null";
  }

  apply(_target: ReferenceType, _replacement: Type): Type {
    return this;
  }

  static null = new NullType();
}
