// oxlint-disable no-bitwise -- Hashing and the seeded generator work on 32-bit integers.
import { createHash } from "node:crypto";

/** A repeatable source of numbers: the same seed gives the same sequence. */
export type Random = {
  /** A number in [min, max). */
  between: (min: number, max: number) => number;
  /** A whole number in [min, max]. */
  int: (min: number, max: number) => number;
  pick: <T>(items: readonly T[]) => T;
};

/** A 32-bit FNV-1a hash, for turning names into seeds. */
export function hashText(text: string): number {
  let hash = 0x81_1c_9d_c5;

  for (const character of text) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01_00_01_93);
  }

  return hash >>> 0;
}

/** Mulberry32: small, fast and good enough to vary a simulation. */
export function createRandom(seed: number): Random {
  let state = seed >>> 0;

  function draw() {
    state = (state + 0x6d_2b_79_f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  }

  return {
    between: (min, max) => min + (max - min) * draw(),
    int: (min, max) => min + Math.floor((max - min + 1) * draw()),
    pick: (items) => {
      const item = items[Math.floor(items.length * draw())];

      if (item === undefined) {
        throw new Error("Cannot pick from an empty list");
      }

      return item;
    },
  };
}

/**
 * A UUID that is always the same for the same parts, shaped as version 4 so
 * the API's UUID validation accepts it. Used for a phone's installation and
 * for command identities, which must survive a restart of the simulator.
 */
export function stableUuid(...parts: string[]): string {
  const hex = createHash("sha256").update(parts.join("\u0000")).digest("hex");

  const variant = ((Number.parseInt(hex.charAt(16), 16) & 0x3) | 0x8).toString(
    16
  );

  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `${variant}${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}
