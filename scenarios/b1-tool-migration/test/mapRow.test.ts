import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { mapOldRow } from "../src/mapRow.ts";
import { oldRow, realTypes } from "./helpers.ts";

describe("mapOldRow", () => {
  test("shared fields stay columns; type-specific values go to attrs; BIT → boolean", () => {
    const row = oldRow({
      tool_id: 4512,
      tool_number: "T-04512",
      tool_type: "END_MILL",
      description: "12MM 4FL SQ EM",
      manufacturer: "ACME",
      diameter_mm: "12.000",
      overall_length_mm: "83.000",
      flute_count: 4,
      corner_radius_mm: "0.000",
      coolant_through: 1,
      qty_on_hand: 7,
      bin_location: "A-01",
      notes: "coating: TiAlN, use for Ti only",
      created_at: "2019-03-01T08:00:00",
      updated_at: "2024-06-01T08:00:00",
    });
    assert.deepEqual(mapOldRow(row, realTypes()), {
      tool_id: 4512,
      tool_number: "T-04512",
      tool_type: "END_MILL",
      description: "12MM 4FL SQ EM",
      manufacturer: "ACME",
      mfr_part_number: null,
      diameter_mm: "12.000",
      overall_length_mm: "83.000",
      status: "ACTIVE",
      attrs: { flute_count: 4, corner_radius_mm: "0.000", coolant_through: true },
      qty_on_hand: 7,
      bin_location: "A-01",
      notes: "coating: TiAlN, use for Ti only",
      created_at: "2019-03-01T08:00:00",
      updated_at: "2024-06-01T08:00:00",
    });
  });

  test("Rule 2: NULL columns are left out of attrs; 0 is kept (coolant 0 → false, corner 0.000 stays)", () => {
    const tool = mapOldRow(
      oldRow({
        tool_id: 3302,
        tool_number: "T-03302",
        tool_type: "END_MILL",
        flute_count: 2,
        corner_radius_mm: "0.000",
        coolant_through: 0,
      }),
      realTypes(),
    );
    assert.deepEqual(tool.attrs, { flute_count: 2, corner_radius_mm: "0.000", coolant_through: false });
  });

  test("an insert with no coolant value has no coolant_through key", () => {
    const tool = mapOldRow(
      oldRow({
        tool_id: 9021,
        tool_number: "T-09021",
        tool_type: "INSERT",
        iso_designation: "CNMG 120408",
        insert_grade: "GC4325",
        cutting_edges: 4,
      }),
      realTypes(),
    );
    assert.deepEqual(tool.attrs, { iso_designation: "CNMG 120408", insert_grade: "GC4325", cutting_edges: 4 });
    assert.equal(tool.diameter_mm, null);
  });

  test("a value the type doesn't define is still carried into attrs, so validation can report it", () => {
    const tool = mapOldRow(
      oldRow({ tool_id: 11300, tool_number: "T-11300", tool_type: "BUILD_PLATE", point_angle_deg: "90.00" }),
      realTypes(),
    );
    assert.equal(tool.attrs.point_angle_deg, "90.00");
  });

  test("an unknown tool_type still maps (validation reports it)", () => {
    const tool = mapOldRow(
      oldRow({ tool_id: 9999, tool_number: "T-09999", tool_type: "REAMR", diameter_mm: "6.000" }),
      realTypes(),
    );
    assert.equal(tool.tool_type, "REAMR");
    assert.equal(tool.diameter_mm, "6.000");
  });

  test("Rule 3 groundwork: notes are copied byte for byte, whitespace included", () => {
    const notes = "  coating:AlTiN; ball nose; LOC 1.5mm\r\n";
    const tool = mapOldRow(oldRow({ tool_id: 1, tool_number: "T-1", tool_type: "END_MILL", notes }), realTypes());
    assert.equal(tool.notes, notes);
  });

  test("does not change the input row", () => {
    const row = oldRow({ tool_id: 1877, tool_number: "T-01877", tool_type: "DRILL", coolant_through: 1 });
    const before = structuredClone(row);
    mapOldRow(row, realTypes());
    assert.deepEqual(row, before);
  });
});
