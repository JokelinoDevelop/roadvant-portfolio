import { locationFixSchema } from "./storage/tracking-store-schema";
import type {
  LocalTrackingSession,
  LocationFix,
} from "./storage/tracking-store-schema";
import type { SamplingProfile } from "./tracking-proximity";

/** Native update interval requested from the OS (about one saved fix per minute). */
export const SAMPLE_INTERVAL_MS = 60_000;

/**
 * Minimum spacing between saved fixes. Slightly below the native interval so
 * provider timestamp jitter (e.g. a fix 59.7 s after the last) does not drop
 * every other minute. The first fresh fix after start is always kept.
 */
export const MIN_FIX_SPACING_MS = 55_000;

/** Near a stop: a fix every 15 seconds at high accuracy, so arrival and departure are sharp. */
export const PRECISE_SAMPLE_INTERVAL_MS = 15_000;

/** The precise counterpart of `MIN_FIX_SPACING_MS`, with the same jitter margin. */
export const PRECISE_MIN_FIX_SPACING_MS = 12_000;

/** How often the OS reports a fix, and how close saved fixes may be, per profile. */
export const SAMPLING_PROFILES: Record<
  SamplingProfile,
  { intervalMs: number; minSpacingMs: number; highAccuracy: boolean }
> = {
  normal: {
    intervalMs: SAMPLE_INTERVAL_MS,
    minSpacingMs: MIN_FIX_SPACING_MS,
    highAccuracy: false,
  },
  precise: {
    intervalMs: PRECISE_SAMPLE_INTERVAL_MS,
    minSpacingMs: PRECISE_MIN_FIX_SPACING_MS,
    highAccuracy: true,
  },
};

/** Matches the server's two-minute future allowance against receipt time (`tracking-time.ts`). */
export const FUTURE_FIX_TOLERANCE_MS = 120_000;

type SamplingState = Pick<
  LocalTrackingSession,
  "clientStartedAt" | "lastCapturedAt"
>;

/**
 * Chooses which native fixes to save: drops malformed, cached pre-start, future, and
 * duplicate/too-frequent fixes, keeping roughly one per sampling interval (a
 * minute normally, 15 seconds near a stop). Low accuracy is retained.
 */
export function selectSampledFixes(
  session: SamplingState,
  locations: unknown[],
  receivedAt: number,
  profile: SamplingProfile = "normal"
) {
  const { minSpacingMs } = SAMPLING_PROFILES[profile];

  const fixes = locations
    .flatMap((location) => {
      const parsed = locationFixSchema.safeParse(location);

      return parsed.success ? [parsed.data] : [];
    })
    // flatMap returns a new array, so sorting it in place mutates nothing shared.
    .sort((left, right) => left.timestamp - right.timestamp);

  const sampled: LocationFix[] = [];
  let { lastCapturedAt } = session;

  for (const fix of fixes) {
    const isPreStart = fix.timestamp < session.clientStartedAt;
    const isFuture = fix.timestamp > receivedAt + FUTURE_FIX_TOLERANCE_MS;

    const isTooSoon =
      lastCapturedAt !== null && fix.timestamp - lastCapturedAt < minSpacingMs;

    if (!isPreStart && !isFuture && !isTooSoon) {
      sampled.push(fix);

      lastCapturedAt = fix.timestamp;
    }
  }

  return sampled;
}
