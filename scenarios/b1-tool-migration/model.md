# Target model

There are two parts:

1. **A tool row:** shared columns plus an `attrs` object for type-specific values.
2. **Type files:** one JSON file per tool type in `types/`, saying which fields that type has. Validation is TypeScript code that reads these files.

Adding a tool type means adding a file. The code doesn't change.

## 1. Tool row

| Field | Kind | Notes |
|---|---|---|
| tool_id | integer | legacy id, kept as is |
| tool_number | text | e.g. `T-04512`. Unique in the output. The old data has 37 numbers that appear twice; they're merged or rejected (section 3) |
| tool_type | text | must have a file in `types/` |
| description, manufacturer, mfr_part_number | text | |
| diameter_mm | decimal, 3 dp | column. Whether it's required or allowed is set per type file |
| overall_length_mm | decimal, 3 dp | column. Whether it's required or allowed is set per type file |
| status | `ACTIVE` · `OBSOLETE` · `QUARANTINE` | column, checked for every type |
| attrs | object | type-specific values only, e.g. `{"flute_count": 4, "coating": "TiAlN"}` |
| qty_on_hand, bin_location | | |
| notes | text | copied word for word |
| created_at, updated_at | timestamp | |

Decimals are stored as **strings** in the JSON output (for example `"12.000"`, not `12`). That keeps the exact value and the trailing zeros the export needs, which a JavaScript float would lose.

## 2. Type files

One file per type: [DRILL](types/DRILL.json), [END_MILL](types/END_MILL.json), [INSERT](types/INSERT.json), [BUILD_PLATE](types/BUILD_PLATE.json). The required fields are a draft for tool engineers to confirm.

```json
{
  "type": "END_MILL",
  "label": "End mill",
  "fields": {
    "diameter_mm":     { "kind": "decimal", "unit": "mm", "scale": 3, "exclusiveMinimum": 0, "required": true },
    "flute_count":     { "kind": "integer", "minimum": 1, "required": true },
    "coolant_through": { "kind": "boolean" },
    "coating":         { "kind": "enum", "values": ["TiAlN", "AlTiN", "TiN", "TiCN", "AlCrN", "DLC", "UNCOATED"] }
  }
}
```

- **Kinds:** `decimal` (with `scale`, the number of decimal places), `integer`, `boolean`, `text` and `enum` (with `values`).
- **Ranges:** `minimum`, `maximum` and `exclusiveMinimum`, all optional.
- **Required:** `required: true` makes a field required. Without it, the field is optional.
- **Which fields are columns:** `diameter_mm` and `overall_length_mm` are columns. Every other field goes in `attrs`.
- **A field name means the same thing in every file.** If `coating` appears in three files, its definition must match in all three; only `required` may differ. The loader refuses to start if two files disagree. This keeps search and the export consistent.

**Adding a type:** copy a file, rename it to `types/REAMER.json` and edit its fields. Nothing else changes, and the type isn't exported to CAM until it's added to the allowlist (section 5).

## 3. Validation (in code)

Every row is checked against its type file. All problems are collected per row, not just the first:

1. `tool_type` has no file → `unknown tool_type REAMR`
2. A field isn't listed in the type file → `point_angle_deg not defined for BUILD_PLATE`
3. A value is the wrong kind or out of range → `flute_count must be integer, got "four"`
4. A required field is missing → `missing required flute_count`
5. `status` isn't one of the three values → `invalid status ACTIV`
A row that fails is listed in the report and left out of the output. Fixes happen in SQL Server, and the migration runs again.

**Duplicate tool numbers.** Rows sharing a `tool_number` are compared on every field except `tool_id`, `qty_on_hand`, `bin_location` and the timestamps. `notes` is compared too: merging two different notes would mean losing one or rewriting both.

- **All match → merged into one tool** (about 30 pairs). The merged tool keeps the newer `tool_id`. `qty_on_hand` is the sum, `created_at` the earliest and `updated_at` the latest. If the bins differ, the newer row's bin is kept and the report flags it with the split, e.g. `T-05510 merged: qty 4 @ A-12 + 6 @ C-03 → 10 @ C-03 (review bin)`.
- **Any field differs → both rows rejected** (about 7 pairs). Neither row is in the output, and the report lists every difference: `T-07733 rejected: diameter_mm: 8.000 vs 8.500`. **A tool engineer decides which row is right**, and the fix is made in SQL Server like any other failure. Cutover is blocked until none are left. Picking the older row changes what CAM sees, because CAM has been getting the newer one.

