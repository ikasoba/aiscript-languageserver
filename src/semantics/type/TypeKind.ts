export class TypeKind {
  static readonly String: unique symbol = Symbol("String");
  static readonly Number: unique symbol = Symbol("Number");
  static readonly Boolean: unique symbol = Symbol("Boolean");
  static readonly Null: unique symbol = Symbol("Null");
  static readonly Never: unique symbol = Symbol("Never");
  static readonly Object: unique symbol = Symbol("Object");
  static readonly Record: unique symbol = Symbol("Record");
  static readonly Array: unique symbol = Symbol("Array");
  static readonly Union: unique symbol = Symbol("Union");
  static readonly Named: unique symbol = Symbol("Named");
  static readonly Reference: unique symbol = Symbol("Reference");
  static readonly Function: unique symbol = Symbol("Function");
}

export declare namespace TypeKind {
  export type All = Extract<typeof TypeKind[keyof typeof TypeKind], symbol>;
  export type String = typeof TypeKind.String;
  export type Number = typeof TypeKind.Number;
  export type Boolean = typeof TypeKind.Boolean;
  export type Null = typeof TypeKind.Null;
  export type Never = typeof TypeKind.Never;
  export type Object = typeof TypeKind.Object;
  export type Record = typeof TypeKind.Record;
  export type Array = typeof TypeKind.Array;
  export type Union = typeof TypeKind.Union;
  export type Named = typeof TypeKind.Named;
  export type Reference = typeof TypeKind.Reference;
  export type Function = typeof TypeKind.Function;
}
