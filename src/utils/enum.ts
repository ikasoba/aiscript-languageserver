export const defineEnum: {
  <T extends {}>(keys: Extract<keyof T, string>[]): T;
  (keys: string[]): Record<string, number>;
} = (keys: string[]) => Object.fromEntries(keys.map((x, i) => [x, i] as const));

export type Enum<T extends string[]> =
  UnionToIntersection<{
    [K in keyof T]: K extends `${infer I extends number}` ? { [_ in T[K]]: I } : never;
  }[number]>
  ;

export type UnionToIntersection<U> =
  (U extends unknown ? ((_: U) => never) : never) extends ((_: infer R) => never) ? R : never;

export type ConstEnumOf<T> =
  { [K in Exclude<keyof T, number>]: T[K] }
  ;
