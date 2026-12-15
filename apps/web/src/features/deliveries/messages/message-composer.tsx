import { MAX_DELIVERY_MESSAGE_LENGTH } from "@roadvant/shared/delivery-messages";
import { SendHorizontal } from "lucide-react";
import { useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type MessageComposerProps = {
  onSend: (body: string) => void;
  /** Names who reads it: "Message Lucas". */
  placeholder: string;
};

/** Enter sends, Shift+Enter starts a new line; blank drafts never send. */
export function MessageComposer({ onSend, placeholder }: MessageComposerProps) {
  const [draft, setDraft] = useState("");
  const body = draft.trim();
  const tooLong = body.length > MAX_DELIVERY_MESSAGE_LENGTH;
  const canSend = body.length > 0 && !tooLong;

  function send(event?: FormEvent) {
    event?.preventDefault();

    if (!canSend) {
      return;
    }

    onSend(body);
    setDraft("");
  }

  function sendOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      send(event);
    }
  }

  return (
    <form className="grid gap-1.5" onSubmit={send}>
      <div className="flex items-end gap-2">
        <Textarea
          aria-label="Message"
          className="max-h-40 min-h-10 resize-none"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={sendOnEnter}
          placeholder={placeholder}
          rows={1}
          value={draft}
        />
        <Button
          aria-label="Send message"
          disabled={!canSend}
          size="icon"
          type="submit"
        >
          <SendHorizontal aria-hidden="true" />
        </Button>
      </div>
      {tooLong ? (
        <p className="text-destructive-text text-xs">
          Messages can be up to {MAX_DELIVERY_MESSAGE_LENGTH} characters.
        </p>
      ) : (
        <p className="text-subtle-foreground text-xs">
          Enter to send · Shift+Enter for a new line
        </p>
      )}
    </form>
  );
}
