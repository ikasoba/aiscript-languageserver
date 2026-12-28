// AI 製（Hermes Agent が作成）。仕様のゴールを表すテストで、未実装の箇所は失敗するのが想定どおり。
// 既存の type.test.ts とは別の、仕様を固定するためのファイル。
// 型システムのゴール仕様テスト
// 目的: src/semantics/type.ts がこの仕様を満たすことを確認する。
// 現時点では未修正の箇所に対応するテストが失敗する想定。
// 実行: npx vitest run src/semantics/type.goal.test.ts

import { describe, expect, test } from "vitest";
import { compareType, isAssignableFrom, type Type } from "./type.ts";
import { BooleanType } from "./type/BooleanType.ts";
import { NumberType } from "./type/NumberType.ts";
import { StringType } from "./type/StringType.ts";
import { ArrayType } from "./type/ArrayType.ts";
import { NullType } from "./type/NullType.ts";
import { ObjectType } from "./type/ObjectType.ts";
import { RecordType } from "./type/RecordType.ts";
import { UnionType } from "./type/UnionType.ts";
import { TypeKind } from "./type/TypeKind.ts";

const S = (x: string | null): Type => StringType.from(x);
const N = (x: number | null): Type => NumberType.from(x);
const B = (x: boolean | null): Type => BooleanType.from(x);
const O = (entries: [string, Type][]): Type => ObjectType.from(entries);
const U = (...ts: Type[]): Type => UnionType.from(ts);

// 比較と代入可能性の検査に使う標本（種類・リテラル・構造・共用体を広くカバー）
const samples: [string, Type][] = [
  ["string", S(null)],
  ["string \"a\"", S("a")],
  ["string \"b\"", S("b")],
  ["number", N(null)],
  ["number 1", N(1)],
  ["number 2", N(2)],
  ["boolean", B(null)],
  ["boolean true", B(true)],
  ["null", NullType.null],
  ["{}", O([])],
  ["{a: \"b\"}", O([["a", S("b")]])],
  ["{a: \"c\"}", O([["a", S("c")]])],
  ["{a: string}", O([["a", S(null)]])],
  ["{a: number}", O([["a", N(null)]])],
  ["{b: 1}", O([["b", N(1)]])],
  ["{a: 1}", O([["a", N(1)]])],
  ["{a: \"b\", x: 1}", O([["a", S("b")], ["x", N(1)]])],
  ["string[]", ArrayType.from(S(null))],
  ["\"a\"[]", ArrayType.from(S("a"))],
  ["union{1,2}", U(N(1), N(2))],
  ["union{3,4}", U(N(3), N(4))],
  ["union{1,3}", U(N(1), N(3))],
  ["union(string,number)", U(S(null), N(null))],
  ["union(\"a\",1)", U(S("a"), N(1))],
];

// 「同じ型である」ことを表すための比較結果（0）を取るための正規化済みの構築
const sameTypeCases: [string, Type, Type][] = [
  ["union は要素の順序に依らない", U(N(1), N(2)), U(N(2), N(1))],
  ["union は重複を含まない", U(N(1), N(1), N(2)), U(N(1), N(2))],
  ["object はエントリの順序に依らない", O([["a", S("b")], ["b", N(1)]]), O([["b", N(1)], ["a", S("b")]])],
];

describe("比較（同一性のための全順序）", () => {
  test("反対称性: compare(a,b) と compare(b,a) は符号が逆", () => {
    for (const [na, a] of samples) {
      for (const [nb, b] of samples) {
        expect(
          Math.sign(compareType(a, b)) + Math.sign(compareType(b, a)),
          `${na} vs ${nb}`,
        ).toBe(0);
      }
    }
  });

  test("推移性: a<=b かつ b<=c なら a<=c", () => {
    for (const [na, a] of samples) {
      for (const [nb, b] of samples) {
        for (const [nc, c] of samples) {
          if (compareType(a, b) <= 0 && compareType(b, c) <= 0) {
            expect(compareType(a, c) <= 0, `${na} <= ${nb} <= ${nc}`).toBe(true);
          }
        }
      }
    }
  });

  test("0 は同一型のときだけ（異なる型は 0 にならない）", () => {
    for (const [na, a] of samples) {
      for (const [nb, b] of samples) {
        if (na === nb) continue;
        expect(compareType(a, b), `${na} vs ${nb}`).not.toBe(0);
      }
    }
  });

  test.each(sameTypeCases)("同じ型を別の順序で構築すると 0: %s", (_, a, b) => {
    expect(compareType(a, b)).toBe(0);
  });

  test("異なる共用体は 0 にならない", () => {
    expect(compareType(U(N(1), N(2)), U(N(3), N(4)))).not.toBe(0);
    expect(compareType(U(N(1), N(2)), U(N(1), N(3)))).not.toBe(0);
  });

  test("キーが相手に無いオブジェクトも反対称", () => {
    expect(
      Math.sign(compareType(O([["a", N(1)]]), O([["b", N(1)]]))) +
        Math.sign(compareType(O([["b", N(1)]]), O([["a", N(1)]]))),
    ).toBe(0);
  });

  test("異なる種類の型は比較可能で、代入可能性には使われない", () => {
    expect(compareType(S(null), N(null))).not.toBe(0);
    expect(isAssignableFrom(N(null), S("a"))).toBe(false);
    expect(isAssignableFrom(S(null), N(1))).toBe(false);
  });
});

