import type { CheckResult } from "./model.ts";

/**
 * Compares the regenerated export with the old one: same header and line endings, and for each tool_number
 * the new row equals the old export's last row for it. Tool numbers missing from the new file must be in
 * notExported (tool_number → reason).
 */
export function checkExport(newCsv: string, oldCsv: string, notExported: Map<string, string>): CheckResult {
  throw new Error("not implemented");
}
