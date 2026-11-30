import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { resolveDuplicates } from "../src/duplicates.ts";
import type { OldRow } from "../src/model.ts";
import { oldRow } from "./helpers.ts";

const em = (o: Partial<OldRow> & Pick<OldRow, "tool_id" | "tool_number">) =>
  oldRow({
    tool_type: "END_MILL",
    description: "10MM 4FL SQ EM",
    diameter_mm: "10.000",
    overall_length_mm: "72.000",
    flute_count: 4,
    coolant_through: 1,
    ...o,
  });

describe("resolveDuplicates (Rule 4)", () => {
  test("rows with unique tool numbers pass through untouched", () => {
    const rows = [em({ tool_id: 1, tool_number: "T-1" }), em({ tool_id: 2, tool_number: "T-2" })];
    const out = resolveDuplicates(rows);
    assert.deepEqual(out.rows, rows);
    assert.deepEqual(out.merges, []);
    assert.deepEqual(out.rejects, []);
  });

  test("Acceptance 7: two identical T-05510 rows, qty 4 and 6 → one tool with qty 10", () => {
    const out = resolveDuplicates([
      em({ tool_id: 5510, tool_number: "T-05510", qty_on_hand: 4, bin_location: "A-12" }),
      em({ tool_id: 9810, tool_number: "T-05510", qty_on_hand: 6, bin_location: "C-03" }),
    ]);
    assert.equal(out.rows.length, 1);
    assert.equal(out.rows[0].qty_on_hand, 10);
    assert.equal(out.rows[0].tool_id, 9810, "keeps the newer tool_id");
    assert.equal(out.rows[0].bin_location, "C-03", "keeps the newer row's bin");
  });

  test("different bins → merge is flagged with the split", () => {
    const out = resolveDuplicates([
      em({ tool_id: 5510, tool_number: "T-05510", qty_on_hand: 4, bin_location: "A-12" }),
      em({ tool_id: 9810, tool_number: "T-05510", qty_on_hand: 6, bin_location: "C-03" }),
    ]);
    assert.deepEqual(out.merges, [
      {
        tool_number: "T-05510",
        tool_ids: [5510, 9810],
        kept_tool_id: 9810,
        qty_on_hand: 10,
        bin_flag: "qty 4 @ A-12 + 6 @ C-03 → 10 @ C-03 (review bin)",
      },
    ]);
  });

  test("same bin → merged without a flag", () => {
    const out = resolveDuplicates([
      em({ tool_id: 5600, tool_number: "T-05600", qty_on_hand: 2, bin_location: "B-01" }),
      em({ tool_id: 9600, tool_number: "T-05600", qty_on_hand: 3, bin_location: "B-01" }),
    ]);
    assert.equal(out.merges[0].bin_flag, null);
    assert.equal(out.rows[0].qty_on_hand, 5);
  });

  test("merged timestamps: earliest created_at, latest updated_at", () => {
    const out = resolveDuplicates([
      em({ tool_id: 1, tool_number: "T-1", created_at: "2019-03-01T08:00:00", updated_at: "2024-06-01T08:00:00" }),
      em({ tool_id: 2, tool_number: "T-1", created_at: "2020-05-05T08:00:00", updated_at: "2021-01-10T08:00:00" }),
    ]);
    assert.equal(out.rows[0].created_at, "2019-03-01T08:00:00");
    assert.equal(out.rows[0].updated_at, "2024-06-01T08:00:00");
  });

  test("a NULL quantity counts as 0; two NULLs stay NULL", () => {
    const one = resolveDuplicates([
      em({ tool_id: 1, tool_number: "T-1", qty_on_hand: null }),
      em({ tool_id: 2, tool_number: "T-1", qty_on_hand: 6 }),
    ]);
    assert.equal(one.rows[0].qty_on_hand, 6);
    const both = resolveDuplicates([
      em({ tool_id: 1, tool_number: "T-1", qty_on_hand: null }),
      em({ tool_id: 2, tool_number: "T-1", qty_on_hand: null }),
    ]);
    assert.equal(both.rows[0].qty_on_hand, null);
  });

  test("Acceptance 8: T-07733 with diameters 8.000 and 8.500 → both rejected, difference listed", () => {
    const out = resolveDuplicates([
      em({ tool_id: 7733, tool_number: "T-07733", diameter_mm: "8.000" }),
      em({ tool_id: 9733, tool_number: "T-07733", diameter_mm: "8.500" }),
    ]);
    assert.deepEqual(out.rows, []);
    assert.deepEqual(out.rejects, [
      { tool_number: "T-07733", tool_ids: [7733, 9733], differences: ["diameter_mm: 8.000 vs 8.500"] },
    ]);
  });

  test("notes that differ → rejected (merging would lose one)", () => {
    const out = resolveDuplicates([
      em({ tool_id: 7800, tool_number: "T-07800", notes: "TiN coated" }),
      em({ tool_id: 9800, tool_number: "T-07800", notes: "coating: TiN" }),
    ]);
    assert.deepEqual(out.rejects[0].differences, ['notes: "TiN coated" vs "coating: TiN"']);
  });

  test("every differing field is listed; NULL shows as NULL", () => {
    const out = resolveDuplicates([
      em({ tool_id: 1, tool_number: "T-1", diameter_mm: "8.000", flute_count: 4, corner_radius_mm: null }),
      em({ tool_id: 2, tool_number: "T-1", diameter_mm: "8.500", flute_count: 3, corner_radius_mm: "0.500" }),
    ]);
    assert.deepEqual(out.rejects[0].differences.sort(), [
      "corner_radius_mm: NULL vs 0.500",
      "diameter_mm: 8.000 vs 8.500",
      "flute_count: 4 vs 3",
    ]);
  });

  test("qty, bin, tool_id and timestamps are not compared", () => {
    const out = resolveDuplicates([
      em({ tool_id: 1, tool_number: "T-1", qty_on_hand: 1, bin_location: "A", created_at: "2019-01-01T00:00:00" }),
      em({ tool_id: 2, tool_number: "T-1", qty_on_hand: 2, bin_location: "B", created_at: "2020-01-01T00:00:00" }),
    ]);
    assert.deepEqual(out.rejects, []);
    assert.equal(out.merges.length, 1);
  });

  test("tool_ids are listed oldest first, whatever the input order", () => {
    const out = resolveDuplicates([
      em({ tool_id: 9733, tool_number: "T-07733", diameter_mm: "8.500" }),
      em({ tool_id: 7733, tool_number: "T-07733", diameter_mm: "8.000" }),
    ]);
    assert.deepEqual(out.rejects[0].tool_ids, [7733, 9733]);
    assert.deepEqual(out.rejects[0].differences, ["diameter_mm: 8.000 vs 8.500"]);
  });

  test("does not change the input rows", () => {
    const rows = [
      em({ tool_id: 5510, tool_number: "T-05510", qty_on_hand: 4 }),
      em({ tool_id: 9810, tool_number: "T-05510", qty_on_hand: 6 }),
    ];
    const before = structuredClone(rows);
    resolveDuplicates(rows);
    assert.deepEqual(rows, before);
  });
});
