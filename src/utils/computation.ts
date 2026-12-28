export interface Done<T> {
  done: true;
  value: T;
}

export interface EffectFactory<Kind, T extends Resume<T>, P extends unknown[]> { kind: Kind; resume: (...params: P) => T; }
export type EffectFactoryOf<T> = EffectFactory<EffectFactory.Kind<T>, EffectFactory.Resume<T>, EffectFactory.FactoryParameters<T>>;

export namespace EffectFactory {
  export type Kind<T> = T extends { kind: infer R } ? R : never;
  export type ReturnType<T> = T extends { result?: infer _ } ? { [K in keyof T]-?: T[K]; }["result"] : never;
  export type Resume<T> = T extends EffectFactory<infer _0, infer b, infer _1> ? b : never;
  export type Parameters<T> = T extends { params: infer R extends unknown[] } ? R : never;
  export type FactoryParameters<T> = T extends EffectFactory<infer _0, infer _1, infer R> ? R : never;
}

export const resume = <E>(resume: Resume<E>): Resume<E> => resume;

export type Resume<T> = {
  kind: EffectFactory.Kind<T>,
  params: EffectFactory.Parameters<T>,
  result?: EffectFactory.ReturnType<T>;
};

export type Computation<R, E> = Generator<Resume<E>, R, void>;

export interface Resumed<T, R, E> {
  done: false;
  raw: T;
  kind: EffectFactory.Kind<T>;
  params: EffectFactory.Parameters<T>;
  resume: (value: EffectFactory.ReturnType<T>) => Compute<R, E>;
}

type Resumed_<T, R, E> = T extends unknown ? Resumed<T, R, E> : never;

export type Compute<R, E> = Resumed_<E, R, E> | Done<R>;

function resumed<T, R, E>(x: Resume<T>, f: (value: EffectFactory.ReturnType<T>) => Compute<R, E>): Resumed_<T, R, E>;
function resumed<T extends Resume<T>, R, E>(x: T, f: (value: EffectFactory.ReturnType<T>) => Compute<R, E>): Resumed<T, R, E> {
  return {
    done: false,
    raw: x,
    kind: x.kind,
    params: x.params,
    resume: f
  }
}

function getResult<T>(x: Resume<T>): EffectFactory.ReturnType<T> {
  return x.result!;
}
function _yield<T>(x: Resume<T>): Computation<EffectFactory.ReturnType<T>, T>;
function _yield<T extends Resume<T>>(x: T): Computation<EffectFactory.ReturnType<T>, T>;
function* _yield<T>(x: Resume<T>): Computation<EffectFactory.ReturnType<T>, T> {
  yield x;
  if (!("result" in x)) throw new Error("computation generator resumed before resolve result.");
  
  return getResult(x);
}

export const Computation = {
  yield: _yield,
  do<R, E>(g: Computation<R, E>): Compute<R, E> {
    let result = g.next();
    while (!result.done) {
      const value = result.value;
      return resumed(value, x => { value.result = x; return Computation.do(g); });
    }

    return { done: true, value: result.value }
  },
  apply<A, B, E>(g: Computation<A, E>, f: (a: A) => B): Compute<B, E> {
    return Computation.do(function*() {
      return f(yield* g);
    }())
  },
  then<A, B, E>(g: Computation<A, E>, f: (a: A) => Computation<B, E>): Compute<B, E> {
    return Computation.do(function*() {
      return yield* f(yield* g);
    }())
  },
  map<A, E>(g: Computation<A, E>, f: (e: Resumed_<E, A, E>) => Computation<Compute<A, E>, E>): Computation<A, E> {
    return function*() {
      let res = Computation.do(g);
      while (!res.done) {
        res = yield* f(res);
      }

      return res.value;
    }();
  }
}
