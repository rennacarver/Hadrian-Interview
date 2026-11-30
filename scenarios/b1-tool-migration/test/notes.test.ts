import { describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Extraction, Tool } from "../src/model.ts";
import { applyExtractions, extractFromNotes } from "../src/notes.ts";
import { realTypes, tool } from "./helpers.ts";

/** Runs extraction and keeps only the fields the tests care about. */
function extract(t: Tool) {
  return extractFromNotes(t, realTypes().get(t.tool_type)!).map(({ matched_text, field, value, outcome }) => ({
    matched_text,
    field,
    value,
    outcome,
  }));
}
function reasons(t: Tool): string[] {
  return extractFromNotes(t, realTypes().get(t.tool_type)!).map((e) => e.reason);
}

const endMill = (notes: string, attrs = {}) => tool({ tool_number: "T-1", tool_type: "END_MILL", notes, attrs });
const drill = (notes: string, attrs = {}) => tool({ tool_number: "T-2", tool_type: "DRILL", notes, attrs });
const insert = (notes: string, attrs = {}) => tool({ tool_number: "T-3", tool_type: "INSERT", notes, attrs });
const plate = (notes: string, attrs = {}) => tool({ tool_number: "T-4", tool_type: "BUILD_PLATE", notes, attrs });

describe("extractFromNotes: coating (Acceptance 4)", () => {
  test("`coating: TiAlN, use for Ti only` → coating applied; the rest is ignored", () => {
    assert.deepEqual(extract(endMill("coating: TiAlN, use for Ti only")), [
      { matched_text: "coating: TiAlN", field: "coating", value: "TiAlN", outcome: "applied" },
    ]);
  });
  test("`coating:AlTiN;` → AlTiN applied", () => {
    assert.deepEqual(extract(endMill("coating:AlTiN;")), [
      { matched_text: "coating:AlTiN", field: "coating", value: "AlTiN", outcome: "applied" },
    ]);
  });
  test("`TiN coated.` → TiN applied", () => {
    assert.deepEqual(extract(drill("TiN coated.")), [
      { matched_text: "TiN coated", field: "coating", value: "TiN", outcome: "applied" },
    ]);
  });
  test("spelling is normalised to the type file's value: `tialn coated` → TiAlN", () => {
    assert.equal(extract(endMill("tialn coated"))[0].value, "TiAlN");
  });
  test("the same coating written twice is one applied value", () => {
    assert.deepEqual(extract(endMill("coating: TiAlN. TiAlN coated")).filter((e) => e.outcome === "applied").length, 1);
  });
});

describe("extractFromNotes: flagged, never guessed (Rule 3, Acceptance 5)", () => {
  test("unknown coating `ZrN coated` → review", () => {
    const t = insert("ZrN coated");
    assert.deepEqual(extract(t), [{ matched_text: "ZrN coated", field: "coating", value: "ZrN", outcome: "review" }]);
    assert.match(reasons(t)[0], /unknown coating ZrN/);
  });
  test("two different coatings → both flagged", () => {
    const t = endMill("TiN coated, coating: AlTiN");
    assert.deepEqual(
      extract(t).map((e) => [e.matched_text, e.outcome]),
      [
        ["TiN coated", "review"],
        ["coating: AlTiN", "review"],
      ],
    );
    assert.match(reasons(t)[0], /conflicting coatings/);
  });
  test("coating on a type without a coating field → review", () => {
    const t = plate("TiN coated");
    assert.equal(extract(t)[0].outcome, "review");
    assert.match(reasons(t)[0], /coating not defined for BUILD_PLATE/);
  });
  test("`ball nose` → review (no end_form field yet)", () => {
    const t = endMill("ball nose");
    assert.deepEqual(extract(t), [{ matched_text: "ball nose", field: null, value: null, outcome: "review" }]);
    assert.match(reasons(t)[0], /end_form/);
  });
  test("`3xD` → review", () => {
    assert.deepEqual(extract(drill("TiN coated. 3xD")).map((e) => [e.matched_text, e.outcome]), [
      ["TiN coated", "applied"],
      ["3xD", "review"],
    ]);
  });
  test("`LOC 1.5mm` on an end mill → review (length of cut ≠ flute length)", () => {
    const t = endMill("LOC 1.5mm");
    assert.deepEqual(extract(t), [{ matched_text: "LOC 1.5mm", field: null, value: null, outcome: "review" }]);
    assert.match(reasons(t)[0], /length of cut/);
  });
  test("T-03302's full note: coating applied, ball nose and LOC flagged", () => {
    assert.deepEqual(
      extract(endMill("coating:AlTiN; ball nose; LOC 1.5mm")).map((e) => [e.matched_text, e.outcome]),
      [
        ["coating:AlTiN", "applied"],
        ["ball nose", "review"],
        ["LOC 1.5mm", "review"],
      ],
    );
  });
  test("`min thickness 18mm` on an end mill → review", () => {
    assert.equal(extract(endMill("min thickness 18mm"))[0].outcome, "review");
  });
});

