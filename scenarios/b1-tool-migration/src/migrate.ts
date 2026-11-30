import type { MigrationResult, OldRow, TypeRegistry } from "./model.ts";

/** Runs the whole migration in memory: duplicates → map → notes → validate. Never changes the input rows. */
export function migrate(rows: OldRow[], types: TypeRegistry): MigrationResult {
  throw new Error("not implemented");
}

/** tool_number → reason, for every failed or rejected tool_number (input to checkExport). */
export function notExportedReasons(result: MigrationResult): Map<string, string> {
  throw new Error("not implemented");
}
