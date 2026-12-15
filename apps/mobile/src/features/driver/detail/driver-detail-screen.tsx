import type { DriverRequestDetailResponseDtoOutput } from "@roadvant/api-client";
import { Link, useIsFocused, useRouter } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";

import { FormErrorBanner } from "@/components/form/form-error-banner";
import { SafeAreaView } from "@/components/safe-area-view";
import { AppText } from "@/components/ui/app-text";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useSession } from "@/features/auth/hooks/use-session";
import { haptics } from "@/lib/motion/haptics";
import { useThemeColors } from "@/lib/theme-colors";

import { useNow } from "../appointments/use-now";
import { ExpiryPill } from "../components/expiry-pill";
import { StopTimeline } from "../components/stop-timeline";
import { requestExpiryLabel } from "../list/request-expiry";
import { DriverDecisionNotice } from "../request-decision/driver-decision-notice";
import { useDriverDecision } from "../request-decision/driver-decision.mutation";
import { DriverRequestActions } from "../request-decision/driver-request-actions";
import { DriverDetailSkeleton } from "./driver-detail-skeleton";
import { DriverDetailSummary } from "./driver-detail-summary";
import { useMarkSeenOnOpen } from "./mark-request-seen.mutation";
import { useDriverDetail } from "./use-driver-detail";

const detailNavigation = {
  backHref: "/(app)/requests",
  backLabel: "Requests",
  subject: "Request",
} as const;

type DriverDetailScreenProps = { requestId: string };

/** A pending or decided driver request; accepted work opens the delivery screen. */
export function DriverDetailScreen({ requestId }: DriverDetailScreenProps) {
  const colors = useThemeColors();

  const { data: session } = useSession();
  const userId = session?.user.id ?? "";
  const isFocused = useIsFocused();
  const router = useRouter();

  const decision = useDriverDecision(userId, requestId, (state) => {
    router.dismissTo("/(app)/requests");

    if (state === "accepted") {
      haptics.success();

      router.replace({
        pathname: "/(app)/deliveries/[requestId]",
        params: { requestId },
      });
    }
  });

  const detail = useDriverDetail(userId, "requests", requestId, isFocused);
  const now = useNow(15_000);

  // Opening a pending request marks it seen; the server keeps the first time.
  useMarkSeenOnOpen(userId, requestId, detail.data?.state === "pending");

  async function refresh() {
    await (decision.needsCheck ? decision.checkStatus() : detail.refetch());
  }

  const { backHref, backLabel, subject } = detailNavigation;

  // Deciding waits for a fresh, error-free read of the request on screen.
  const decisionBlocked = [
    !isFocused,
    detail.isFetching,
    !!detail.error,
    decision.isDisabled,
  ].some(Boolean);

  const isExpired = isRequestExpiredOnDevice(detail.data);

  const unavailable =
    detail.isUnavailable || decision.isUnavailable || isExpired || !requestId;

  const unavailableMessage = unavailableExplanation(
    isExpired,
    decision.isUnavailable ? decision.message : undefined
  );

  return (
    <SafeAreaView
      className="bg-background flex-1"
      edges={["top", "left", "right", "bottom"]}
    >
      <DriverDetailHeader request={detail.data} now={now} />
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-y-6 px-5 pt-3 pb-6"
        alwaysBounceVertical
        refreshControl={
          <RefreshControl
            refreshing={detail.isRefetching || decision.isChecking}
            onRefresh={() => {
              void refresh();
            }}
            tintColor={colors.primary}
          />
        }
      >
        {unavailable ? (
          <EmptyState
            illustration={isExpired ? "link-expired" : "no-results"}
            title={isExpired ? "Request expired" : `${subject} unavailable`}
            message={unavailableMessage}
            action={
              <Link href={backHref} replace asChild>
                <Button
                  title={`Back to ${backLabel}`}
                  accessibilityRole="link"
                />
              </Link>
            }
          />
        ) : (
          <>
            {detail.isPending ? <DriverDetailSkeleton /> : null}
            {detail.error ? (
              <View className="gap-y-3">
                <FormErrorBanner message="Unable to refresh these details. Check your connection and retry." />
                <Button
                  variant="secondary"
                  title="Try again"
                  disabled={detail.isFetching}
                  onPress={() => {
                    void refresh();
                  }}
                />
              </View>
            ) : null}
            <DriverDecisionNotice
              message={decision.message}
              requiresStatusCheck={decision.needsCheck}
              isChecking={decision.isChecking}
              disabled={decision.isOffline || decision.isPending}
              onCheckStatus={() => decision.checkStatus()}
            />
            {detail.data ? (
              <>
                <DriverDetailSummary detail={detail.data} />
                <View className="border-border border-t" />
                <StopTimeline
                  variant="preview"
                  stops={detail.data.stops}
                  now={now}
                />
              </>
            ) : null}
          </>
        )}
      </ScrollView>
      {!unavailable && detail.data ? (
        <DriverRequestActions
          loadNumber={detail.data.delivery.loadNumber}
          requestState={detail.data.state}
          deliveryStatus={detail.data.delivery.status}
          verified={!!session?.user.emailVerified}
          isSubmitting={decision.isPending}
          isOffline={decision.isOffline}
          onDecide={(action) => decision.submit(action)}
          disabled={decisionBlocked}
        />
      ) : null}
    </SafeAreaView>
  );
}

type DriverDetailHeaderProps = {
  request: DriverRequestDetailResponseDtoOutput | undefined;
  now: Date;
};

function DriverDetailHeader({ request, now }: DriverDetailHeaderProps) {
  const colors = useThemeColors();

  const router = useRouter();
  const loadNumber = request?.delivery.loadNumber;
  // Only an offer still awaiting a decision can lapse.
  const expiresAt = request?.state === "pending" ? request.expiresAt : null;
  const { backHref, backLabel } = detailNavigation;

  return (
    <View className="flex-row items-center gap-x-2 px-3 py-1.5">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Back to ${backLabel}`}
        hitSlop={8}
        className="active:bg-chip h-11 w-11 items-center justify-center rounded-full"
        onPress={() => {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace(backHref);
          }
        }}
      >
        <ArrowLeft color={colors.foreground} size={22} />
      </Pressable>
      <AppText
        tabular
        weight="semibold"
        numberOfLines={1}
        className="text-body min-w-0 flex-1"
      >
        {loadNumber ? `Load ${loadNumber}` : ""}
      </AppText>
      <View className="justify-center">
        <ExpiryPill expiresAt={expiresAt} now={now} />
      </View>
    </View>
  );
}

/** A display hint from the device clock; the server still decides on accept. */
function isRequestExpiredOnDevice(
  detail: { state: string; expiresAt: string | null } | undefined
) {
  return (
    detail?.state === "pending" &&
    requestExpiryLabel(detail.expiresAt, new Date()) === "Expired"
  );
}

function unavailableExplanation(
  isExpired: boolean,
  decisionMessage: string | undefined
) {
  if (isExpired) {
    return "This request expired. Ask the broker to send a new one.";
  }

  return (
    decisionMessage ??
    "This load may have been cancelled or assigned to someone else."
  );
}
