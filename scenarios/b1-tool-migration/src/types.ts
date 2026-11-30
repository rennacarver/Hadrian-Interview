import type { TypeRegistry } from "./model.ts";

/** Loads every types/*.json file. Throws if a file is malformed or if two files define the same field differently (only "required" may differ). */
export function loadTypes(dir: string): TypeRegistry {
  throw new Error("not implemented");
}
