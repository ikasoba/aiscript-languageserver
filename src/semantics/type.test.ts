import { describe, expect, test } from "vitest";
import { type Type, compareType, isAssignableFrom } from "./type.ts";
import  { BooleanType } from "./type/BooleanType.ts";
import { NumberType } from "./type/NumberType.ts";
import { StringType } from "./type/StringType.ts";
import { ArrayType } from "./type/ArrayType.ts";
import { NullType } from "./type/NullType.ts";
import { ObjectType } from "./type/ObjectType.ts";
import { UnionType } from "./type/UnionType.ts";

describe("semantics/type", () => {
  function expectAssignableFrom<T>(f: (x: T) => Type, a: T, b: T) {
    return expect(isAssignableFrom(f(a), f(b)));
  }
  function expectCompareType<T>(f: (x: T) => Type, a: T, b: T) {
    return expect(compareType(f(a), f(b)));
  }

  describe("assignable T <- T", () => {

    test("string", () => {
      const T = StringType;

      for (const x of "abcdefあいうえお") {
        expectAssignableFrom(T.from, x, x).toBe(true);
        expectAssignableFrom(T.from, x, null).toBe(false);
        expectAssignableFrom(T.from, null, x).toBe(true);

        expectCompareType(T.from, x, x).toBe(0);
        expectCompareType(T.from, x, null).toBe(-1);
        expectCompareType(T.from, null, x).toBe(1);
      }

      expectAssignableFrom(T.from, null, null).toBe(true);
      expectCompareType(T.from, null, null).toBe(0);
    });

    test("number", () => {
      const T = NumberType;

      for (let i = -10; i <= 10; i++) {
        expectAssignableFrom(T.from, i, i).toBe(true);
        expectAssignableFrom(T.from, i - 1, i).toBe(false);
        expectAssignableFrom(T.from, i + 1, i).toBe(false);
        expectAssignableFrom(T.from, i, null).toBe(false);
        expectAssignableFrom(T.from, null, i).toBe(true);

        expectCompareType(T.from, i, i).toBe(0);
        expectCompareType(T.from, i - 1, i).toBe(-1);
        expectCompareType(T.from, i + 1, i).toBe(1);
        expectCompareType(T.from, i, null).toBe(-1);
        expectCompareType(T.from, null, i).toBe(1);
      }

      expectAssignableFrom(T.from, null, null).toBe(true);
      expectCompareType(T.from, null, null).toBe(0);
    });

    test("boolean", () => {
      const T = BooleanType;

      for (const x of [true, false]) {
        expectAssignableFrom(T.from, x, x).toBe(true);
        expectAssignableFrom(T.from, x, null).toBe(false);
        expectAssignableFrom(T.from, null, x).toBe(true);

        expectCompareType(T.from, x, x).toBe(0);
        expectCompareType(T.from, x, null).toBe(-1);
        expectCompareType(T.from, null, x).toBe(1);
      }

      expectAssignableFrom(T.from, null, null).toBe(true);
      expectCompareType(T.from, null, null).toBe(0);
    });

    test("null", () => {
      expectAssignableFrom(x => x, NullType.null, NullType.null).toBe(true);
      expectCompareType(x => x, NullType.null, NullType.null).toBe(0);
    });

    test("object", () => {
      expectAssignableFrom(
        ObjectType.from,
        [
          ["a", StringType.from("b")]
        ],
        [
          ["a", StringType.from("b")]
        ],
      ).toBe(true);

      expectAssignableFrom(
        ObjectType.from,
        [
          ["a", StringType.from("b")]
        ],
        [
          ["a", StringType.from(null)]
        ],
      ).toBe(false);

      expectAssignableFrom(
        ObjectType.from,
        [
          ["a", StringType.from(null)]
        ],
        [
          ["a", StringType.from("b")]
        ],
      ).toBe(true);

      expectAssignableFrom(
        ObjectType.from,
        [
          ["a", StringType.from("b")],
          ["b", StringType.from("c")],
        ],
        [
          ["a", StringType.from("b")],
          ["b", StringType.from("c")],
        ],
      ).toBe(true);

      expectAssignableFrom(
        ObjectType.from,
        [
          ["a", StringType.from("b")],
          ["b", StringType.from("c")],
        ],
        [
          ["a", StringType.from("b")],
          ["b", StringType.from(null)],
        ],
      ).toBe(false);

      expectAssignableFrom(
        ObjectType.from,
        [
          ["a", StringType.from("b")],
          ["b", StringType.from(null)],
        ],
        [
          ["a", StringType.from("b")],
          ["b", StringType.from("c")],
        ],
      ).toBe(true);

      expectAssignableFrom(
        ObjectType.from,
        [
          ["a", StringType.from("b")],
          ["b", StringType.from("c")],
        ],
        [
          ["a", StringType.from(null)],
          ["b", StringType.from("c")],
        ],
      ).toBe(false);

      expectAssignableFrom(
        ObjectType.from,
        [
          ["a", StringType.from(null)],
          ["b", StringType.from("c")],
        ],
        [
          ["a", StringType.from("b")],
          ["b", StringType.from("c")],
        ],
      ).toBe(true);

      expectAssignableFrom(
        ObjectType.from,
        [
          ["b", StringType.from("c")],
        ],
        [
          ["a", StringType.from("b")],
          ["b", StringType.from("c")],
        ],
      ).toBe(true);

      expectAssignableFrom(
        ObjectType.from,
        [
          ["a", StringType.from("b")],
          ["b", StringType.from("c")],
        ],
        [
          ["b", StringType.from("c")],
        ],
      ).toBe(false);
    });

    test("array", () => {
      expectAssignableFrom(
        ArrayType.from,
        StringType.from("a"),
        StringType.from("a"),
      ).toBe(true);

      expectAssignableFrom(
        ArrayType.from,
        StringType.from("a"),
        StringType.from(null),
      ).toBe(false);

      expectAssignableFrom(
        ArrayType.from,
        StringType.from(null),
        StringType.from("a"),
      ).toBe(true);
    });

    test("union", () => {
      expectAssignableFrom(
        UnionType.from,
        [
          StringType.from("a"),
          StringType.from("b"),
          StringType.from("c"),
        ],
        [
          StringType.from("a"),
          StringType.from("c"),
        ],
      ).toBe(true);

      expectAssignableFrom(
        UnionType.from,
        [
          StringType.from("a"),
          StringType.from("c"),
        ],
        [
          StringType.from("a"),
          StringType.from("b"),
          StringType.from("c"),
        ],
      ).toBe(false);

      expectAssignableFrom(
        UnionType.from,
        [
          StringType.from("a"),
          StringType.from("b"),
        ],
        [
          StringType.from("c"),
          StringType.from("d"),
        ],
      ).toBe(false);

      expectAssignableFrom(
        UnionType.from,
        [
          StringType.from("c"),
          StringType.from("d"),
        ],
        [
          StringType.from("a"),
          StringType.from("b"),
        ],
      ).toBe(false);

      expectAssignableFrom(
        UnionType.from,
        [
          StringType.from("a"),
          StringType.from("b"),
          StringType.from("c"),
        ],
        [
          StringType.from("c"),
          StringType.from("d"),
          StringType.from("e"),
        ],
      ).toBe(false);

      expectAssignableFrom(
        UnionType.from,
        [
          StringType.from("c"),
          StringType.from("d"),
          StringType.from("e"),
        ],
        [
          StringType.from("a"),
          StringType.from("b"),
          StringType.from("c"),
        ],
      ).toBe(false);
    });
  });
})
