import type { NotificationTaskPayload } from "expo-notifications";
import { z } from "zod";

const wakeDataSchema = z.object({
  kind: z.literal("tracking_wake"),
  sessionId: z.uuid(),
});

/** Wake data sent as a JSON string. */
const wakeJsonSchema = z
  .string()
  .transform((value, context) => {
    try {
      return JSON.parse(value);
    } catch {
      context.addIssue({ code: "custom", message: "Not JSON" });

      return z.NEVER;
    }
  })
  .pipe(wakeDataSchema);

/**
 * A silent wake push as the platforms deliver its data: Android as a JSON
 * string (`dataString`), iOS as an object or JSON string under `body`, or flat.
 */
const wakePayloadSchema = z.object({
  data: z.union([
    z.object({ dataString: wakeJsonSchema }),
    z.object({ body: z.union([wakeDataSchema, wakeJsonSchema]) }),
    wakeDataSchema,
  ]),
});

/** The session a silent wake push names, or null for any other payload. */
export function wakeSessionIdOf(payload: NotificationTaskPayload) {
  const parsed = wakePayloadSchema.safeParse(payload);

  if (!parsed.success) {
    return null;
  }

  const { data } = parsed.data;

  if ("dataString" in data) {
    return data.dataString.sessionId;
  }

  return "body" in data ? data.body.sessionId : data.sessionId;
}

export type TrackingWakeDeps = {
  /** The signed-in account; null when signed out or before the session loads. */
  currentAccountId: () => string | null;
  /** The session this phone is collecting for, if any. */
  collectorSession: () => { id: string; accountId: string } | null;
  /** Restores native collection if it was lost (never starts a new session). */
  recover: () => Promise<void>;
  /** One fresh fix for the recording session, when collection is running. */
  captureFix: () => Promise<void>;
  /** Uploads what the phone holds. */
  sync: () => Promise<void>;
};

/**
 * Handles a silent wake push: for the session this phone is recording for
 * the signed-in driver, restores collection, takes one fix and uploads.
 * Anything else (another session, another account, signed out, no session)
 * is ignored, so a wake can never start tracking. Shows no UI.
 */
export async function handleTrackingWake(
  payload: NotificationTaskPayload,
  deps: TrackingWakeDeps
): Promise<"handled" | "ignored"> {
  const sessionId = wakeSessionIdOf(payload);
  const accountId = deps.currentAccountId();
  const collector = deps.collectorSession();

  if (
    !(sessionId && accountId && collector) ||
    collector.id !== sessionId ||
    collector.accountId !== accountId
  ) {
    return "ignored";
  }

  await deps.recover();
  await deps.captureFix();
  await deps.sync();

  return "handled";
}
