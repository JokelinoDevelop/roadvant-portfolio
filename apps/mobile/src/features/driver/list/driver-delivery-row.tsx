import { Link } from "expo-router";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { ListRow } from "@/components/ui/list-row";
import type { ListRowPosition } from "@/components/ui/list-row";

import { formatAppointmentDay } from "../appointments/format-appointment-day";
import type { DriverAppointmentInput } from "../appointments/format-driver-appointment";
import { formatRelativeAppointment } from "../appointments/format-relative-appointment";
import { useNow } from "../appointments/use-now";
import { usePrefetchDriverDetail } from "../detail/use-prefetch-driver-detail";
import { UnreadMessagesBadge } from "../messages/unread-messages-badge";
import { formatRate, routeLabel } from "./route-labels";
import type { DriverListItem } from "./route-labels";

type DateTileProps = { stop: DriverAppointmentInput | null };

function DateTile({ stop }: DateTileProps) {
  const day = stop ? formatAppointmentDay(stop) : null;

  return (
    <View
      aria-hidden
      className="border-border bg-raised rounded-panel h-11 w-11 items-center justify-center border"
    >
      {day ? (
        <>
          <AppText
            weight="semibold"
            className="text-muted-foreground text-[10px] leading-3 tracking-[0.4px] uppercase"
          >
            {day.weekday}
          </AppText>
          <AppText tabular weight="semibold" className="text-section leading-5">
            {day.day}
          </AppText>
        </>
      ) : (
        <AppText className="text-meta text-muted-foreground">—</AppText>
      )}
    </View>
  );
}

type DriverDeliveryRowProps = {
  item: DriverListItem;
  position: ListRowPosition;
  /** History rows show how the delivery ended and what it paid. */
  variant: "upcoming" | "history";
};

/** Compact grouped row for upcoming and past deliveries. */
export function DriverDeliveryRow({
  item,
  position,
  variant,
}: DriverDeliveryRowProps) {
  const route = routeLabel(item);
  const prefetchDetail = usePrefetchDriverDetail("deliveries");
  const now = useNow(60_000);

  const pickup = item.pickup
    ? formatRelativeAppointment(item.pickup, now)
    : null;

  const pickupTime = pickup
    ? `Pickup ${pickup.window}${pickup.zone ? ` ${pickup.zone}` : ""}`
    : "Pickup not scheduled";

  const outcome = deliveryOutcomeLabel(item);

  const subtitle =
    variant === "history" ? `${outcome} · ${item.loadNumber}` : pickupTime;

  return (
    <Link
      href={{
        pathname: "/(app)/deliveries/[requestId]",
        params: { requestId: item.id },
      }}
      asChild
    >
      <ListRow
        onPressIn={() => prefetchDetail(item.id)}
        accessibilityRole="link"
        accessibilityLabel={`Load ${item.loadNumber}, ${route}, ${variant === "history" ? outcome : pickupTime}`}
        accessibilityHint="Open route and appointment details"
        leading={
          <DateTile
            stop={
              variant === "history" ? completionAppointment(item) : item.pickup
            }
          />
        }
        position={position}
        subtitle={subtitle}
        title={route}
        trailing={
          variant === "history" && item.rateCents !== null ? (
            <AppText tabular weight="semibold" className="text-body">
              {formatRate(item.rateCents)}
            </AppText>
          ) : (
            <UnreadMessagesBadge requestId={item.id} />
          )
        }
      />
    </Link>
  );
}

/**
 * When the delivery was completed, on the clock of its last stop (where it
 * was completed), shaped like an appointment for the day and month formatters.
 */
export function completionAppointment(item: DriverListItem) {
  const timeZone = (item.dropoff ?? item.pickup)?.timeZone;

  if (!(item.completedAt && timeZone)) {
    return null;
  }

  return { appointmentStart: item.completedAt, appointmentEnd: null, timeZone };
}

function deliveryOutcomeLabel(item: DriverListItem) {
  if (item.deliveryStatus === "completed") {
    return "Completed";
  }

  return item.state === "accepted" ? "Ended" : "Cancelled";
}