describe("extractFromNotes: LOC on drills", () => {
  test("equal to flute_length_mm → matches_column", () => {
    assert.deepEqual(extract(drill("LOC 60mm", { flute_length_mm: "60.000" })), [
      { matched_text: "LOC 60mm", field: "flute_length_mm", value: "60.000", outcome: "matches_column" },
    ]);
  });
  test("different from flute_length_mm → review, naming both values", () => {
    const t = drill("LOC 50mm", { flute_length_mm: "52.000" });
    assert.equal(extract(t)[0].outcome, "review");
    assert.match(reasons(t)[0], /50\.000.*52\.000/);
  });
  test("flute_length_mm empty → review, because filling it would change the CAM export (FLUTE_LEN)", () => {
    const t = drill("LOC 34mm");
    assert.deepEqual(extract(t), [
      { matched_text: "LOC 34mm", field: "flute_length_mm", value: "34.000", outcome: "review" },
    ]);
    assert.match(reasons(t)[0], /would change the CAM export/);
  });
});

describe("extractFromNotes: plates and inserts", () => {
  test("`min thickness 18mm` on a build plate → min_thickness_mm 18.00 applied", () => {
    assert.deepEqual(extract(plate("resurfaced 2x, min thickness 18mm")), [
      { matched_text: "min thickness 18mm", field: "min_thickness_mm", value: "18.00", outcome: "applied" },
    ]);
  });
  test("`grade GC4325` equal to insert_grade → matches_column", () => {
    assert.deepEqual(extract(insert("grade GC4325 - see insert_grade col", { insert_grade: "GC4325" })), [
      { matched_text: "grade GC4325", field: "insert_grade", value: "GC4325", outcome: "matches_column" },
    ]);
  });
  test("`grade GC4315` different from insert_grade → review", () => {
    assert.equal(extract(insert("grade GC4315", { insert_grade: "GC4325" }))[0].outcome, "review");
  });
});

describe("extractFromNotes: plain text is left alone", () => {
  test("no pattern → nothing reported", () => {
    assert.deepEqual(extract(plate("resurfaced 2x")), []);
    assert.deepEqual(extract(endMill("use for Ti only")), []);
  });
  test("null notes → nothing", () => {
    assert.deepEqual(extract(tool({ tool_number: "T-5", tool_type: "END_MILL" })), []);
  });
  test("every extraction carries the tool_number and a reason", () => {
    for (const e of extractFromNotes(endMill("coating:AlTiN; ball nose"), realTypes().get("END_MILL")!)) {
      assert.equal(e.tool_number, "T-1");
      assert.ok(e.reason.length > 0);
    }
  });
});

describe("applyExtractions", () => {
  const t = endMill("coating:AlTiN; ball nose; LOC 1.5mm", { flute_count: 2 });
  const ex: Extraction[] = extractFromNotes(t, realTypes().get("END_MILL")!);

  test("writes applied values into attrs and nothing else", () => {
    assert.deepEqual(applyExtractions(t, ex).attrs, { flute_count: 2, coating: "AlTiN" });
  });
  test("Rule 3: notes are unchanged", () => {
    assert.equal(applyExtractions(t, ex).notes, "coating:AlTiN; ball nose; LOC 1.5mm");
  });
  test("does not change the input tool", () => {
    const before = structuredClone(t);
    applyExtractions(t, ex);
    assert.deepEqual(t, before);
  });
});
