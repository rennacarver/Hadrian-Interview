import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { validateTool } from "../src/validate.ts";
import { endMill, realTypes, tool } from "./helpers.ts";

describe("validateTool (Rule 2)", () => {
  test("a complete end mill is valid", () => {
    assert.deepEqual(validateTool(endMill(), realTypes()), []);
  });

  test("Acceptance 3: END_MILL with no flute count → missing required flute_count", () => {
    assert.deepEqual(validateTool(endMill({ attrs: {} }), realTypes()), ["missing required flute_count"]);
  });

  test("Acceptance 3: build plate with point_angle_deg → not defined for BUILD_PLATE", () => {
    const plate = tool({
      tool_number: "T-11300",
      tool_type: "BUILD_PLATE",
      attrs: { plate_material: "Inconel 718", plate_x_mm: "250.00", plate_y_mm: "250.00", point_angle_deg: "90.00" },
    });
    assert.deepEqual(validateTool(plate, realTypes()), ["point_angle_deg not defined for BUILD_PLATE"]);
  });

  test("a column field the type doesn't list is rejected too (diameter on an insert)", () => {
    const insert = tool({
      tool_number: "T-09021",
      tool_type: "INSERT",
      diameter_mm: "12.000",
      attrs: { iso_designation: "CNMG 120408", insert_grade: "GC4325" },
    });
    assert.deepEqual(validateTool(insert, realTypes()), ["diameter_mm not defined for INSERT"]);
  });

  test("a required column is enforced (end mill with no diameter)", () => {
    assert.deepEqual(validateTool(endMill({ diameter_mm: null }), realTypes()), ["missing required diameter_mm"]);
  });

  test("unknown tool_type", () => {
    assert.deepEqual(validateTool(tool({ tool_number: "T-09999", tool_type: "REAMR" }), realTypes()), [
      "unknown tool_type REAMR",
    ]);
  });

  test("wrong kind: flute_count must be integer", () => {
    assert.deepEqual(validateTool(endMill({ attrs: { flute_count: "four" } }), realTypes()), [
      'flute_count must be integer, got "four"',
    ]);
  });

  test("wrong kind: a decimal must be a decimal string, not a JS number", () => {
    const errors = validateTool(endMill({ attrs: { flute_count: 4, corner_radius_mm: 0.5 } }), realTypes());
    assert.deepEqual(errors, ["corner_radius_mm must be decimal, got 0.5"]);
  });

  test("decimal with more places than its scale is rejected", () => {
    assert.deepEqual(validateTool(endMill({ diameter_mm: "12.0005" }), realTypes()), [
      "diameter_mm 12.0005 has more than 3 decimals",
    ]);
  });

  test("range: above maximum", () => {
    const drill = tool({
      tool_number: "T-01877",
      tool_type: "DRILL",
      diameter_mm: "6.800",
      overall_length_mm: "74.000",
      attrs: { point_angle_deg: "200.00" },
    });
    assert.deepEqual(validateTool(drill, realTypes()), ["point_angle_deg 200.00 is above the maximum 180"]);
  });

  test("range: exclusiveMinimum 0 rejects a zero diameter", () => {
    assert.deepEqual(validateTool(endMill({ diameter_mm: "0.000" }), realTypes()), [
      "diameter_mm 0.000 must be greater than 0",
    ]);
  });

  test("range: minimum 0 accepts a zero corner radius (square end mill)", () => {
    assert.deepEqual(validateTool(endMill({ attrs: { flute_count: 4, corner_radius_mm: "0.000" } }), realTypes()), []);
  });

  test("enum: unknown coating is rejected", () => {
    assert.deepEqual(validateTool(endMill({ attrs: { flute_count: 4, coating: "ZrN" } }), realTypes()), [
      'coating must be one of TiAlN, AlTiN, TiN, TiCN, AlCrN, DLC, UNCOATED, got "ZrN"',
    ]);
  });

  test("status must be ACTIVE, OBSOLETE or QUARANTINE", () => {
    assert.deepEqual(validateTool(endMill({ status: "ACTIV" }), realTypes()), ["invalid status ACTIV"]);
    assert.deepEqual(validateTool(endMill({ status: null }), realTypes()), ["missing status"]);
  });

  test("collects every problem, not just the first", () => {
    const errors = validateTool(endMill({ status: "ACTIV", attrs: { point_angle_deg: "118.00" } }), realTypes());
    assert.deepEqual(errors.sort(), [
      "invalid status ACTIV",
      "missing required flute_count",
      "point_angle_deg not defined for END_MILL",
    ]);
  });
});
