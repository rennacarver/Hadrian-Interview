// End to end over fixture/old_tools.json and fixture/old_tool_export.csv.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkExport } from "../src/csvCheck.ts";
import { EXPORT_HEADER, toExportCsv } from "../src/exportCsv.ts";
import { migrate, notExportedReasons } from "../src/migrate.ts";
import type { MigrationResult } from "../src/model.ts";
import { loadTypes } from "../src/types.ts";
import { TYPES_DIR, loadFixtureRows, loadOldExport, oldRow, realTypes } from "./helpers.ts";

let cached: MigrationResult | undefined;
const run = () => (cached ??= migrate(loadFixtureRows(), realTypes()));
const tool = (n: string) => run().tools.find((t) => t.tool_number === n);

describe("migrate: fixture totals", () => {
  test("21 rows read → 12 tools, 2 merges, 3 failures, 2 rejects", () => {
    const r = run();
    assert.equal(r.rows_read, 21);
    assert.equal(r.tools.length, 12);
    assert.equal(r.merges.length, 2);
    assert.equal(r.failures.length, 3);
    assert.equal(r.rejects.length, 2);
  });

  test("tools come out sorted by tool_number, each tool_number once", () => {
    const numbers = run().tools.map((t) => t.tool_number);
    assert.deepEqual(numbers, [...numbers].sort());
    assert.equal(new Set(numbers).size, numbers.length);
  });

  test("failures carry the validation message", () => {
    assert.deepEqual(
      run().failures.map((f) => [f.tool_number, f.errors]),
      [
        ["T-06001", ["missing required flute_count"]],
        ["T-09999", ["unknown tool_type REAMR"]],
        ["T-11300", ["point_angle_deg not defined for BUILD_PLATE"]],
      ],
    );
  });
});

