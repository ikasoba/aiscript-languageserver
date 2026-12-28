import { simpleComparator } from "sorted-btree";
import { BTree } from "../../internal/sorted-btree.cjs";
import { NeverType, type IType, type Type, compareType } from "../type.ts";
import { ReferenceType } from "./ReferenceType.ts";
import { TypeKind } from "./TypeKind.ts";


export class UnionType implements IType<UnionType> {
  public readonly type: TypeKind.Union = TypeKind.Union;
  get types() {
    return this.#typesMemo ??= this.#types.keysArray();
  }

  #typesMemo: Type[] | undefined;
  #types: BTree<Type, void>;

  private constructor(types: BTree<Type, void>) {
    this.#types = types;
  }

  public union(y: UnionType): UnionType {
    return new UnionType(this.#types.union(y.#types, () => { }));
  }

  public subtract(y: UnionType): UnionType {
    return new UnionType(this.#types.subtract(y.#types));
  }

  [Symbol.iterator](): Iterable<Type> { return this.#types.keys(); }

  compare(y: UnionType): number {
    const a = this.#types.subtract(y.#types);
    const b = y.#types.subtract(this.#types);

    for (const x of a.keys()) {
      for (const y of b.keys()) {
        const diff = compareType(x, y);
        if (diff !== 0) return diff;
      }
    }

    return simpleComparator(a.size, b.size);
  }

  apply(target: ReferenceType, replacement: Type): Type {
    return new UnionType(this.#types.clone().without(target).with(replacement));
  }

  toString(): string {
    return [...this.#types.keys()].map(x => x.toString()).join(" | ");
  }

  public isAssignableFrom(y: Type): boolean {
    if (y.type === TypeKind.Never) return true;

    switch (y.type) {
      case TypeKind.Union: {
        const b = y.#types.subtract(this.#types);

        return Iterator.from(b.keys()).every(y => Iterator.from(this.#types.keys()).some(x => x.isAssignableFrom(y)));
      }

      default:
        return Iterator.from(this.#types.keys()).some(x => x.isAssignableFrom(y));
    }
  }

  static from(types: Type[]): Type {
    let arr = new BTree<Type, void>(undefined, compareType);

    for (const ty of types) {
      if (ty.type === TypeKind.Union) {
        arr = arr.union(ty.#types, () => { });
      } else if (ty.type === TypeKind.Never) {
        continue;
      } else {
        arr.set(ty);
      }
    }


    if (arr.size === 1) return [...arr.keys()][0]!;
    if (arr.size === 0) return NeverType.never;

    arr.freeze();

    return new UnionType(arr);
  }
}

