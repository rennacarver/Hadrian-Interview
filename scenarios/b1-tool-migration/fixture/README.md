# Fixture

- `old_tools.json` holds 21 rows shaped like SQL Server output: decimals as strings, BIT as 0/1, NULL as null. They're built to hit every rule in spec.md.
- `old_tool_export.csv` is the old CAM export for those rows: CRLF line endings, no byte-order mark, sorted by TOOL_NO then tool_id, with BUILD_PLATE left out.

**Only 4 export lines are real** (T-01877, T-03302, T-04512, T-09021, as pasted from the real tool_export.csv). The other lines were written by hand following the export rules. Replace them with real rows and real export lines before trusting the check.
