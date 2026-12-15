import { Link } from "expo-router";
import { ArrowRight } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { Card } from "@/components/ui/card";
import { LivePill } from "@/components/ui/live-pill";
import { StatusBadge } from "@/components/ui/status-badge";
import { useThemeColors } from "@/lib/theme-colors";
import { cn } from "@/lib/utils";

import { useNow } from "../appointments/use-now";
import { stopStatus } from "../delivery/stop-status";
import { usePrefetchDriverDetail } from "../detail/use-prefetch-driver-detail";
import { UnreadMessagesBadge } from "../messages/unread-messages-badge";
import { placeLabel } from "./route-labels";
import type { DriverListItem } from "./route-labels";

const COUNTDOWN_REFRESH_MS = 30_000;

type NextStop = NonNullable<DriverListItem["stopProgress"]["next"]>;

type NextStopCountdownProps = { stop: NextStop | null; now: Date };

/** The card's one big number: time to the next stop's window, or time on site there. */
function NextStopCountdown({ stop, now }: NextStopCountdownProps) {
  if (!stop) {
    return (
      <AppText weight="semibold" className="text-title">
        All stops done · ready to complete
      </AppText>
    );
  }

  const kind = stop.type === "pickup" ? "Pickup" : "Drop-off";
  const status = stopStatus(stop, now);

  if (!status) {
    return (
      <AppText weight="semibold" className="text-title">
        {kind} not scheduled
      </AppText>
    );
  }

  const caption =
    {
      "On site": `On site at ${kind.toLowerCase()}`,
      "Window opens in": `${kind} window opens in`,
      "Window closes in": `${kind} window closes in`,
      "Late by": `Late for ${kind.toLowerCase()} by`,
    }[status.label] ?? status.label;

  const [value, ...unit] = status.figure.split(" ");

  return (
    <View className="gap-y-1">
      <AppText
        weight="medium"
        className={cn(
          "text-meta",
          status.tone === "live" ? "text-success" : "text-muted-foreground"
        )}
      >
        {caption}
      </AppText>
      <AppText
        tabular
        weight="semibold"
        className={cn(
          "text-[44px] leading-[46px] tracking-[-1.8px]",
          status.tone === "warning" && "text-warning"
        )}
      >
        {value}
        {unit.length > 0 ? (
          <AppText className="text-muted-foreground text-[22px]">
            {" "}
            {unit.join(" ")}
          </AppText>
        ) : null}
      </AppText>
    </View>
  );
}

type StopProgressBarProps = { total: number; departed: number };

function StopProgressBar({ total, departed }: StopProgressBarProps) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="flex-row gap-x-1"
    >
      {Array.from({ length: total }, (_, index) => (
        <View
          key={index}
          className={cn(
            "h-1 flex-1 rounded-full",
            index < departed ? "bg-foreground" : "bg-border"
          )}
        />
      ))}
    </View>
  );
}

type DriverActiveHeroCardProps = { item: DriverListItem };

/** Featured card for the first active delivery: recording state, next stop and progress. */
export function DriverActiveHeroCard({ item }: DriverActiveHeroCardProps) {
  const colors = useThemeColors();

  const now = useNow(COUNTDOWN_REFRESH_MS);
  const origin = placeLabel(item.pickup, "Pickup location not provided");
  const destination = placeLabel(item.dropoff, "Destination not provided");
  const { total, departed, next } = item.stopProgress;
  const isRecording = !!item.tracking && item.tracking.endedAt === null;
  const prefetchDetail = usePrefetchDriverDetail("deliveries");

  const nextLabel = next
    ? placeLabel(next, next.type === "pickup" ? "Pickup" : "Drop-off")
    : `${origin} → ${destination}`;

  return (
    <Link
      href={{
        pathname: "/(app)/deliveries/[requestId]",
        params: { requestId: item.id },
      }}
      asChild
    >
      <Pressable
        onPressIn={() => prefetchDetail(item.id)}
        accessibilityRole="link"
        accessibilityLabel={`Load ${item.loadNumber}, ${origin} to ${destination}, active${isRecording ? ", sharing location" : ""}${next ? `, stop ${next.number} of ${total}` : ""}`}
        accessibilityHint="Open the delivery map"
        className="active:opacity-80"
      >
        <Card className="rounded-hero gap-y-5 px-5 pt-[18px] pb-5">
          <View className="flex-row items-center justify-between gap-x-2">
            <AppText
              weight="medium"
              numberOfLines={1}
              className="text-meta text-muted-foreground shrink"
            >
              {item.brokerName} · {item.loadNumber}
            </AppText>
            <View className="shrink-0">
              {isRecording ? (
                <LivePill label="Sharing location" tone="live" size="inline" />
              ) : (
                <StatusBadge label="Active" tone="neutral" />
              )}
            </View>
          </View>
          <View className="flex-row items-end justify-between gap-x-3">
            <View className="min-w-0 flex-1">
              <NextStopCountdown stop={next} now={now} />
            </View>
            {/* Beside the arrow, the badge never squeezes the load number. */}
            <View className="flex-row items-center gap-x-2">
              <UnreadMessagesBadge requestId={item.id} />
              <View className="bg-primary h-11 w-11 items-center justify-center rounded-full">
                <ArrowRight
                  color={colors.primaryForeground}
                  size={20}
                  strokeWidth={2}
                />
              </View>
            </View>
          </View>
          {total > 0 ? (
            <View className="gap-y-2.5">
              <StopProgressBar total={total} departed={departed} />
              <View className="flex-row justify-between gap-x-3">
                <AppText
                  weight="semibold"
                  numberOfLines={1}
                  className="text-label min-w-0 flex-1"
                >
                  {nextLabel}
                </AppText>
                <AppText tabular className="text-label text-muted-foreground">
                  {next
                    ? `Stop ${next.number} of ${total}`
                    : `${total} of ${total} done`}
                </AppText>
              </View>
            </View>
          ) : null}
        </Card>
      </Pressable>
    </Link>
  );
}
