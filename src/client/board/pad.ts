// The pure part of the number pad (no DOM): which key press means what.

/** A digit 1..n, "erase" (Backspace, Delete, 0), or null for any other key. */
export function padKey(key: string, n: number): number | "erase" | null {
  if (key === "Backspace" || key === "Delete" || key === "0") return "erase";
  if (!/^[1-9]$/.test(key)) return null;
  const d = Number(key);
  return d <= n ? d : null;
}
