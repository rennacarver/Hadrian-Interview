import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { EXPORT_HEADER, EXPORT_TYPES, csvField, toExportCsv } from "../src/exportCsv.ts";
import { tool } from "./helpers.ts";

const lines = (csv: string) => csv.split("\r\n").slice(1, -1); // drop header and the empty piece after the final CRLF

describe("csvField (Rule 6 quoting)", () => {
  test("plain text is not quoted", () => assert.equal(csvField("12MM 4FL SQ EM"), "12MM 4FL SQ EM"));
  test("a comma → wrapped", () => assert.equal(csvField("6.8 DRILL, 3XD"), '"6.8 DRILL, 3XD"'));
  test('an inch mark → wrapped and doubled: 1/2" DRILL', () => assert.equal(csvField('1/2" DRILL'), '"1/2"" DRILL"'));
  test("a line break → wrapped", () => {
    assert.equal(csvField("A\nB"), '"A\nB"');
    assert.equal(csvField("A\r\nB"), '"A\r\nB"');
  });
  test("empty stays empty", () => assert.equal(csvField(""), ""));
});

describe("toExportCsv: the real lines you pasted", () => {
  test("T-01877 drill", () => {
    const t = tool({
      tool_number: "T-01877",
      tool_type: "DRILL",
      description: "6.8 CARBIDE DRILL 3XD",
      diameter_mm: "6.800",
      overall_length_mm: "74.000",
      attrs: { point_angle_deg: "135.00", flute_length_mm: "34.000", coolant_through: true, coating: "TiN" },
    });
    assert.deepEqual(lines(toExportCsv([t])), ["T-01877,DRILL,6.8 CARBIDE DRILL 3XD,6.800,74.000,,,135.00,34.000,1,,,ACTIVE"]);
  });
  test("T-03302 ball-nose end mill (coolant 0)", () => {
    const t = tool({
      tool_number: "T-03302",
      tool_type: "END_MILL",
      description: "0.5 BALL NOSE 2FL",
      diameter_mm: "0.500",
      overall_length_mm: "38.000",
      attrs: { flute_count: 2, corner_radius_mm: "0.250", coolant_through: false, coating: "AlTiN" },
    });
    assert.deepEqual(lines(toExportCsv([t])), ["T-03302,END_MILL,0.5 BALL NOSE 2FL,0.500,38.000,2,0.250,,,0,,,ACTIVE"]);
  });
  test("T-04512 square end mill: CORNER_R 0.000 is printed, not left empty", () => {
    const t = tool({
      tool_number: "T-04512",
      tool_type: "END_MILL",
      description: "12MM 4FL SQ EM",
      diameter_mm: "12.000",
      overall_length_mm: "83.000",
      attrs: { flute_count: 4, corner_radius_mm: "0.000", coolant_through: true },
    });
    assert.deepEqual(lines(toExportCsv([t])), ["T-04512,END_MILL,12MM 4FL SQ EM,12.000,83.000,4,0.000,,,1,,,ACTIVE"]);
  });
  test("T-09021 insert: no coolant value → empty COOLANT, not 0", () => {
    const t = tool({
      tool_number: "T-09021",
      tool_type: "INSERT",
      description: "CNMG 120408 TURNING INSERT",
      attrs: { iso_designation: "CNMG 120408", insert_grade: "GC4325", cutting_edges: 4 },
    });
    assert.deepEqual(lines(toExportCsv([t])), ["T-09021,INSERT,CNMG 120408 TURNING INSERT,,,,,,,,CNMG 120408,GC4325,ACTIVE"]);
  });
});

describe("toExportCsv: formatting rules", () => {
  test("lengths get 3 decimals, angles 2, even if stored shorter", () => {
    const t = tool({
      tool_number: "T-1",
      tool_type: "DRILL",
      description: "X",
      diameter_mm: "6.8",
      overall_length_mm: "74",
      attrs: { point_angle_deg: "135", flute_length_mm: "34.5" },
    });
    assert.deepEqual(lines(toExportCsv([t])), ["T-1,DRILL,X,6.800,74.000,,,135.00,34.500,,,,ACTIVE"]);
  });
  test("a missing corner radius is empty (not applicable), not 0.000", () => {
    const t = tool({ tool_number: "T-1", tool_type: "END_MILL", description: "X", attrs: { flute_count: 3 } });
    assert.deepEqual(lines(toExportCsv([t])), ["T-1,END_MILL,X,,,3,,,,,,,ACTIVE"]);
  });
  test("a null description is an empty field", () => {
    const t = tool({ tool_number: "T-1", tool_type: "INSERT" });
    assert.deepEqual(lines(toExportCsv([t])), ["T-1,INSERT,,,,,,,,,,,ACTIVE"]);
  });
  test("descriptions are quoted per Rule 6", () => {
    const out = toExportCsv([
      tool({ tool_number: "T-1", tool_type: "DRILL", description: '1/2" DRILL' }),
      tool({ tool_number: "T-2", tool_type: "DRILL", description: "6.8 DRILL, 3XD" }),
    ]);
    assert.deepEqual(lines(out).map((l) => l.split(",")[2]), ['"1/2"" DRILL"', '"6.8 DRILL']);
  });
  test("coating, helix angle, cutting edges and other non-export attrs never appear", () => {
    const t = tool({
      tool_number: "T-1",
      tool_type: "END_MILL",
      attrs: { flute_count: 3, helix_angle_deg: "45.00", coating: "TiAlN" },
    });
    assert.ok(!toExportCsv([t]).includes("TiAlN"));
    assert.ok(!toExportCsv([t]).includes("45.00"));
  });
});

describe("toExportCsv: rows and file shape", () => {
  test("Acceptance 2: only allowlisted types; BUILD_PLATE and new types are left out", () => {
    assert.deepEqual([...EXPORT_TYPES], ["DRILL", "END_MILL", "INSERT"]);
    const out = toExportCsv([
      tool({ tool_number: "T-1", tool_type: "BUILD_PLATE" }),
      tool({ tool_number: "T-2", tool_type: "REAMER" }),
      tool({ tool_number: "T-3", tool_type: "DRILL" }),
    ]);
    assert.deepEqual(lines(out).map((l) => l.split(",")[0]), ["T-3"]);
  });
  test("sorted by TOOL_NO in plain character order", () => {
    const out = toExportCsv([
      tool({ tool_number: "T-09021", tool_type: "INSERT" }),
      tool({ tool_number: "T-01877", tool_type: "DRILL" }),
      tool({ tool_number: "T-03302", tool_type: "END_MILL" }),
    ]);
    assert.deepEqual(lines(out).map((l) => l.split(",")[0]), ["T-01877", "T-03302", "T-09021"]);
  });
  test("header first; CRLF after every line including the last; no blank line; no BOM", () => {
    const out = toExportCsv([tool({ tool_number: "T-1", tool_type: "DRILL" }), tool({ tool_number: "T-2", tool_type: "DRILL" })]);
    assert.ok(out.startsWith(EXPORT_HEADER + "\r\n"));
    assert.ok(out.endsWith("\r\n"));
    assert.ok(!out.endsWith("\r\n\r\n"));
    assert.ok(!/(?<!\r)\n/.test(out), "no bare LF");
    assert.notEqual(out.charCodeAt(0), 0xfeff);
  });
  test("no tools → just the header line", () => {
    assert.equal(toExportCsv([]), EXPORT_HEADER + "\r\n");
  });
});
