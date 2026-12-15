import type { DriverRequestDetailResponseDtoOutput } from "@roadvant/api-client";
import { ArrowRight } from "lucide-react-native";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { useThemeColors } from "@/lib/theme-colors";

import { BrokerAvatar } from "../components/broker-avatar";
import {
  equipmentLabel,
  formatMiles,
  formatRate,
  formatRatePerMile,
  placeLabel,
} from "../list/route-labels";

type DriverDetailSummaryProps = {
  detail: DriverRequestDetailResponseDtoOutput;
};

/** Route, the money and distance the request offers, and who it is from. */
export function DriverDetailSummary({ detail }: DriverDetailSummaryProps) {
  const colors = useThemeColors();

  const pickup = detail.stops.find((stop) => stop.type === "pickup") ?? null;

  const dropoff =
    detail.stops.findLast((stop) => stop.type === "dropoff") ?? null;

  const equipment = equipmentLabel(detail);

  const rateDetails = [
    detail.ratePerMileCents === null
      ? null
      : formatRatePerMile(detail.ratePerMileCents),
    detail.drivingDistanceMeters === null
      ? null
      : formatMiles(detail.drivingDistanceMeters),
  ]
    .filter(Boolean)
    .join(" · ");

  const brokerLine = [
    detail.carrierName ? `For ${detail.carrierName}` : null,
    equipment,
    `${detail.stops.length} ${detail.stops.length === 1 ? "stop" : "stops"}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View className="gap-y-5">
      <View className="flex-row flex-wrap items-center gap-x-2.5 gap-y-1">
        <AppText
          accessibilityRole="header"
          weight="semibold"
          className="text-title shrink"
        >
          {placeLabel(pickup, "Pickup not provided")}
        </AppText>
        <ArrowRight color={colors.accent} size={22} strokeWidth={2.2} />
        <AppText weight="semibold" className="text-title shrink">
          {placeLabel(dropoff, "Destination not provided")}
        </AppText>
      </View>
      <View className="gap-y-0.5">
        <AppText
          tabular
          weight="semibold"
          accessibilityLabel={
            detail.rateCents === null
              ? "Rate on request"
              : `Rate ${formatRate(detail.rateCents)}`
          }
          className={detail.rateCents === null ? "text-title" : "text-hero"}
        >
          {detail.rateCents === null
            ? "Rate on request"
            : formatRate(detail.rateCents)}
        </AppText>
        {rateDetails ? (
          <AppText tabular className="text-body text-muted-foreground">
            {rateDetails}
          </AppText>
        ) : null}
      </View>
      <View className="flex-row items-center gap-x-3">
        <BrokerAvatar name={detail.brokerName} size={32} />
        <View className="min-w-0 flex-1">
          <AppText weight="semibold" numberOfLines={1} className="text-body">
            {detail.brokerName}
          </AppText>
          <AppText
            numberOfLines={2}
            className="text-meta text-muted-foreground"
          >
            {brokerLine}
          </AppText>
        </View>
      </View>
    </View>
  );
}
