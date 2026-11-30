import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { checkExport } from "../src/csvCheck.ts";
import { EXPORT_HEADER } from "../src/exportCsv.ts";

const file = (...rows: string[]) => [EXPORT_HEADER, ...rows].map((l) => l + "\r\n").join("");
const A = "T-01877,DRILL,6.8 CARBIDE DRILL 3XD,6.800,74.000,,,135.00,34.000,1,,,ACTIVE";
const B = "T-03302,END_MILL,0.5 BALL NOSE 2FL,0.500,38.000,2,0.250,,,0,,,ACTIVE";
const DUP_OLD = "T-07733,END_MILL,8MM 4FL EM,8.000,63.000,4,,,,1,,,ACTIVE";
const DUP_NEW = "T-07733,END_MILL,8MM 4FL EM,8.500,63.000,4,,,,1,,,ACTIVE";
const none = new Map<string, string>();

describe("checkExport (Acceptance 1)", () => {
  test("identical files pass", () => {
    assert.deepEqual(checkExport(file(A, B), file(A, B), none), { ok: true, matched: 2, problems: [] });
  });

  test("duplicates in the old file: the new row must equal the LAST old row for that tool_number", () => {
    assert.equal(checkExport(file(A, DUP_NEW), file(A, DUP_OLD, DUP_NEW), none).ok, true);
  });

  test("matching the first (older) duplicate instead of the last fails", () => {
    const r = checkExport(file(A, DUP_OLD), file(A, DUP_OLD, DUP_NEW), none);
    assert.equal(r.ok, false);
    assert.equal(r.problems.length, 1);
    assert.match(r.problems[0], /^T-07733: differs from the old export's last row/);
  });

  test("a changed field is reported with both lines", () => {
    const changed = A.replace("6.800", "6.8");
    const r = checkExport(file(changed), file(A), none);
    assert.equal(r.ok, false);
    assert.ok(r.problems[0].includes(A) && r.problems[0].includes(changed));
  });

  test("a tool_number missing from the new file fails unless it's listed as failed/rejected", () => {
    const missing = checkExport(file(A), file(A, B), none);
    assert.deepEqual(missing.problems, ["T-03302: missing from the new export"]);
    const explained = checkExport(file(A), file(A, B), new Map([["T-03302", "failed: missing required flute_count"]]));
    assert.deepEqual(explained, { ok: true, matched: 1, problems: [] });
  });

  test("a tool_number in the new file but not the old one fails", () => {
    assert.deepEqual(checkExport(file(A, B), file(A), none).problems, ["T-03302: not in the old export"]);
  });

  test("a different header fails", () => {
    const r = checkExport(file(A).replace("DESC", "DESCRIPTION"), file(A), none);
    assert.ok(r.problems.includes("header differs from the old export"));
  });

  test("LF line endings fail", () => {
    const r = checkExport(file(A).replaceAll("\r\n", "\n"), file(A), none);
    assert.ok(r.problems.includes("line endings: every line must end with CRLF"));
  });

  test("a missing final CRLF fails", () => {
    const r = checkExport(file(A).slice(0, -2), file(A), none);
    assert.ok(r.problems.includes("line endings: every line must end with CRLF"));
  });

  test("a byte-order mark fails", () => {
    const r = checkExport("﻿" + file(A), file(A), none);
    assert.ok(r.problems.includes("new export starts with a byte-order mark"));
  });

  test("quoted fields with commas don't confuse the tool_number lookup", () => {
    const q = 'T-02305,DRILL,"6.8 DRILL, 3XD",6.800,74.000,,,140.00,,1,,,ACTIVE';
    assert.equal(checkExport(file(q), file(q), none).ok, true);
  });
});
