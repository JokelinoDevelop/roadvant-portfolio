import { minutes, seconds, ThrottlerOptions } from "@nestjs/throttler";

import { env } from "@/env";

/**
 * Each limit counts one endpoint for one caller (a session, else an address;
 * see `throttler-tracker.ts`). `short` is sized for the web app's bursts on a
 * single endpoint: the deliveries list prefetches a delivery's detail as the
 * pointer passes over its row, so sweeping down a list calls the detail
 * endpoint once per row within a second or two. `medium` and `long` catch
 * sustained scraping. Routes that need a stricter ceiling set their own with
 * `@Throttle`.
 */
const PRODUCTION_THROTTLERS: ThrottlerOptions[] = [
  {
    blockDuration: seconds(30),
    limit: 60,
    name: "short",
    ttl: seconds(10),
  },
  {
    blockDuration: minutes(1),
    limit: 150,
    name: "medium",
    ttl: seconds(30),
  },
  {
    blockDuration: minutes(5),
    limit: 400,
    name: "long",
    ttl: minutes(1),
  },
];

/**
 * The e2e suite drives dozens of requests from one address in seconds, which
 * the real limits would (correctly) treat as abuse — and a `blockDuration`
 * lockout would then fail every test after it for reasons unrelated to what
 * they assert. The guard still runs; only the ceiling moves.
 */
const TEST_THROTTLERS: ThrottlerOptions[] = [
  { limit: Number.MAX_SAFE_INTEGER, name: "short", ttl: seconds(1) },
];

export const THROTTLER_OPTIONS: ThrottlerOptions[] =
  env.NODE_ENV === "test" ? TEST_THROTTLERS : PRODUCTION_THROTTLERS;
