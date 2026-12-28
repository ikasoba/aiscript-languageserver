import { BTree } from "../../internal/sorted-btree.cjs";
import { type Type, type IType, compareType } from "../type.ts";
import type { ReferenceType } from "./ReferenceType.ts";
import { TypeKind } from "./TypeKind.ts";


export interface FunctionParam {
  name: string;
  type: Type | null;
  reference: ReferenceType | null;
  isOptional: boolean;
}

export class FunctionType implements IType<FunctionType> {
  public readonly type: TypeKind.Function = TypeKind.Function;

  params: FunctionParam[];
  returnType: Type;
  #ownedReferences: BTree<ReferenceType, void>;

  private constructor(params: FunctionParam[], returnType: Type) {
    this.params = params;
    this.returnType = returnType;
    this.#ownedReferences = new BTree<ReferenceType, void>(undefined, compareType);
    for (const param of params) {
      if (param.reference != null) {
        this.#ownedReferences.set(param.reference);
      }
    }
  }

  compare(y: FunctionType): number {
    let yParams = y.params.length;

    for (let i = 0; i < this.params.length; i++) {
      const a = this.params[i]!;
      const b = y.params[i];
      if (b === undefined) return 1;
      if (a.type === null && b.type !== null) return 1;
      if (a.type !== null && b.type === null) return -1;
      if (a.type && b.type) {
        const diff = compareType(a.type, b.type);
        if (diff !== 0) return diff;
      }

      yParams--;
    }

    return yParams > 0 ? 1 : yParams < 0 ? -1 : 0;
  }

  public isAssignableFrom(y: Type): boolean {
    if (y.type === TypeKind.Never) return true;
    if (y.type !== TypeKind.Function) return false;

    let yParams = y.params.length;
    for (let i = 0; i < this.params.length; i++) {
      const a = this.params[i]!;
      const b = y.params[i];
      if (b === undefined) return false;
      if (a.type !== null && b.type === null) return false;
      if (a.type && b.type) {
        if (!a.type.isAssignableFrom(b.type)) return false;
      }

      yParams--;
    }

    return yParams === 0;
  }

  apply(target: ReferenceType, replacement: Type, isDirect: boolean): Type {
    const isOwned = this.#ownedReferences.has(target);

    if (isDirect || !isOwned) {
      return new FunctionType(this.params.map(x => {
        if (x.reference?.compare(target) === 0) {
          return { ...x, reference: null, type: replacement };
        } else {
          return x;
        }
      }), this.returnType.apply(target, replacement, false));
    } else {


      return this;
    }
  }

  toString(): string {
    return `@(${this.params.map(x => {
      const arg = x.type ?? x.reference;

      if (arg?.type === TypeKind.Reference) {
        return arg.actual ? `${arg.name}: ${arg.actual}` : `${arg.name}`;
      } else {
        return `${x.name}: ${arg}`;
      }
    }).join(", ")}) => ${this.returnType}`;
  }

  static from(params: FunctionParam[], returnType: Type) {
    return new FunctionType(params, returnType);
  }
}
