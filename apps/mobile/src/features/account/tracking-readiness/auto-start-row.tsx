import { useEffect, useState } from "react";
import { Switch } from "react-native";

import { ListRow } from "@/components/ui/list-row";
import { proximityStore } from "@/features/driver/tracking/storage/tracking-database";
import { logger } from "@/lib/logger";
import { useThemeColors } from "@/lib/theme-colors";

type AutoStartRowProps = { accountId: string };

/**
 * "Start sharing automatically near pickup": off by default. When on, coming
 * near today's first pickup starts sharing through the usual start (same
 * permissions and server command) and says so; when off, the phone asks.
 */
export function AutoStartRow({ accountId }: AutoStartRowProps) {
  const colors = useThemeColors();
  const [enabled, setEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function read() {
      try {
        const store = await proximityStore();

        if (!cancelled) {
          setEnabled(store.autoStartNearPickup(accountId));
        }
      } catch (error) {
        logger.warn("Could not read the automatic start setting", error);
      }
    }

    void read();

    return () => {
      cancelled = true;
    };
  }, [accountId]);

  async function change(next: boolean) {
    try {
      const store = await proximityStore();
      store.setAutoStartNearPickup(accountId, next);
      setEnabled(next);
    } catch (error) {
      logger.warn("Could not save the automatic start setting", error);
    }
  }

  return (
    <ListRow
      position="last"
      title="Start sharing near pickup"
      subtitle="Starts automatically when you reach today’s first pickup. Off: Roadvant asks you first."
      trailing={
        <Switch
          accessibilityLabel="Start sharing automatically near pickup"
          disabled={enabled === null}
          onValueChange={(next) => {
            void change(next);
          }}
          trackColor={{ false: colors.border, true: colors.primary }}
          value={enabled ?? false}
        />
      }
    />
  );
}
