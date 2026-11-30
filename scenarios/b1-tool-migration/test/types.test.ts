import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadTypes } from "../src/types.ts";
import { TYPES_DIR } from "./helpers.ts";

function copyOfTypes(): string {
  const dir = mkdtempSync(join(tmpdir(), "types-"));
  cpSync(TYPES_DIR, dir, { recursive: true });
  return dir;
}

describe("loadTypes", () => {
  test("loads the four v1 type files", () => {
    const types = loadTypes(TYPES_DIR);
    assert.deepEqual([...types.keys()].sort(), ["BUILD_PLATE", "DRILL", "END_MILL", "INSERT"]);
    assert.equal(types.get("END_MILL")!.fields.flute_count.required, true);
  });

  test("Rule 1 / Acceptance 6: a new file types/REAMER.json is picked up with no code change", () => {
    const dir = copyOfTypes();
    writeFileSync(
      join(dir, "REAMER.json"),
      JSON.stringify({
        type: "REAMER",
        label: "Reamer",
        fields: {
          diameter_mm: { kind: "decimal", unit: "mm", scale: 3, exclusiveMinimum: 0, required: true },
          overall_length_mm: { kind: "decimal", unit: "mm", scale: 3, exclusiveMinimum: 0, required: true },
          tolerance_class: { kind: "text", required: true },
        },
      }),
    );
    assert.ok(loadTypes(dir).has("REAMER"));
  });

  test("a field defined differently in two files is refused (only `required` may differ)", () => {
    const dir = copyOfTypes();
    const insert = JSON.parse(readFileSync(join(dir, "INSERT.json"), "utf8"));
    insert.fields.coating.values = ["TiN", "ZrN"];
    writeFileSync(join(dir, "INSERT.json"), JSON.stringify(insert));
    assert.throws(() => loadTypes(dir), /coating/);
  });

  test("`required` differing between files is allowed", () => {
    const dir = copyOfTypes();
    const insert = JSON.parse(readFileSync(join(dir, "INSERT.json"), "utf8"));
    insert.fields.coating.required = true;
    writeFileSync(join(dir, "INSERT.json"), JSON.stringify(insert));
    assert.doesNotThrow(() => loadTypes(dir));
  });

  test("a file whose `type` doesn't match its file name is refused", () => {
    const dir = copyOfTypes();
    const drill = JSON.parse(readFileSync(join(dir, "DRILL.json"), "utf8"));
    drill.type = "DRIL";
    writeFileSync(join(dir, "DRILL.json"), JSON.stringify(drill));
    assert.throws(() => loadTypes(dir), /DRILL\.json/);
  });

  test("an unknown kind is refused", () => {
    const dir = copyOfTypes();
    const drill = JSON.parse(readFileSync(join(dir, "DRILL.json"), "utf8"));
    drill.fields.point_angle_deg.kind = "float";
    writeFileSync(join(dir, "DRILL.json"), JSON.stringify(drill));
    assert.throws(() => loadTypes(dir), /float/);
  });
});
