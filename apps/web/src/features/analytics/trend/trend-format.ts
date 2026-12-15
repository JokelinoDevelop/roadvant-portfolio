import { Temporal } from "@js-temporal/polyfill";

import type { AnalyticsReport } from "../analytics.types";

/** A trend bucket's label: "Nov 3", or "Week of Nov 3" for weekly buckets. */
export function formatBucket(
  bucketStart: string,
  granularity: AnalyticsReport["trend"]["granularity"]
) {
  const date = Temporal.PlainDate.from(bucketStart).toLocaleString("en-US", {
    day: "numeric",
    month: "short",
  });

  return granularity === "week" ? `Week of ${date}` : date;
}

/** The same label for an axis tick, where "Week of" would repeat on every one. */
export function formatBucketTick(
  bucketStart: string,
  granularity: AnalyticsReport["trend"]["granularity"]
) {
  return formatBucket(bucketStart, granularity).replace("Week of ", "");
}
