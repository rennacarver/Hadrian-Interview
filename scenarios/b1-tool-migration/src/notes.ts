import type { Extraction, Tool, TypeDef } from "./model.ts";

/** Finds attributes in tool.notes. Does not change the tool. Text that matches no pattern is ignored. */
export function extractFromNotes(tool: Tool, typeDef: TypeDef): Extraction[] {
  throw new Error("not implemented");
}

/** Returns a copy of the tool with "applied" extractions written to attrs. notes is never changed. */
export function applyExtractions(tool: Tool, extractions: Extraction[]): Tool {
  throw new Error("not implemented");
}
