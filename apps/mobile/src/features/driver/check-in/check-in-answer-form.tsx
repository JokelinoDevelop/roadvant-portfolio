import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import type { DriverCheckInResponseDtoOutput } from "@roadvant/api-client";
import {
  CHECK_IN_ANSWER_LABELS,
  CHECK_IN_ANSWERS,
  CHECK_IN_DELAY_MINUTES,
  MAX_CHECK_IN_NOTE_LENGTH,
} from "@roadvant/shared/check-ins";
import { useState } from "react";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { Button } from "@/components/ui/button";
import { FilterChip } from "@/components/ui/filter-chip";
import { TextField } from "@/components/ui/text-field";

import { useNow } from "../appointments/use-now";
import type { PhoneMotion } from "./phone-motion";
import { useCheckInAnswer } from "./use-check-in-answer";
import type { CheckInChoice } from "./use-check-in-answer";

const EXPIRY_REFRESH_MS = 15_000;

type CheckInAnswerFormProps = {
  checkIn: DriverCheckInResponseDtoOutput;
  userId: string;
  requestId: string;
  loadNumber: string;
  motion: PhoneMotion;
  onDone: () => void;
};

/**
 * The check-in's answers, offered only while the phone is stationary. While
 * it moves the sheet only says it will ask later; when motion is unknown
 * (no location access, no fix yet) the driver first says they are stopped.
 * Answers are one large tap each; the delay and note are optional and
 * chosen first.
 */
export function CheckInAnswerForm({
  checkIn,
  userId,
  requestId,
  loadNumber,
  motion,
  onDone,
}: CheckInAnswerFormProps) {
  const now = useNow(EXPIRY_REFRESH_MS);
  const [saidStopped, setSaidStopped] = useState(false);
  const answer = useCheckInAnswer(userId, requestId, checkIn.id);

  const expired =
    answer.closed || Date.parse(checkIn.expiresAt) <= now.getTime();

  if (expired) {
    return (
      <Notice
        title="This check-in has ended"
        message="Your dispatcher may call you instead."
        onDone={onDone}
      />
    );
  }

  if (motion === "moving") {
    return (
      <Notice
        title="Check in once you've stopped"
        message="Keep your eyes on the road. We'll ask again when you've stopped."
        onDone={onDone}
      />
    );
  }

  if (motion === "unknown" && !saidStopped) {
    return (
      <View className="gap-4 px-5 pt-2 pb-4">
        <AppText weight="semibold" className="text-title">
          Are you stopped?
        </AppText>
        <AppText className="text-muted-foreground text-body">
          Only answer while the truck is parked.
        </AppText>
        <Button
          size="large"
          title="I'm stopped"
          onPress={() => setSaidStopped(true)}
        />
        <Button
          size="large"
          variant="secondary"
          title="Not yet"
          onPress={onDone}
        />
      </View>
    );
  }

  function handleAnswer(choice: CheckInChoice) {
    void answer.submit(choice);
  }

  function handleRetry() {
    answer.retry();
  }

  return (
    <AnswerChoices
      loadNumber={loadNumber}
      status={answer.status}
      onAnswer={handleAnswer}
      onRetry={handleRetry}
    />
  );
}

type AnswerChoicesProps = {
  loadNumber: string;
  status: ReturnType<typeof useCheckInAnswer>["status"];
  onAnswer: (
    choice: Parameters<ReturnType<typeof useCheckInAnswer>["submit"]>[0]
  ) => void;
  onRetry: () => void;
};

function AnswerChoices({
  loadNumber,
  status,
  onAnswer,
  onRetry,
}: AnswerChoicesProps) {
  const [delayMinutes, setDelayMinutes] =
    useState<CheckInChoice["delayMinutes"]>(null);

  const [note, setNote] = useState("");
  const sending = status === "sending";

  if (status === "failed") {
    return (
      <View className="gap-4 px-5 pt-2 pb-4">
        <AppText weight="semibold" className="text-title">
          Not sent
        </AppText>
        <AppText className="text-muted-foreground text-body">
          Check your connection and send your answer again.
        </AppText>
        <Button size="large" title="Send again" onPress={onRetry} />
      </View>
    );
  }

  return (
    <View className="gap-4 px-5 pt-2 pb-4">
      <AppText weight="semibold" className="text-title">
        Where are you on load {loadNumber}?
      </AppText>
      <View className="gap-2">
        <AppText weight="medium" className="text-label">
          Running late? (optional)
        </AppText>
        <View className="flex-row flex-wrap gap-2">
          {CHECK_IN_DELAY_MINUTES.map((minutes) => (
            <FilterChip
              key={minutes}
              label={minutes === 90 ? "90+ min" : `${minutes} min`}
              selected={delayMinutes === minutes}
              onPress={() =>
                setDelayMinutes((current) =>
                  current === minutes ? null : minutes
                )
              }
            />
          ))}
        </View>
      </View>
      <TextField
        label="Note (optional)"
        value={note}
        onChangeText={setNote}
        maxLength={MAX_CHECK_IN_NOTE_LENGTH}
        inputComponent={BottomSheetTextInput}
      />
      <View className="gap-2">
        {CHECK_IN_ANSWERS.map((choice) => (
          <Button
            key={choice}
            size="large"
            variant={choice === "on_my_way" ? "primary" : "secondary"}
            title={CHECK_IN_ANSWER_LABELS[choice]}
            disabled={sending}
            onPress={() =>
              onAnswer({
                answer: choice,
                delayMinutes,
                note: note.trim() || null,
              })
            }
          />
        ))}
      </View>
      {sending ? (
        <AppText className="text-muted-foreground text-meta text-center">
          Sending…
        </AppText>
      ) : null}
    </View>
  );
}

type NoticeProps = { title: string; message: string; onDone: () => void };

function Notice({ title, message, onDone }: NoticeProps) {
  return (
    <View className="gap-4 px-5 pt-2 pb-4">
      <AppText weight="semibold" className="text-title">
        {title}
      </AppText>
      <AppText className="text-muted-foreground text-body">{message}</AppText>
      <Button size="large" variant="secondary" title="Close" onPress={onDone} />
    </View>
  );
}
