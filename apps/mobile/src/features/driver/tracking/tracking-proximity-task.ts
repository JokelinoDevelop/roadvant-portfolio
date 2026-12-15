import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { z } from "zod";

import { logger } from "@/lib/logger";

import { proximityEventDeps } from "./tracking-proximity-deps";
import { onRegionEvent } from "./tracking-proximity-events";
import { PROXIMITY_TASK_NAME } from "./tracking-task-name";

const regionEventSchema = z.object({
  eventType: z.enum(Location.GeofencingEventType),
  region: z.object({ identifier: z.string() }),
});

async function handleRegionEvent({
  data,
  error,
}: TaskManager.TaskManagerTaskBody<unknown>) {
  if (error) {
    logger.warn("Region monitoring reported an error", error);

    return;
  }

  const parsed = regionEventSchema.safeParse(data);

  if (!parsed.success) {
    return;
  }

  await onRegionEvent(
    await proximityEventDeps(),
    {
      kind:
        parsed.data.eventType === Location.GeofencingEventType.Enter
          ? "enter"
          : "exit",
      identifier: parsed.data.region.identifier,
    },
    Date.now()
  );
}

// Defined at module scope so a headless launch can deliver region events.
TaskManager.defineTask(PROXIMITY_TASK_NAME, handleRegionEvent);
