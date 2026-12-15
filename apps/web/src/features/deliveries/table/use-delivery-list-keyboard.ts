import { useHotkey } from "@/hooks/use-hotkey";

import type { DeliveryListItem } from "../deliveries.types";

type DeliveryListKeyboardOptions = {
  rows: DeliveryListItem[];
  peekId: string | undefined;
  onPeek: (id?: string) => void;
  onOpen: (id: string) => void;
  /** Record arrival on the previewed row, when it allows it. */
  onRecordArrival: (row: DeliveryListItem) => void;
};

/**
 * List shortcuts: J/K move the preview down and up the page, Enter opens the
 * previewed delivery, Esc closes the preview, A records an arrival. Plain
 * keys never fire while typing or inside a dialog (see useHotkey).
 */
export function useDeliveryListKeyboard({
  rows,
  peekId,
  onPeek,
  onOpen,
  onRecordArrival,
}: DeliveryListKeyboardOptions) {
  const index = rows.findIndex((row) => row.id === peekId);
  const peeked = index === -1 ? undefined : rows[index];

  function move(step: 1 | -1) {
    const target =
      index === -1 ? rows.at(step === 1 ? 0 : -1) : rows[index + step];

    if (target) {
      onPeek(target.id);
    }
  }

  useHotkey("j", () => move(1));
  useHotkey("k", () => move(-1));

  useHotkey("enter", () => peekId && onOpen(peekId), {
    enabled: peekId !== undefined,
  });

  useHotkey("escape", () => onPeek(), {
    enabled: peekId !== undefined,
  });

  useHotkey("a", () => peeked && onRecordArrival(peeked), {
    enabled: peeked !== undefined,
  });
}