describe("migrate: acceptance criteria", () => {
  test("Acceptance 1: regenerated export passes the check against the old export", () => {
    const r = run();
    const check = checkExport(toExportCsv(r.tools), loadOldExport(), notExportedReasons(r));
    assert.deepEqual(check.problems, []);
    assert.equal(check.ok, true);
    assert.equal(check.matched, 11);
  });

  test("Acceptance 1: the exact regenerated file", () => {
    const expected = [
      EXPORT_HEADER,
      "T-01877,DRILL,6.8 CARBIDE DRILL 3XD,6.800,74.000,,,135.00,34.000,1,,,ACTIVE",
      'T-02210,DRILL,"1/2"" DRILL",12.700,102.000,,,118.00,60.000,0,,,ACTIVE',
      'T-02305,DRILL,"6.8 DRILL, 3XD",6.800,74.000,,,140.00,,1,,,ACTIVE',
      "T-02400,DRILL,5MM JOBBER DRILL,5.000,86.000,,,118.00,52.000,0,,,OBSOLETE",
      "T-03302,END_MILL,0.5 BALL NOSE 2FL,0.500,38.000,2,0.250,,,0,,,ACTIVE",
      "T-04512,END_MILL,12MM 4FL SQ EM,12.000,83.000,4,0.000,,,1,,,ACTIVE",
      "T-04600,END_MILL,6MM 3FL EM,6.000,57.000,3,,,,0,,,QUARANTINE",
      "T-05510,END_MILL,10MM 4FL SQ EM,10.000,72.000,4,0.000,,,1,,,ACTIVE",
      "T-05600,END_MILL,8MM 3FL EM,8.000,63.000,3,0.500,,,0,,,ACTIVE",
      "T-09021,INSERT,CNMG 120408 TURNING INSERT,,,,,,,,CNMG 120408,GC4325,ACTIVE",
      "T-09100,INSERT,DNMG 150608 TURNING INSERT,,,,,,,,DNMG 150608,GC4315,ACTIVE",
    ];
    assert.equal(toExportCsv(run().tools), expected.map((l) => l + "\r\n").join(""));
  });

  test("Acceptance 1: a second run gives the same result, and the input rows are untouched", () => {
    const rows = loadFixtureRows();
    const before = structuredClone(rows);
    const first = migrate(rows, realTypes());
    const second = migrate(rows, realTypes());
    assert.deepEqual(second, first);
    assert.equal(toExportCsv(second.tools), toExportCsv(first.tools));
    assert.deepEqual(rows, before);
  });

  test("Acceptance 2: the build plate migrates but is not exported", () => {
    assert.ok(tool("T-11240"));
    assert.ok(!toExportCsv(run().tools).includes("T-11240"));
  });

  test("Acceptance 3: invalid rows are failures, not tools", () => {
    for (const n of ["T-06001", "T-11300"]) assert.equal(tool(n), undefined, n);
  });

  test("Acceptance 4: values pulled from notes; notes unchanged", () => {
    assert.equal(tool("T-04512")!.attrs.coating, "TiAlN");
    assert.equal(tool("T-04512")!.notes, "coating: TiAlN, use for Ti only");
    assert.equal(tool("T-01877")!.attrs.coating, "TiN");
    assert.equal(tool("T-03302")!.attrs.coating, "AlTiN");
    assert.equal(tool("T-11240")!.attrs.min_thickness_mm, "18.00");
    assert.equal(tool("T-11240")!.notes, "resurfaced 2x, min thickness 18mm");
  });

  test("Acceptance 5: flagged notes leave the row unchanged", () => {
    const reviews = run()
      .extractions.filter((e) => e.outcome === "review")
      .map((e) => `${e.tool_number} ${e.matched_text}`)
      .sort();
    assert.deepEqual(reviews, [
      "T-01877 3xD",
      "T-02305 LOC 34mm",
      "T-02400 LOC 50mm",
      "T-03302 LOC 1.5mm",
      "T-03302 ball nose",
      "T-04600 TiN coated",
      "T-04600 coating: AlTiN",
      "T-09100 ZrN coated",
    ]);
    assert.equal(tool("T-02305")!.attrs.flute_length_mm, undefined);
    assert.equal(tool("T-04600")!.attrs.coating, undefined);
  });

  test("notes that agree with a column are recorded as matches_column", () => {
    const matches = run()
      .extractions.filter((e) => e.outcome === "matches_column")
      .map((e) => `${e.tool_number} ${e.matched_text}`)
      .sort();
    assert.deepEqual(matches, ["T-02210 LOC 60mm", "T-09021 grade GC4325"]);
  });

  test("extractions are listed only for tools that migrated", () => {
    const numbers = new Set(run().tools.map((t) => t.tool_number));
    for (const e of run().extractions) assert.ok(numbers.has(e.tool_number), e.tool_number);
  });

  test("Acceptance 6: a new types/REAMER.json makes reamer rows migrate with no code change (and they aren't exported)", () => {
    const dir = mkdtempSync(join(tmpdir(), "types-"));
    cpSync(TYPES_DIR, dir, { recursive: true });
    writeFileSync(
      join(dir, "REAMER.json"),
      JSON.stringify({
        type: "REAMER",
        label: "Reamer",
        fields: {
          diameter_mm: { kind: "decimal", unit: "mm", scale: 3, exclusiveMinimum: 0, required: true },
          overall_length_mm: { kind: "decimal", unit: "mm", scale: 3, exclusiveMinimum: 0, required: true },
        },
      }),
    );
    const r = migrate(
      [oldRow({ tool_id: 1, tool_number: "T-50000", tool_type: "REAMER", diameter_mm: "6.000", overall_length_mm: "70.000" })],
      loadTypes(dir),
    );
    assert.deepEqual(r.failures, []);
    assert.equal(r.tools[0].tool_type, "REAMER");
    assert.ok(!toExportCsv(r.tools).includes("T-50000"));
  });

  test("Acceptance 7: T-05510 → one tool, qty 10, newer tool_id, bin flagged", () => {
    assert.equal(tool("T-05510")!.qty_on_hand, 10);
    assert.equal(tool("T-05510")!.tool_id, 9810);
    assert.equal(tool("T-05510")!.attrs.coating, "TiAlN");
    const m = run().merges.find((x) => x.tool_number === "T-05510")!;
    assert.equal(m.bin_flag, "qty 4 @ A-12 + 6 @ C-03 → 10 @ C-03 (review bin)");
    assert.equal(run().merges.find((x) => x.tool_number === "T-05600")!.bin_flag, null);
  });

  test("Acceptance 8: T-07733 rejected with the diameter difference; T-07800 rejected on notes", () => {
    assert.deepEqual(run().rejects, [
      { tool_number: "T-07733", tool_ids: [7733, 9733], differences: ["diameter_mm: 8.000 vs 8.500"] },
      { tool_number: "T-07800", tool_ids: [7800, 9800], differences: ['notes: "TiN coated" vs "coating: TiN"'] },
    ]);
    assert.equal(tool("T-07733"), undefined);
  });
});

describe("notExportedReasons", () => {
  test("lists every failed and rejected tool_number with why", () => {
    const reasons = notExportedReasons(run());
    assert.deepEqual([...reasons.keys()].sort(), ["T-06001", "T-07733", "T-07800", "T-09999", "T-11300"]);
    assert.equal(reasons.get("T-06001"), "failed: missing required flute_count");
    assert.equal(reasons.get("T-07733"), "rejected: diameter_mm: 8.000 vs 8.500");
  });
});
