// Exact decimal handling on strings. Never goes through a JS float.

/** Formats a decimal string to exactly `scale` places ("6.8", 3 → "6.800"). Throws if it has more places than `scale`. */
export function formatDecimal(value: string, scale: number): string {
  throw new Error("not implemented");
}

/** Compares two decimal strings exactly: -1, 0 or 1. */
export function compareDecimal(a: string, b: string): -1 | 0 | 1 {
  throw new Error("not implemented");
}

/** True if the string is a plain decimal: optional minus, digits, optional fraction. */
export function isDecimal(value: string): boolean {
  throw new Error("not implemented");
}
