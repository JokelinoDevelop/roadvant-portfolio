// Distinguishable on the navy map panel, and clear of teal, ochre and red,
// which mean time state; sessions cycle through them.
const SESSION_COLORS = [
  "#8b9cff",
  "#67e8f9",
  "#f0abfc",
  "#c4b5fd",
  "#bae6fd",
] as const;

export function sessionColor(sessionIndex: number) {
  return SESSION_COLORS[sessionIndex % SESSION_COLORS.length] ?? "#8b9cff";
}
