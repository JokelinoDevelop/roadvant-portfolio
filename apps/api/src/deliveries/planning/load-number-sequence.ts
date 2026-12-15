/** A load number read as a sequence: everything before its trailing digits, and the digits. */
export type LoadNumberParts = { prefix: string; digits: string };

/** The prefix and trailing digits of a load number; null when it does not end in a number. */
export function splitLoadNumber(loadNumber: string): LoadNumberParts | null {
  const match = /^(?<prefix>.*?)(?<digits>\d+)$/u.exec(loadNumber.trim());

  if (!match?.groups?.digits) {
    return null;
  }

  return { prefix: match.groups.prefix ?? "", digits: match.groups.digits };
}

/**
 * The number after `highest` in the sequence, keeping the zero padding of
 * the latest number (`LD-0099` → `LD-0100`).
 */
export function nextLoadNumber(
  prefix: string,
  highest: bigint,
  width: number
): string {
  return `${prefix}${(highest + 1n).toString().padStart(width, "0")}`;
}
