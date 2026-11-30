import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { compareDecimal, formatDecimal, isDecimal } from "../src/decimal.ts";

describe("formatDecimal (exact, never a float)", () => {
  test("pads to the scale: 6.8 → 6.800", () => {
    assert.equal(formatDecimal("6.8", 3), "6.800");
  });
  test("keeps an already-scaled value: 135.00 at scale 2", () => {
    assert.equal(formatDecimal("135.00", 2), "135.00");
  });
  test("integers get a fraction: 18 → 18.00", () => {
    assert.equal(formatDecimal("18", 2), "18.00");
  });
  test("zero stays distinct and formatted: 0 → 0.000", () => {
    assert.equal(formatDecimal("0", 3), "0.000");
  });
  test("a value a float would mangle stays exact: 1.005 at scale 3", () => {
    assert.equal(formatDecimal("1.005", 3), "1.005");
  });
  test("refuses to round: 6.8125 at scale 3 throws", () => {
    assert.throws(() => formatDecimal("6.8125", 3), /more than 3 decimals/);
  });
  test("trailing zeros beyond the scale are not a loss: 6.8000 → 6.800", () => {
    assert.equal(formatDecimal("6.8000", 3), "6.800");
  });
});

describe("compareDecimal", () => {
  test("60 equals 60.000", () => assert.equal(compareDecimal("60", "60.000"), 0));
  test("8.000 < 8.500", () => assert.equal(compareDecimal("8.000", "8.500"), -1));
  test("200.00 > 180", () => assert.equal(compareDecimal("200.00", "180"), 1));
  test("-1 < 0", () => assert.equal(compareDecimal("-1", "0"), -1));
});

describe("isDecimal", () => {
  test("accepts 12.000, 0, -1.5", () => {
    for (const v of ["12.000", "0", "-1.5"]) assert.equal(isDecimal(v), true, v);
  });
  test("rejects text, empty, 1e3, 12.", () => {
    for (const v of ["four", "", "1e3", "12."]) assert.equal(isDecimal(v), false, v);
  });
});
