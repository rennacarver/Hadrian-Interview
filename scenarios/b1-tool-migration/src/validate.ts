import type { Tool, TypeRegistry } from "./model.ts";

/** Checks a tool against its type file and the status rule. Returns every problem found (empty = valid). */
export function validateTool(tool: Tool, types: TypeRegistry): string[] {
  throw new Error("not implemented");
}
