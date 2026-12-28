import { simpleComparator } from "sorted-btree";
import { compareType, type IType, type Type } from "../type.ts";
import { ReferenceType } from "./ReferenceType.ts";
import { TypeKind } from "./TypeKind.ts";
import { BTree } from "../../internal/sorted-btree.cjs";


export class NamedType implements IType<NamedType> {
  public readonly type: TypeKind.Named = TypeKind.Named;

  id: string;
  name: string;
  actual: Type;

  #capturesArray: ReferenceType[] | undefined;
  get captures(): ReferenceType[] {
    return this.#capturesArray ??= this.#captures.keysArray();
  }
  
  #captures: BTree<ReferenceType, void>;
  metadata?: {};

  private constructor(id: string, name: string, actual: Type, captures: ReferenceType[], metadata?: {}) {
    this.id = id;
    this.name = name;
    this.actual = actual;
    this.metadata = metadata;
    this.#captures = new BTree<ReferenceType, void>(undefined, compareType);
    for (const x of captures) this.#captures.set(x);
  }

  compare(y: NamedType): number {
    return simpleComparator(this.name, y.name);
  }

  public isAssignableFrom(y: Type): boolean {
    if (y.type === TypeKind.Never) return true;
    if (y.type === TypeKind.Named) return this.id === y.id;

    return this.actual.isAssignableFrom(y);
  }

  toString(): string {
    return `${this.name}`;
  }

  apply(_target: ReferenceType, _replacement: Type): Type {
    return this;
  }

  static from(id: string, name: string, actual: Type, captures: ReferenceType[], metadata?: {}) {
    return new NamedType(id, name, actual, captures, metadata);
  }
}
