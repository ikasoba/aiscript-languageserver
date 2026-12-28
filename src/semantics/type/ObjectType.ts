import { simpleComparator } from "sorted-btree";
import { BTree } from "../../internal/sorted-btree.cjs";
import { type IType,type Type, compareType } from "../type.ts";
import { ReferenceType } from "./ReferenceType.ts";
import { TypeKind } from "./TypeKind.ts";


export class ObjectType implements IType<ObjectType> {
  public readonly type: TypeKind.Object = TypeKind.Object;

  #properties: BTree<string, Type>;
  private constructor(properties: BTree<string, Type>) {
    this.#properties = properties;
  }

  [Symbol.iterator]() {
    return this.#properties.entries();
  }

  public get(name: string): Type | undefined { return this.#properties.get(name); }
  public has(name: string): boolean { return this.#properties.has(name); }
  public get size(): number {
    return this.#properties.size;
  }

  public keys(): Iterable<string> {
    return this.#properties.keys();
  }

  public values(): Iterable<Type> {
    return this.#properties.values();
  }

  compare(y: ObjectType): number {
    const a = this.#properties.subtract(y.#properties);
    const b = y.#properties.subtract(this.#properties);

    for (const [xk, xv] of a.entries()) {
      for (const [yk, yv] of b.entries()) {
        const diff = simpleComparator(xk, yk) || compareType(xv, yv);
        if (diff !== 0) return diff;
      }
    }

    const diff = this.#properties.diffAgainst(y.#properties, undefined, undefined, (_, a, b) => {
      const diff = compareType(a, b);
      if (diff !== 0) return { break: diff };

      return;
    }) ?? 0;

    return diff || simpleComparator(a.size, b.size);
  }

  isAssignableFrom(y: Type): boolean {
    if (y.type === TypeKind.Never) return true;
    if (y.type !== TypeKind.Object) return false;

    for (const [k, at] of this.#properties.entries()) {
      const bt = y.#properties.get(k);
      if (bt === undefined) return false;

      if (!at.isAssignableFrom(bt)) return false;
    }

    return true;
  }

  apply(target: ReferenceType, replacement: Type): Type {
    return new ObjectType(this.#properties.mapValues(x => x.apply(target, replacement, false)));
  }

  toString(): string {
    return "{ " + [...this.#properties.entries()].map(([k, t]) => `${k}: ${t.toString()}`).join(", ") + " }";
  }

  static from(entries: Iterable<[string, Type]>): Type {
    const props = new BTree<string, Type>([...entries]);

    return new ObjectType(props);
  }
}
