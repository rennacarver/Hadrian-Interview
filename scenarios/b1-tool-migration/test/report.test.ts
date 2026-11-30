import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { checkExport } from "../src/csvCheck.ts";
import { toExportCsv } from "../src/exportCsv.ts";
import { migrate, notExportedReasons } from "../src/migrate.ts";
import type { MigrationResult } from "../src/model.ts";
import { renderReport } from "../src/report.ts";
import { loadFixtureRows, loadOldExport, realTypes } from "./helpers.ts";

let cached: string | undefined;
function report(): string {
  if (cached) return cached;
  const r = migrate(loadFixtureRows(), realTypes());
  return (cached = renderReport(r, checkExport(toExportCsv(r.tools), loadOldExport(), notExportedReasons(r))));
}

describe("renderReport", () => {
  test("summary counts", () => {
    for (const line of [
      "Rows read: 21",
      "Tools migrated: 12",
      "Duplicates merged: 2",
      "Failed: 3",
      "Rejected duplicates: 2",
      "Notes to review: 8",
    ]) {
      assert.ok(report().includes(line), line);
    }
  });

  test("cutover is blocked while there are failures or rejects", () => {
    assert.ok(report().includes("Cutover: BLOCKED (3 failed, 2 rejected)"));
  });

  test("cutover READY when nothing failed or was rejected", () => {
    const empty: MigrationResult = { rows_read: 0, tools: [], failures: [], rejects: [], merges: [], extractions: [] };
    assert.ok(renderReport(empty, { ok: true, matched: 0, problems: [] }).includes("Cutover: READY"));
  });

  test("failures list the tool, its tool_id and every reason", () => {
    assert.ok(report().includes("T-06001 (tool_id 6001): missing required flute_count"));
    assert.ok(report().includes("T-11300 (tool_id 11300): point_angle_deg not defined for BUILD_PLATE"));
  });

  test("rejects list both tool_ids and the differences", () => {
    assert.ok(report().includes("T-07733 (tool_ids 7733, 9733): diameter_mm: 8.000 vs 8.500"));
  });

  test("merges list the bin flag", () => {
    assert.ok(report().includes("T-05510 (tool_ids 5510, 9810 → 9810): qty 4 @ A-12 + 6 @ C-03 → 10 @ C-03 (review bin)"));
  });

  test("notes to review quote the text and the reason", () => {
    assert.match(report(), /T-03302 "LOC 1\.5mm": .*length of cut/);
    assert.match(report(), /T-09100 "ZrN coated": .*unknown coating ZrN/);
  });

  test("CSV check result is shown", () => {
    assert.ok(report().includes("CSV check: PASS (11 tool numbers match)"));
    const failed = renderReport(
      { rows_read: 0, tools: [], failures: [], rejects: [], merges: [], extractions: [] },
      { ok: false, matched: 0, problems: ["T-03302: missing from the new export"] },
    );
    assert.ok(failed.includes("CSV check: FAIL"));
    assert.ok(failed.includes("T-03302: missing from the new export"));
  });
});
