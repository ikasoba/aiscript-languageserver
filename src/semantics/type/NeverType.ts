import { type IType, type Type } from "../type.ts";
import { ReferenceType } from "./ReferenceType.ts";
import { TypeKind } from "./TypeKind.ts";


export class NeverType implements IType<NeverType> {
  public readonly type: TypeKind.Never = TypeKind.Never;

  private constructor() { }

  compare(_: NeverType): number {
    return 0;
  }

  isAssignableFrom(y: Type): boolean {
    return y.type === TypeKind.Never;
  }

  toString(): string {
    return "never";
  }

  apply(_target: ReferenceType, _replacement: Type): Type {
    return this;
  }

  static never = new NeverType();
}