describe("代入可能性（isAssignableFrom）", () => {
  test("反射性: どの型も自分に代入可能", () => {
    for (const [na, a] of samples) {
      expect(isAssignableFrom(a, a), na).toBe(true);
    }
  });

  test("推移性: a<-b かつ b<-c なら a<-c", () => {
    const violations: string[] = [];
    for (const [na, a] of samples) {
      for (const [nb, b] of samples) {
        for (const [nc, c] of samples) {
          if (isAssignableFrom(a, b) && isAssignableFrom(b, c) && !isAssignableFrom(a, c)) {
            violations.push(`${na} <- ${nb} <- ${nc}`);
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });

  test("プリミティブ: string は任意の string リテラルを受け入れ、逆は不可", () => {
    expect(isAssignableFrom(S(null), S("a"))).toBe(true);
    expect(isAssignableFrom(S("a"), S(null))).toBe(false);
    expect(isAssignableFrom(S("a"), S("b"))).toBe(false);
  });

  test("オブジェクト: 幅の部分型（余分なキーは可）と、キーの欠落は不可", () => {
    expect(isAssignableFrom(O([["a", S(null)]]), O([["a", S("b")], ["x", N(1)]]))).toBe(true);
    expect(isAssignableFrom(O([["a", S("b")]]), O([["a", S(null)]]))).toBe(false);
    expect(isAssignableFrom(O([["a", S("b")], ["x", N(1)]]), O([["a", S("b")]]))).toBe(false);
  });

  test("配列: 要素の型に対して共変", () => {
    expect(isAssignableFrom(ArrayType.from(S(null)), ArrayType.from(S("a")))).toBe(true);
    expect(isAssignableFrom(ArrayType.from(S("a")), ArrayType.from(S(null)))).toBe(false);
  });

  test("共用体（右辺が単一型）: いずれかの要素に代入可能なら可", () => {
    expect(isAssignableFrom(U(S(null), N(null)), S("a"))).toBe(true);
    expect(isAssignableFrom(U(S("a"), N(1)), S("b"))).toBe(false);
  });

  test("共用体（右辺も共用体）: 右辺の各要素が左辺のどれかに代入可能", () => {
    // 左辺の string が右辺の "a" を受け入れる
    expect(isAssignableFrom(U(S(null), N(null)), U(S("a"), N(1)))).toBe(true);
    expect(isAssignableFrom(U(N(1), N(2)), U(N(1), N(2), N(3)))).toBe(false);
    expect(isAssignableFrom(U(S("a"), S("c")), U(S("a"), S("b"), S("c")))).toBe(false);
    expect(isAssignableFrom(U(S("a"), S("b"), S("c")), U(S("c"), S("d"), S("e")))).toBe(false);
  });

  test("Record: キーが string なら全エントリ、特定キーならそのキーだけを検査", () => {
    expect(isAssignableFrom(RecordType.from(S(null), N(null)), O([["a", N(1)], ["b", N(2)]]))).toBe(true);
    expect(isAssignableFrom(RecordType.from(S(null), N(null)), O([["a", S("x")]]))).toBe(false);
    expect(isAssignableFrom(RecordType.from(S("a"), N(null)), O([["b", N(1)]]))).toBe(false);
    expect(isAssignableFrom(RecordType.from(S("a"), N(null)), O([["a", N(1)]]))).toBe(true);
  });
});

describe("空の共用体と Never", () => {
  const never = U();

  test("空の共用体は Never（種類 TypeKind.Never）になる", () => {
    expect(never.type).toBe(TypeKind.Never);
  });

  test("Never はどの型にも代入不可（Never 自身を除く）", () => {
    for (const [na, a] of samples) {
      expect(isAssignableFrom(never, a), na).toBe(false);
    }
  });

  test("Never はどの型にも代入可能", () => {
    for (const [na, a] of samples) {
      expect(isAssignableFrom(a, never), na).toBe(true);
    }
  });

  test("Never に 1 要素を足すと、その要素と同じ型", () => {
    expect(compareType(U(N(1), never), N(1))).toBe(0);
  });
});

describe("未決事項（仕様が決まったら有効化する）", () => {
  test.skip("Record<\"a\", number> は {} を受け入れるか（キー欠落の扱い）", () => {});
  test.skip("Named 型は名前だけで同一とみなすか（actual を含めるか）", () => {});
  test.skip("StringType.compare の向き（all を小さい側とする規則）の明文化", () => {});
});
