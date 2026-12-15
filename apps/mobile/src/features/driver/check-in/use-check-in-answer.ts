import { ApiError } from "@roadvant/api-client";
import type { CheckInAnswer } from "@roadvant/shared/check-ins";
import { randomUUID } from "expo-crypto";
import * as Location from "expo-location";
import { useCallback, useState } from "react";

import { logger } from "@/lib/logger";

import { useAnswerCheckIn } from "./answer-check-in.mutation";
import type { CheckInAnswerInput } from "./answer-check-in.mutation";

/** A fix that takes longer than this is skipped: the answer matters more. */
const ANSWER_FIX_TIMEOUT_MS = 4000;

export type CheckInChoice = {
  answer: CheckInAnswer;
  delayMinutes: CheckInAnswerInput["delayMinutes"];
  note: string | null;
};

type PendingAnswer = CheckInAnswerInput & { status: "sending" | "failed" };

/**
 * The driver's answer until the server confirms it, like the chat outbox: a
 * failed send stays, marked not sent, and a retry resends the very same
 * answer (same `commandId`, same position), so it records once. A check-in
 * that closed meanwhile (404, 409) drops the answer and reports `closed`.
 */
export function useCheckInAnswer(
  userId: string,
  requestId: string,
  checkInId: string
) {
  const { mutateAsync: sendAnswer } = useAnswerCheckIn(userId, requestId);
  const [pending, setPending] = useState<PendingAnswer | null>(null);
  const [closed, setClosed] = useState(false);

  const deliver = useCallback(
    async (answer: CheckInAnswerInput) => {
      setPending({ ...answer, status: "sending" });

      try {
        await sendAnswer(answer);
        setPending(null);
      } catch (error) {
        if (error instanceof ApiError && [404, 409].includes(error.status)) {
          setPending(null);
          setClosed(true);

          return;
        }

        // Handled in full: the answer stays, marked not sent, for a retry.
        setPending({ ...answer, status: "failed" });
      }
    },
    [sendAnswer]
  );

  const submit = useCallback(
    async (choice: CheckInChoice) => {
      const position = await answerPosition();

      await deliver({
        checkInId,
        commandId: randomUUID(),
        position,
        ...choice,
      });
    },
    [checkInId, deliver]
  );

  const retry = useCallback(() => {
    if (pending) {
      void deliver(pending);
    }
  }, [deliver, pending]);

  return {
    status: pending?.status ?? null,
    closed,
    submit,
    retry,
  };
}

/** One fresh fix to go with the answer, when the phone can give one quickly. */
async function answerPosition() {
  try {
    const permission = await Location.getForegroundPermissionsAsync();

    if (permission.status !== "granted") {
      return null;
    }

    const fix = await Promise.race([
      Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      }),
      // oxlint-disable-next-line promise/avoid-new -- getCurrentPositionAsync has no timeout of its own.
      new Promise<null>((resolve) => {
        setTimeout(() => resolve(null), ANSWER_FIX_TIMEOUT_MS);
      }),
    ]);

    return fix
      ? { latitude: fix.coords.latitude, longitude: fix.coords.longitude }
      : null;
  } catch (error) {
    // Best effort: the answer goes without a position.
    logger.warn("Could not read a position for a check-in answer", error);

    return null;
  }
}
