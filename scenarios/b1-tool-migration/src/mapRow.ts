import type { OldRow, Tool, TypeRegistry } from "./model.ts";

/**
 * Maps an old row to the new shape. Shared columns stay columns; every other non-null column goes to attrs
 * under the same name. A 0/1 value becomes a boolean when the type file says the field is boolean.
 * Does no validation (validateTool does) and never changes the input row.
 */
export function mapOldRow(row: OldRow, types: TypeRegistry): Tool {
  throw new Error("not implemented");
}
