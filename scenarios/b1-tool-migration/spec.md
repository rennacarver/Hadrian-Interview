# Tool Library: SQL Server → Postgres

## Problem
The tool library is a SQL Server table with about 60 columns. Each new tool type takes a schema change and weeks of work, most cells are empty, nothing checks a row against its type, and attributes with no column end up as free text in `notes`. We want each tool type defined as data, so a tool engineer can add one without a software engineer, without breaking the CAM export or losing anything in `notes`.

## v1 does
- Defines each tool type as one file, `types/<TYPE>.json`, listing its fields, kinds, units, ranges and which are required. Adding a type means adding a file. See [model.md](model.md).
- Migrates fixture rows into the new shape: shared columns (including `diameter_mm`, `overall_length_mm` and `status`) plus `attrs` for type-specific values. TypeScript code checks each row against its type file.
- Pulls attributes out of `notes` only when it's sure and flags the rest. `notes` is kept word for word.
- Merges duplicate tool numbers that are identical and rejects the ones that differ. Writes a report listing clean rows, failures and rejects with reasons, merges, and notes needing review. **Failures and rejects are the to-do list for cutover.**
- Regenerates `tool_export.csv` with one row per tool and checks it against the real export.

## v1 ignores
- Standing up Postgres. v1 writes JSON files; Postgres tables come later.
- A UI for tool engineers, and search improvements.
- Where merged stock physically lives when the two rows had different bins. The report flags it, and someone decides later.
- Adding `COATING`, or any other column or type, to the CAM export.
- Live sync, because writes are frozen for the cutover weekend and the migration runs on that frozen snapshot.

## Input → Output
**In** (old row): `T-03302 | END_MILL | 0.500 | oal 38.000 | flutes 2 | corner_r 0.250 | coolant 0 | notes "coating:AlTiN; ball nose; LOC 1.5mm"`
**Out** (new row): `diameter_mm 0.500, overall_length_mm 38.000, status ACTIVE, attrs {"flute_count":2,"corner_radius_mm":0.250,"coolant_through":false,"coating":"AlTiN"}`, notes unchanged
**Report:** `T-03302 REVIEW "ball nose" (no end_form yet) · "LOC 1.5mm" (on end mills, length of cut ≠ flute length)`
**CSV:** `T-03302,END_MILL,0.5 BALL NOSE 2FL,0.500,38.000,2,0.250,,,0,,,ACTIVE`

## Rules
1. A new tool type is a new file in `types/`, never a code or schema change.
2. A row holds only fields its type file lists, with required fields present and values of the right kind and range. A field that doesn't apply is left out, never `0` (`CORNER_R` 0.000 ≠ empty).
3. An attribute is pulled from `notes` only if it matches a pattern, the value is known, the field is defined for the type and no column contradicts it. Anything else is flagged.
4. Duplicate `tool_number`s: if every attribute matches, merge into one tool and add the quantities (flag it if the bins differ). If any attribute differs, reject both and list the differences; a tool engineer picks the right row.
5. Migration only reads from SQL Server. The old system stays readable until cutover, and cutover is blocked until there are no failures or rejects.
6. The CAM export is a fixed contract (see model.md): fixed header, number formats, an allowlist of types, standard CSV quoting, CRLF after every line, no byte-order mark, one row per tool, sorted by `TOOL_NO`.

## Acceptance
1. Given the fixture → the export has the old file's header, formatting and line endings, plus one row per tool, and each row is byte-identical to the old export's last row for that `tool_number`. A second run gives the same result.
2. Given a `BUILD_PLATE` row, or any type not on the export allowlist → it migrates but is not in the export.
3. Given an `END_MILL` with no flute count, or a build plate with `point_angle_deg` → failed: `missing required flute_count` / `point_angle_deg not defined for BUILD_PLATE`.
4. Given notes `coating: TiAlN`, `TiN coated`, `min thickness 18mm` on a plate, or `LOC 34mm` on a drill with no flute length → the value is pulled into the row and `notes` is unchanged.
5. Given `LOC` on an end mill, `ball nose` or `3xD` → flagged for review and the row is unchanged.
6. Given a new file `types/REAMER.json` → reamer rows are checked against it with no code change.
7. Given two identical `T-05510` rows with qty 4 and 6 → one tool with qty 10.
8. Given two `T-07733` rows with diameters 8.000 and 8.500 → both rejected, and the report shows `diameter_mm: 8.000 vs 8.500`.

## Open questions
- **Required fields:** the draft is in `types/*.json`. Tool engineers will confirm it, but this doesn't block the build.
- **New end-mill fields:** when do we add `end_form` (ball nose) and an end-mill length-of-cut field?
