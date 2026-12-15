import { useQuery } from "@tanstack/react-query";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { Skeleton } from "@/components/ui/skeleton";
import { driverQueries } from "@/features/driver/driver.queries";
import { useCountUp } from "@/lib/motion/use-count-up";

type StatTileProps = {
  label: string;
  value: number;
  format: (value: number) => string;
};

function StatTile({ label, value, format }: StatTileProps) {
  const displayed = useCountUp(value);

  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${format(value)}`}
      className="bg-surface border-border rounded-panel flex-1 gap-y-0.5 border px-3.5 py-3"
    >
      <AppText
        tabular
        weight="semibold"
        numberOfLines={1}
        className="text-title"
      >
        {format(displayed)}
      </AppText>
      <AppText className="text-caption text-muted-foreground">{label}</AppText>
    </View>
  );
}

const wholeNumber = (value: number) =>
  Math.round(value).toLocaleString("en-US");

const percent = (value: number) => `${Math.round(value * 100)}%`;

type DriverStatsTilesProps = { userId: string };

/** This month's deliveries, miles and on-time rate; a tile with no value is hidden. */
export function DriverStatsTiles({ userId }: DriverStatsTilesProps) {
  const stats = useQuery(driverQueries.stats(userId));

  if (stats.isPending) {
    return (
      <View
        accessible
        accessibilityLabel="Loading this month's stats"
        accessibilityRole="progressbar"
        className="flex-row gap-x-2"
      >
        {[0, 1, 2].map((tile) => (
          <Skeleton key={tile} className="rounded-panel h-[68px] flex-1" />
        ))}
      </View>
    );
  }

  if (stats.error) {
    return (
      <AppText className="text-meta text-muted-foreground px-1">
        This month’s stats couldn’t load. Pull to refresh.
      </AppText>
    );
  }

  const { completedDeliveries, miles, onTimeRate } = stats.data;

  return (
    <View className="gap-y-2">
      <AppText weight="medium" className="text-meta text-muted-foreground px-1">
        This month
      </AppText>
      <View className="flex-row gap-x-2">
        <StatTile
          label="Deliveries"
          value={completedDeliveries}
          format={wholeNumber}
        />
        <StatTile label="Miles" value={miles} format={wholeNumber} />
        {onTimeRate === null ? null : (
          <StatTile label="On time" value={onTimeRate} format={percent} />
        )}
      </View>
    </View>
  );
}
