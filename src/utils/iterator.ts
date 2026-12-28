export interface IteratorFunction<T, R = T> {
  (value: T, i: number): R;
}

export interface FolderFunction<T, S> {
  (accumrator: S, value: T, i: number): S;
}

export interface IteratorTypeGuardFunction<T, R extends T> {
  (value: T, i: number): value is R;
}

export class Seq<T> implements Iterable<T> {
  #iterator: Iterable<T>;

  static fromIterator<T>(it: Iterator<T>): Seq<T> {
    return new Seq({ [Symbol.iterator]: () => it });
  }

  constructor(it: Iterable<T>) {
    this.#iterator = it;
  }

  [Symbol.iterator](): Iterator<T, any, any> {
    return this.#iterator[Symbol.iterator]();
  }

  map<R>(fn: IteratorFunction<T, R>): Seq<R> {
    const it = this.#iterator;

    return new Seq({
      *[Symbol.iterator]() {
        let i = 0;
        for (const value of it) {
          yield fn(value, i);
          i++;
        }
      }
    });
  }

  flatMap<R>(fn: IteratorFunction<T, Iterable<R>>): Seq<R> {
    const it = this.#iterator;

    return new Seq({
      *[Symbol.iterator]() {
        let i = 0;
        for (const value of it) {
          yield* fn(value, i);
          i++;
        }
      }
    });
  }

  filter(fn: IteratorFunction<T, boolean>): Seq<T>;
  filter<R extends T>(fn: IteratorTypeGuardFunction<T, R>): Seq<R>;
  filter(fn: IteratorFunction<T, boolean>): Seq<T> {
    const it = this.#iterator;

    return new Seq({
      *[Symbol.iterator]() {
        let i = 0;
        for (const value of it) {
          if (fn(value, i)) yield value;
          i++;
        }
      }
    });
  }

  reduce<S>(fn: FolderFunction<T, S>, initialState: S): S;
  reduce<S>(fn: FolderFunction<T, S | undefined>, initialState?: S | undefined): S | undefined;
  reduce<S>(fn: FolderFunction<T, S | undefined>, initialState?: S | undefined): S | undefined {
    let i = 0, state = initialState;
    for (const value of this.#iterator) {
      state = fn(state, value, i);
      i++;
    }

    return state;
  }
}
