import { MAX_DELIVERY_MESSAGE_LENGTH } from "@roadvant/shared/delivery-messages";
import { SendHorizontal } from "lucide-react-native";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { fontFamilies } from "@/lib/fonts";
import { useThemeColors } from "@/lib/theme-colors";
import { cn } from "@/lib/utils";

type MessageComposerProps = {
  /** Takes the text; a failed send stays in the thread to retry from there. */
  onSend: (body: string) => void;
  /** Names who reads it: "Message Cedar Ridge". */
  placeholder: string;
};

/** A growing text field and a send button; blank drafts never send. */
export function MessageComposer({ onSend, placeholder }: MessageComposerProps) {
  const colors = useThemeColors();
  const [draft, setDraft] = useState("");
  const body = draft.trim();
  const tooLong = body.length > MAX_DELIVERY_MESSAGE_LENGTH;
  const canSend = body.length > 0 && !tooLong;

  function send() {
    if (!canSend) {
      return;
    }

    onSend(body);
    setDraft("");
  }

  return (
    <View className="gap-y-1.5">
      <View className="flex-row items-end gap-x-2">
        <TextInput
          accessibilityLabel="Message"
          multiline
          onChangeText={setDraft}
          placeholder={placeholder}
          placeholderTextColor={colors.mutedForeground}
          cursorColor={colors.foreground}
          selectionColor={colors.accent}
          value={draft}
          className="bg-chip rounded-panel max-h-32 min-h-11 flex-1 px-3.5 py-2.5"
          style={{
            color: colors.foreground,
            fontFamily: fontFamilies.regular,
            fontSize: 17,
          }}
        />
        <Pressable
          accessibilityLabel="Send message"
          accessibilityRole="button"
          accessibilityState={{ disabled: !canSend }}
          disabled={!canSend}
          onPress={send}
          className={cn(
            "bg-primary h-11 w-11 items-center justify-center rounded-full active:opacity-70",
            !canSend && "opacity-40"
          )}
        >
          <SendHorizontal
            color={colors.primaryForeground}
            size={20}
            strokeWidth={2}
          />
        </Pressable>
      </View>
      {tooLong ? (
        <AppText className="text-caption text-destructive">
          Messages can be up to {MAX_DELIVERY_MESSAGE_LENGTH} characters.
        </AppText>
      ) : null}
    </View>
  );
}
