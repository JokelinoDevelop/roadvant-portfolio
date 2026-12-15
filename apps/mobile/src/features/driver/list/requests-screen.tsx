import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { Clock } from "lucide-react-native";
import { useState } from "react";
import { Linking, Pressable, View } from "react-native";

import { SafeAreaView } from "@/components/safe-area-view";
import { AppText } from "@/components/ui/app-text";
import { Button } from "@/components/ui/button";
import { FilterChip } from "@/components/ui/filter-chip";
import { useSession } from "@/features/auth/hooks/use-session";
import { useThemeColors } from "@/lib/theme-colors";

import { useNow } from "../appointments/use-now";
import { DriverListScreen } from "./driver-list-screen";
import { nameInitials } from "./route-labels";
import { useNearMePosition } from "./use-near-me-position";
import type { NearMeState } from "./use-near-me-position";
import { useRequestInbox } from "./use-pending-request-count";

type RequestFilter = "requests" | "expiring_soon" | "near_me";

type RequestsHeaderProps = {
  filter: RequestFilter;
  nearMe: NearMeState;
  onFilterChange: (filter: RequestFilter) => void;
};

type NearMeNoticeProps = { nearMe: NearMeState };

/** Why "Near me" is not showing results yet, with the remedy when there is one. */
function NearMeNotice({ nearMe }: NearMeNoticeProps) {
  if (nearMe.status === "locating") {
    return (
      <AppText
        accessibilityLiveRegion="polite"
        className="text-meta text-muted-foreground"
      >
        Finding your location…
      </AppText>
    );
  }

  if (nearMe.status === "unavailable") {
    return (
      <AppText
        accessibilityLiveRegion="polite"
        className="text-meta text-muted-foreground"
      >
        Couldn’t get your location. Turn on location services and try again.
      </AppText>
    );
  }

  if (nearMe.status !== "denied") {
    return null;
  }

  return (
    <View className="gap-y-2">
      <AppText
        accessibilityLiveRegion="polite"
        className="text-meta text-muted-foreground"
      >
        {nearMe.canAskAgain
          ? "Allow location access to see requests near you. It’s used only for this filter."
          : "Location access is off for Roadvant. Allow it in Settings to see requests near you."}
      </AppText>
      {nearMe.canAskAgain ? null : (
        <Button
          variant="secondary"
          title="Open Settings"
          onPress={() => {
            void Linking.openSettings();
          }}
        />
      )}
    </View>
  );
}

function RequestsHeader({
  filter,
  nearMe,
  onFilterChange,
}: RequestsHeaderProps) {
  const colors = useThemeColors();
  const router = useRouter();

  const { data: session } = useSession();
  const now = useNow(60_000);
  const { total, expiringWithinHour } = useRequestInbox(now);

  return (
    <View className="gap-y-5 px-5 pt-4 pb-5">
      <View className="flex-row items-start justify-between gap-x-3">
        <View className="min-w-0 flex-1 gap-y-1.5">
          <AppText
            accessibilityRole="header"
            weight="semibold"
            className="text-hero"
          >
            Requests
          </AppText>
          <InboxSummary
            total={total}
            expiringWithinHour={expiringWithinHour}
            warningColor={colors.warning}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Account, signed in as ${session?.user.name ?? "driver"}`}
          hitSlop={6}
          onPress={() => router.navigate("/(app)/account")}
          className="border-border bg-surface mt-1.5 h-10 w-10 items-center justify-center overflow-hidden rounded-full border active:opacity-70"
        >
          {session?.user.image ? (
            <Image
              source={{ uri: session.user.image }}
              contentFit="cover"
              style={{ height: "100%", width: "100%" }}
            />
          ) : (
            <AppText weight="semibold" className="text-meta">
              {nameInitials(session?.user.name ?? "")}
            </AppText>
          )}
        </Pressable>
      </View>
      <View className="flex-row flex-wrap gap-2">
        <FilterChip
          label="All"
          selected={filter === "requests"}
          onPress={() => onFilterChange("requests")}
        />
        <FilterChip
          label="Expiring soon"
          selected={filter === "expiring_soon"}
          onPress={() => onFilterChange("expiring_soon")}
        />
        <FilterChip
          label="Near me"
          selected={filter === "near_me"}
          onPress={() => onFilterChange("near_me")}
        />
      </View>
      <NearMeNotice nearMe={nearMe} />
    </View>
  );
}

type InboxSummaryProps = {
  total: number | undefined;
  expiringWithinHour: number | undefined;
  warningColor: string;
};

/** The whole inbox at a glance, whichever filter is showing. */
function InboxSummary({
  total,
  expiringWithinHour,
  warningColor,
}: InboxSummaryProps) {
  if (expiringWithinHour) {
    return (
      <View className="flex-row items-center gap-x-1.5">
        <Clock color={warningColor} size={15} strokeWidth={2} />
        <AppText
          tabular
          weight="medium"
          accessibilityLiveRegion="polite"
          className="text-body text-warning"
        >
          {expiringWithinHour} expire{expiringWithinHour === 1 ? "s" : ""}{" "}
          within the hour
          {total ? ` · ${total} open` : ""}
        </AppText>
      </View>
    );
  }

  return (
    <AppText tabular className="text-body text-muted-foreground">
      {total ? `${total} open · ` : ""}From your verified email
    </AppText>
  );
}

export function RequestsScreen() {
  const [filter, setFilter] = useState<RequestFilter>("requests");
  const nearMe = useNearMePosition();

  // "Near me" lists results only once a position exists; until then (or after
  // a refusal) the previous filter stays on screen beside the explanation.
  const position =
    nearMe.state.status === "ready" ? nearMe.state.position : null;

  const listView = filter === "near_me" && !position ? "requests" : filter;

  function changeFilter(next: RequestFilter) {
    setFilter(next);

    if (next === "near_me") {
      // A fresh fix each time the driver asks; they may have moved.
      void nearMe.locate();
    }
  }

  return (
    <SafeAreaView
      className="bg-background flex-1"
      edges={["top", "left", "right"]}
    >
      <DriverListScreen
        key={listView}
        listView={listView}
        position={listView === "near_me" ? position : null}
        header={
          <RequestsHeader
            filter={filter}
            nearMe={filter === "near_me" ? nearMe.state : { status: "idle" }}
            onFilterChange={changeFilter}
          />
        }
      />
    </SafeAreaView>
  );
}
