import { useOpenCreateDelivery } from "@/features/deliveries/create-delivery/create-delivery-provider";
import { useHotkey } from "@/hooks/use-hotkey";

/** App-wide single-key shortcuts; ⌘K lives with the command menu. */
export function GlobalShortcuts() {
  const openCreateDelivery = useOpenCreateDelivery();

  useHotkey("c", () => openCreateDelivery?.(), {
    enabled: openCreateDelivery !== null,
  });

  return null;
}
