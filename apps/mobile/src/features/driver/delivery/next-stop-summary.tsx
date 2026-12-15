import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { cn } from "@/lib/utils";

import type { DriverDeliveryStop } from "../progress/next-delivery-step";
import { stopDisplayAddress } from "./stop-directions";
import { stopStatus } from "./stop-status";
import type { StopStatus } from "./stop-status";

type NextStopSummaryProps = {
  stop: DriverDeliveryStop;
  stopNumber: number;
  stopCount: number;
  now: Date;
};

/** The stop the driver is working on: where it is, and how the clock stands. */
export function NextStopSummary({
  stop,
  stopNumber,
  stopCount,
  now,
}: NextStopSummaryProps) {
  const kind = stop.type === "pickup" ? "Pickup" : "Drop-off";

  const title =
    stop.locationName?.trim() || stop.city?.trim() || `${kind} ${stopNumber}`;

  const address = stopDisplayAddress(stop);
  const status = stopStatus(stop, now);

  return (
    <View className="gap-y-1.5">
      <AppText weight="medium" className="text-muted-foreground text-meta">
        {stop.arrivedAt ? "At stop" : "Next stop"} · {kind} {stopNumber} of{" "}
        {stopCount}
      </AppText>
      <AppText
        accessibilityRole="header"
        weight="semibold"
        numberOfLines={2}
        className="text-title"
      >
        {title}
      </AppText>
      {address ? (
        <AppText numberOfLines={1} className="text-muted-foreground text-label">
          {address}
        </AppText>
      ) : null}
      {status ? <StatusPill status={status} /> : null}
    </View>
  );
}

type StatusPillProps = { status: StopStatus };

function StatusPill({ status }: StatusPillProps) {
  const spoken = [status.label, status.figure, status.detail]
    .filter(Boolean)
    .join(" ");

  return (
    <View
      accessible
      accessibilityLabel={spoken}
      className={cn(
        "mt-1.5 flex-row items-center gap-x-2 self-start rounded-full px-3 py-1.5",
        status.tone === "neutral" && "bg-raised",
        status.tone === "live" && "bg-success-muted",
        status.tone === "warning" && "bg-warning-muted"
      )}
    >
      <View
        className={cn(
          "h-2 w-2 rounded-full",
          status.tone === "neutral" && "bg-muted-foreground",
          status.tone === "live" && "bg-live",
          status.tone === "warning" && "bg-warning"
        )}
      />
      <AppText
        className={cn(
          "text-label",
          status.tone === "neutral" && "text-muted-foreground",
          status.tone === "live" && "text-success",
          status.tone === "warning" && "text-warning"
        )}
      >
        {status.label}{" "}
        <AppText
          tabular
          weight="semibold"
          className={cn(
            "text-label",
            status.tone === "neutral" && "text-foreground",
            status.tone === "live" && "text-success",
            status.tone === "warning" && "text-warning"
          )}
        >
          {status.figure}
        </AppText>
        {status.detail ? ` · ${status.detail}` : ""}
      </AppText>
    </View>
  );
}