A **bin flag** on a merged tool doesn't block cutover. What to do with stock split across two bins is decided later.

Duplicates are checked before type validation. A merged tool is then validated like any other row.

**Mapping from old columns:** an old column with a value becomes the field of the same name. An empty old column is left out. If an old column has a value but the type file doesn't list that field, that's rule 2, so the row fails.

## 4. Pulling attributes out of notes

`notes` is never changed. Each match gets one of three outcomes: **applied** (the value goes into the row), **matches column** (the notes agree with a value already there, so nothing to do) or **review** (flagged in the report and the row is unchanged).

| Pattern (case-insensitive) | Type | Outcome |
|---|---|---|
| `coating: X`, `coating:X;`, `X coated`, with X a known coating | any type with `coating` | applied as `coating`, spelled the standard way |
| a coating that isn't on the list, or two different coatings in one note | any | review |
| `min thickness N mm` | BUILD_PLATE | applied as `min_thickness_mm` (a limit: resurface down to it, then scrap the plate) |
| `LOC N mm` | DRILL | applied as `flute_length_mm` if that's empty, matches column if equal, review if different |
| `LOC N mm` | END_MILL | review (on end mills, length of cut ≠ flute length) |
| `ball nose` | END_MILL | review (`end_form` field later) |
| `NxD` | DRILL | review |
| `grade X` | INSERT | matches column if it equals `insert_grade`, otherwise review |
| any pattern on a type that doesn't have the field | any | review |

Text that matches no pattern, like `use for Ti only` or `resurfaced 2x`, stays in notes and isn't reported.

## 5. CAM export contract: `tool_export.csv`

**Rows:** only tools whose type is on the export allowlist, which is `DRILL`, `END_MILL` and `INSERT`. The CAM import rejects the whole file if it sees a `TYPE` it doesn't know. So this list lives in the export code, not in the type files, and changes only once CAM is confirmed to accept the new type. There's one row per tool, sorted by `TOOL_NO` using plain character order, not locale-aware sorting.

**File:** UTF-8 with no byte-order mark. Every line ends with CRLF, including the last one, and there's no blank line after it. A field containing a comma, a `"` or a line break is wrapped in double quotes, and any `"` inside it is doubled:

```
1/2" DRILL      →  "1/2"" DRILL"
6.8 DRILL, 3XD  →  "6.8 DRILL, 3XD"
12MM 4FL SQ EM  →  12MM 4FL SQ EM
```

| Column | Source | Format |
|---|---|---|
| TOOL_NO | tool_number | as is |
| TYPE | tool_type | as is |
| DESC | description | as is, quoted as above |
| DIA | diameter_mm | 3 dp |
| OAL | overall_length_mm | 3 dp |
| FLUTES | attrs.flute_count | integer |
| CORNER_R | attrs.corner_radius_mm | 3 dp (0.000 ≠ empty) |
| POINT_ANG | attrs.point_angle_deg | 2 dp |
| FLUTE_LEN | attrs.flute_length_mm | 3 dp |
| COOLANT | attrs.coolant_through | `1` / `0` |
| ISO_CODE | attrs.iso_designation | as is |
| GRADE | attrs.insert_grade | as is |
| STATUS | status | as is |

Missing values become empty fields. Numbers are formatted from the stored decimal strings and never pass through a float.

**The check:** the fixture includes the real `tool_export.csv` lines for its rows, duplicates included.
1. The header and the CRLF after every line must match exactly.
2. For each `tool_number`, the regenerated row must be byte-identical to the **last** old line for it. That's the row CAM actually keeps, because it keeps the last row it reads, and the old export puts the newer `tool_id` last.
3. Tool numbers missing from the new file must all be failed or rejected rows, and they're listed as "not exported (failed/rejected)".

At cutover there are no failures or rejects, so every tool number matches.

## Later: Postgres

The same shape becomes one `tools` table: the shared fields above as columns, plus `attrs jsonb`, with `tool_id` as the key and a unique constraint on `tool_number` from day one, since the migration has already removed the duplicates. The type files can stay as files that the application checks against, or be loaded into tables and enforced by a database trigger, as in the earlier draft. That decision is deferred until Postgres is set up.
