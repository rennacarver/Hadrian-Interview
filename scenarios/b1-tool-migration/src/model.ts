// Shared shapes. See model.md.

/** A row as read from SQL Server (fixture). Decimals are strings ("12.000"), BIT is 0/1, NULL is null. */
export interface OldRow {
  tool_id: number;
  tool_number: string;
  tool_type: string;
  description: string | null;
  manufacturer: string | null;
  mfr_part_number: string | null;
  diameter_mm: string | null;
  overall_length_mm: string | null;
  status: string | null;
  qty_on_hand: number | null;
  bin_location: string | null;
  notes: string | null;
  created_at: string | null;
  updated_at: string | null;
  /** Every other old column (point_angle_deg, flute_count, plate_material, ...). */
  [column: string]: string | number | null;
}

export type AttrValue = string | number | boolean;

/** A tool in the new model. Decimals are strings; attrs holds type-specific values only. */
export interface Tool {
  tool_id: number;
  tool_number: string;
  tool_type: string;
  description: string | null;
  manufacturer: string | null;
  mfr_part_number: string | null;
  diameter_mm: string | null;
  overall_length_mm: string | null;
  status: string | null;
  attrs: Record<string, AttrValue>;
  qty_on_hand: number | null;
  bin_location: string | null;
  notes: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export type FieldKind = "decimal" | "integer" | "boolean" | "text" | "enum";

export interface FieldDef {
  kind: FieldKind;
  unit?: string;
  scale?: number;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  values?: string[];
  required?: boolean;
}

export interface TypeDef {
  type: string;
  label: string;
  fields: Record<string, FieldDef>;
}

export type TypeRegistry = Map<string, TypeDef>;

/** Fields stored as columns on Tool. Every other field in a type file lives in attrs. */
export const COLUMN_FIELDS = ["diameter_mm", "overall_length_mm"] as const;

export type ExtractionOutcome = "applied" | "matches_column" | "review";

export interface Extraction {
  tool_number: string;
  matched_text: string;
  field: string | null;
  value: AttrValue | null;
  outcome: ExtractionOutcome;
  reason: string;
}

export interface Failure {
  tool_id: number;
  tool_number: string;
  errors: string[];
}

export interface Reject {
  tool_number: string;
  tool_ids: number[];
  differences: string[];
}

export interface Merge {
  tool_number: string;
  tool_ids: number[];
  kept_tool_id: number;
  qty_on_hand: number | null;
  /** Set when the merged rows had different bins, e.g. "qty 4 @ A-12 + 6 @ C-03 → 10 @ C-03 (review bin)". */
  bin_flag: string | null;
}

export interface MigrationResult {
  rows_read: number;
  tools: Tool[];
  failures: Failure[];
  rejects: Reject[];
  merges: Merge[];
  extractions: Extraction[];
}

export interface CheckResult {
  ok: boolean;
  matched: number;
  problems: string[];
}
