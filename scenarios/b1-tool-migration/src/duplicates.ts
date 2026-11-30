import type { Merge, OldRow, Reject } from "./model.ts";

/** Groups old rows by tool_number. Identical groups merge into one row (qty summed, newer tool_id kept); groups that differ are rejected. */
export function resolveDuplicates(rows: OldRow[]): { rows: OldRow[]; merges: Merge[]; rejects: Reject[] } {
  throw new Error("not implemented");
}
