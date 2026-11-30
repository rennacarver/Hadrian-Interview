import type { Tool } from "./model.ts";

/** Types CAM accepts. A type is added here only once CAM is confirmed to know it. */
export const EXPORT_TYPES: readonly string[] = ["DRILL", "END_MILL", "INSERT"];

export const EXPORT_HEADER =
  "TOOL_NO,TYPE,DESC,DIA,OAL,FLUTES,CORNER_R,POINT_ANG,FLUTE_LEN,COOLANT,ISO_CODE,GRADE,STATUS";

/** Quotes a field if it contains a comma, a double quote or a line break; doubles any quote inside. */
export function csvField(value: string): string {
  throw new Error("not implemented");
}

/** Builds tool_export.csv: header, one CRLF-terminated row per allowlisted tool, sorted by tool_number, no BOM. */
export function toExportCsv(tools: Tool[]): string {
  throw new Error("not implemented");
}
