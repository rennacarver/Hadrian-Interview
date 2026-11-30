import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { OldRow, Tool, TypeRegistry } from "../src/model.ts";
import { loadTypes } from "../src/types.ts";

export const ROOT = join(import.meta.dirname, "..");
export const TYPES_DIR = join(ROOT, "types");

/** An old SQL Server row with every column NULL except the ones given. */
export function oldRow(overrides: Partial<OldRow> & Pick<OldRow, "tool_id" | "tool_number" | "tool_type">): OldRow {
  return {
    description: null,
    manufacturer: null,
    mfr_part_number: null,
    diameter_mm: null,
    overall_length_mm: null,
    status: "ACTIVE",
    qty_on_hand: null,
    bin_location: null,
    notes: null,
    created_at: null,
    updated_at: null,
    point_angle_deg: null,
    flute_length_mm: null,
    coolant_through: null,
    flute_count: null,
    corner_radius_mm: null,
    helix_angle_deg: null,
    iso_designation: null,
    insert_grade: null,
    cutting_edges: null,
    plate_material: null,
    plate_x_mm: null,
    plate_y_mm: null,
    surface_finish: null,
    ...overrides,
  } as OldRow;
}

/** A new-model tool with sensible empty defaults. */
export function tool(overrides: Partial<Tool> & Pick<Tool, "tool_number" | "tool_type">): Tool {
  return {
    tool_id: 1,
    description: null,
    manufacturer: null,
    mfr_part_number: null,
    diameter_mm: null,
    overall_length_mm: null,
    status: "ACTIVE",
    attrs: {},
    qty_on_hand: null,
    bin_location: null,
    notes: null,
    created_at: null,
    updated_at: null,
    ...overrides,
  };
}

/** A valid END_MILL: the starting point for validation tests. */
export function endMill(overrides: Partial<Tool> = {}): Tool {
  return tool({
    tool_number: "T-04512",
    tool_type: "END_MILL",
    diameter_mm: "12.000",
    overall_length_mm: "83.000",
    attrs: { flute_count: 4 },
    ...overrides,
  });
}

export function loadFixtureRows(): OldRow[] {
  return JSON.parse(readFileSync(join(ROOT, "fixture", "old_tools.json"), "utf8"));
}

export function loadOldExport(): string {
  return readFileSync(join(ROOT, "fixture", "old_tool_export.csv"), "utf8");
}

let cachedTypes: TypeRegistry | undefined;
/** The real types/ directory, loaded once (lazily, so a failing loader fails tests one by one). */
export function realTypes(): TypeRegistry {
  return (cachedTypes ??= loadTypes(TYPES_DIR));
}
