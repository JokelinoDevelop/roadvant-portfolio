import { Link } from "expo-router";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { Card } from "@/components/ui/card";
import { PressableScale } from "@/components/ui/pressable-scale";

import { formatRelativeAppointment } from "../appointments/format-relative-appointment";
import type { RelativeAppointment } from "../appointments/format-relative-appointment";
import { useNow } from "../appointments/use-now";
import { BrokerAvatar } from "../components/broker-avatar";
import { ExpiryPill } from "../components/expiry-pill";
import { usePrefetchDriverDetail } from "../detail/use-prefetch-driver-detail";
import { requestExpiryLabel } from "./request-expiry";
import {
  equipmentLabel,
  formatMiles,
  formatRate,
  formatRatePerMile,
  placeLabel,
} from "./route-labels";
import type { DriverListItem } from "./route-labels";

/** Expiry pill and bar move in step with the clock; minutes matter near the end. */
const EXPIRY_REFRESH_MS = 15_000;
const ROUTE_DOTS = 14;

type RouteEndProps = {
  place: string;
  appointment: RelativeAppointment | null;
  align: "start" | "end";
};

function RouteEnd({ place, appointment, align }: RouteEndProps) {
  const alignment = align === "end" ? "items-end" : "items-start";

  return (
    <View className={`max-w-[40%] shrink gap-y-0.5 ${alignment}`}>
      <AppText weight="semibold" numberOfLines={2} className="text-section">
        {place}
      </AppText>
      {appointment ? (
        <>
          <AppText
            numberOfLines={1}
            className="text-meta text-muted-foreground"
          >
            {appointment.day}
          </AppText>
          <AppText
            tabular
            weight="medium"
            numberOfLines={1}
            className="text-meta"
          >
            {appointment.time}
          </AppText>
        </>
      ) : (
        <AppText className="text-meta text-muted-foreground">
          Not scheduled
        </AppText>
      )}
    </View>
  );
}

type RouteLineProps = { drivingDistanceMeters: number | null };

/** A dotted lane between origin and destination, labelled with the total miles. */
function RouteLine({ drivingDistanceMeters }: RouteLineProps) {
  return (
    <View aria-hidden className="min-w-10 flex-1 items-center gap-y-1 pt-1">
      <AppText
        tabular
        weight="medium"
        className="text-caption text-muted-foreground"
      >
        {drivingDistanceMeters === null
          ? " "
          : formatMiles(drivingDistanceMeters)}
      </AppText>
      <View className="w-full flex-row items-center justify-between">
        <View className="bg-accent h-1.5 w-1.5 rounded-full" />
        {Array.from({ length: ROUTE_DOTS }, (_, dot) => (
          <View key={dot} className="bg-border h-[3px] w-[3px] rounded-full" />
        ))}
        <View className="border-accent h-1.5 w-1.5 rounded-full border" />
      </View>
    </View>
  );
}

type CardStatusProps = { item: DriverListItem; now: Date };

/** The expiry pill while an offer is close to lapsing, else an unread dot. */
function CardStatus({ item, now }: CardStatusProps) {
  if (requestExpiryLabel(item.expiresAt, now) !== null) {
    return <ExpiryPill expiresAt={item.expiresAt} now={now} />;
  }

  if (!item.isUnseen) {
    return null;
  }

  return <View className="bg-accent h-2.5 w-2.5 rounded-full" />;
}

type MoneyChipProps = { label: string };

function MoneyChip({ label }: MoneyChipProps) {
  return (
    <View className="bg-chip rounded-full px-2.5 py-1">
      <AppText tabular weight="medium" className="text-caption">
        {label}
      </AppText>
    </View>
  );
}

/** Spoken summary covering everything the card shows, in reading order. */
function requestCardLabel(
  item: DriverListItem,
  origin: string,
  destination: string,
  expiryLabel: string | null
) {
  const equipment = equipmentLabel(item);

  return [
    `${item.brokerName}, load ${item.loadNumber}`,
    `${origin} to ${destination}`,
    item.drivingDistanceMeters === null
      ? null
      : formatMiles(item.drivingDistanceMeters),
    item.rateCents === null ? "rate on request" : formatRate(item.rateCents),
    item.ratePerMileCents === null
      ? null
      : formatRatePerMile(item.ratePerMileCents),
    item.pickupDistanceMeters === null
      ? null
      : `${formatMiles(item.pickupDistanceMeters)} to pickup`,
    equipment,
    expiryLabel ?? (item.isUnseen ? "unread" : null),
  ]
    .filter(Boolean)
    .join(", ");
}

type DriverRequestCardProps = { item: DriverListItem };

/** A pending request; opens the request detail, where the driver decides. */
export function DriverRequestCard({ item }: DriverRequestCardProps) {
  const now = useNow(EXPIRY_REFRESH_MS);
  const expiryLabel = requestExpiryLabel(item.expiresAt, now);
  const origin = placeLabel(item.pickup, "Pickup not provided");
  const destination = placeLabel(item.dropoff, "Destination not provided");
  const equipment = equipmentLabel(item);
  const prefetchDetail = usePrefetchDriverDetail("requests");

  return (
    <Link
      href={{
        pathname: "/(app)/requests/[requestId]",
        params: { requestId: item.id },
      }}
      asChild
    >
      <PressableScale
        onPressIn={() => prefetchDetail(item.id)}
        accessibilityRole="link"
        accessibilityLabel={requestCardLabel(
          item,
          origin,
          destination,
          expiryLabel
        )}
        accessibilityHint="Open route and appointment details"
      >
        <Card>
          <View className="rounded-card gap-y-4 overflow-hidden p-5">
            <View className="flex-row items-center gap-x-3">
              <BrokerAvatar name={item.brokerName} />
              <View className="min-w-0 flex-1">
                <AppText
                  weight="semibold"
                  numberOfLines={1}
                  className="text-body"
                >
                  {item.brokerName}
                </AppText>
                <AppText
                  tabular
                  numberOfLines={1}
                  className="text-meta text-muted-foreground"
                >
                  Load {item.loadNumber}
                </AppText>
              </View>
              <CardStatus item={item} now={now} />
            </View>

            <View className="flex-row items-start gap-x-3">
              <RouteEnd
                place={origin}
                appointment={
                  item.pickup
                    ? formatRelativeAppointment(item.pickup, now)
                    : null
                }
                align="start"
              />
              <RouteLine drivingDistanceMeters={item.drivingDistanceMeters} />
              <RouteEnd
                place={destination}
                appointment={
                  item.dropoff
                    ? formatRelativeAppointment(item.dropoff, now)
                    : null
                }
                align="end"
              />
            </View>

            <View className="border-border flex-row flex-wrap items-center gap-x-3 gap-y-2 border-t pt-4">
              {item.rateCents === null ? (
                <AppText className="text-body text-muted-foreground min-h-7 py-[3px]">
                  Rate on request
                </AppText>
              ) : (
                <AppText tabular weight="semibold" className="text-title">
                  {formatRate(item.rateCents)}
                </AppText>
              )}
              <View className="flex-1 flex-row flex-wrap justify-end gap-1.5">
                {item.ratePerMileCents === null ? null : (
                  <MoneyChip label={formatRatePerMile(item.ratePerMileCents)} />
                )}
                {item.pickupDistanceMeters === null ? null : (
                  <MoneyChip
                    label={`${formatMiles(item.pickupDistanceMeters)} to pickup`}
                  />
                )}
                {equipment ? <MoneyChip label={equipment} /> : null}
              </View>
            </View>
          </View>
        </Card>
      </PressableScale>
    </Link>
  );
}
