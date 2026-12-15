import type BottomSheet from "@gorhom/bottom-sheet";
import type { CameraRef } from "@maplibre/maplibre-react-native";
import { onlineManager, useQuery } from "@tanstack/react-query";
import { useIsFocused, useRouter } from "expo-router";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Linking, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAppDialog } from "@/components/dialog/app-dialog";
import { AppText } from "@/components/ui/app-text";
import { useSession } from "@/features/auth/hooks/use-session";
import { haptics } from "@/lib/motion/haptics";

import { useNow } from "../appointments/use-now";
import { CheckInPrompt } from "../check-in/check-in-prompt";
import { useDriverDetail } from "../detail/use-driver-detail";
import { DriverDocumentsList } from "../documents/driver-documents-list";
import { driverQueries } from "../driver.queries";
import { EquipmentNumbersRow } from "../equipment/equipment-numbers-row";
import { useCancelledChat } from "../messages/use-cancelled-chat";
import { useUnreadMessageCount } from "../messages/use-unread-message-count";
import { useDriverProgress } from "../progress/driver-progress.mutation";
import { forgetAppliedProgressCommands } from "../progress/forget-applied-progress-commands";
import { currentStop, nextDeliveryStep } from "../progress/next-delivery-step";
import type { NextDeliveryStep } from "../progress/next-delivery-step";
import { useTrackingControl } from "../progress/tracking-control.mutation";
import { countWaitingUploads, departureProof } from "../proof/stop-proof-state";
import { useProofUploads } from "../proof/use-proof-uploads";
import { trackingIndicator } from "../tracking/tracking-indicator";
import { trackingSessionStatus } from "../tracking/tracking-session-status";
import { useLocalTracking } from "../tracking/use-local-tracking";
import { DeliveryMap } from "./delivery-map";
import { deliveryMapBounds } from "./delivery-map-geometry";
import { DeliveryScreenFallback } from "./delivery-screen-fallback";
import { DeliverySheet } from "./delivery-sheet";
import type { RecordingControl } from "./delivery-sheet";
import { DeliveryTopBar } from "./delivery-top-bar";
import { stopDirectionsUrl } from "./stop-directions";
import { useDoneMessage } from "./use-done-message";
import { useStartRecording } from "./use-start-recording";

const TOP_BAR_HEIGHT = 44;
/** Sheet height assumed until the summary is measured. */
const INITIAL_SHEET_HEIGHT = 320;
const platform = Platform.OS === "ios" ? "ios" : "android";
const COUNTDOWN_REFRESH_MS = 30_000;
/** How long the "Arrived at …" confirmation stays in the sheet. */
const DONE_MESSAGE_MS = 2200;

type DeliveryScreenProps = { requestId: string };

/**
 * An accepted delivery as a full-screen context map with a bottom sheet for
 * the current stop and the driver's next confirmation.
 */
export function DeliveryScreen({ requestId }: DeliveryScreenProps) {
  const { data: session } = useSession();
  const userId = session?.user.id ?? "";
  const isFocused = useIsFocused();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const sheetRef = useRef<BottomSheet>(null);
  const cameraRef = useRef<CameraRef>(null);

  const [measuredSheetHeight, setMeasuredSheetHeight] = useState<number | null>(
    null
  );

  const sheetHeight = sheetHeightOrInitial(measuredSheetHeight);
  const now = useNow(COUNTDOWN_REFRESH_MS);
  const online = useOnline();
  const showDialog = useAppDialog();
  const [doneMessage, showDoneMessage] = useDoneMessage(DONE_MESSAGE_MS);

  const detail = useDriverDetail(userId, "deliveries", requestId, isFocused);

  const path = useQuery({
    ...driverQueries.path(userId, requestId),
    enabled: isFocused && !!userId && !!detail.data,
  });

  const local = useLocalTracking(userId, requestId, isFocused);
  const proofUploads = useProofUploads(userId, requestId);

  useEffect(() => {
    if (!(userId && detail.data)) {
      return;
    }

    void forgetAppliedProgressCommands(userId, detail.data);
  }, [userId, detail.data]);

  const progress = useDriverProgress(userId, requestId, () =>
    router.replace("/(app)/deliveries")
  );

  const trackingControl = useTrackingControl(userId, requestId);
  const recordingStart = useStartRecording(trackingControl);
  const unreadMessageCount = useUnreadMessageCount(requestId);

  // A cancelled load is gone, but its driver can still read the chat.
  const cancelledChat = useCancelledChat(
    userId,
    requestId,
    detail.isUnavailable
  );

  if (detail.isUnavailable || !detail.data) {
    return (
      <DeliveryScreenFallback
        isUnavailable={detail.isUnavailable}
        isLoading={detail.isPending}
        onRetry={() => {
          void detail.refetch();
        }}
        cancelledChat={cancelledChat}
      />
    );
  }

  const delivery = detail.data;
  const step = nextDeliveryStep(delivery);
  const stop = currentStop(delivery)?.stop;
  const serverPath = path.data?.data ?? [];

  const isBusy = progress.isPending || recordingStart.isPending;

  const proofStopState = departureProof(step, delivery.stops, proofUploads);

  const proof = proofStopState
    ? {
        stopProof: proofStopState,
        onOpen: () =>
          router.push({
            pathname: "/(app)/deliveries/[requestId]/proof/[stopId]",
            params: { requestId, stopId: proofStopState.stopId },
          }),
      }
    : null;

  const directionsUrl = stop ? stopDirectionsUrl(stop, platform) : null;

  const indicator = trackingIndicator({
    localSession: local.session,
    pendingPoints: local.pendingPoints.length,
    serverSessionOpen:
      !!delivery.tracking && delivery.tracking.endedAt === null,
    deliveryInProgress:
      delivery.delivery.status === "active" && !!delivery.startedAt,
    now: local.now,
  });

  const mapPadding = {
    // Room for the floating header and the current stop's label above its pin.
    top: insets.top + TOP_BAR_HEIGHT + 72,
    bottom: sheetHeight + 32,
  };

  function recordingControl(): RecordingControl {
    if (delivery.delivery.status !== "active" || !delivery.startedAt) {
      return { kind: "hidden" };
    }

    const isRecording =
      local.session !== null &&
      ["starting", "recording"].includes(trackingSessionStatus(local.session));

    return isRecording
      ? {
          kind: "pause",
          disabled: isBusy,
          onPress: () => trackingControl.mutate("pause"),
        }
      : {
          kind: "resume",
          disabled: isBusy || !online,
          onPress: () => recordingStart.startRecording(),
        };
  }

  function recorded(message: string) {
    haptics.success();
    showDoneMessage(message);
  }

  function confirm(confirmed: NextDeliveryStep) {
    if (confirmed.kind === "start") {
      recordingStart.startRecording(() => recorded("Delivery started"));
    } else if (confirmed.kind === "arrival" || confirmed.kind === "departure") {
      // The stop's name is already on screen above the slider.
      const message = confirmed.kind === "arrival" ? "Arrived" : "Departed";

      progress.mutate(
        { action: confirmed.kind, stopId: confirmed.stop.id },
        { onSuccess: () => recorded(message) }
      );
    } else if (confirmed.kind === "complete") {
      progress.mutate(
        { action: "complete", stopId: null },
        { onSuccess: () => recorded("Delivered") }
      );
    }
  }

  function recenter() {
    const bounds = deliveryMapBounds(
      delivery.stops,
      serverPath,
      local.pendingPoints
    );

    if (bounds) {
      cameraRef.current?.fitBounds(bounds, {
        padding: { ...mapPadding, left: 48, right: 48 },
        duration: 600,
      });
    }
  }

  function openOptions() {
    showDialog({
      title: `Load ${delivery.delivery.loadNumber}`,
      message: `${delivery.brokerName} · ${delivery.stops.length} ${delivery.stops.length === 1 ? "stop" : "stops"}`,
      actions: [
        {
          label: "Cancel assignment…",
          tone: "destructive",
          onPress: confirmCancel,
        },
      ],
      cancelLabel: "Close",
    });
  }

  function confirmCancel() {
    showDialog({
      title: "Cancel this assignment?",
      message:
        "The broker is notified and the load goes back to them. Location sharing on this phone stops.",
      actions: [
        {
          label: "Cancel assignment",
          tone: "destructive",
          onPress: () => progress.mutate({ action: "cancel", stopId: null }),
        },
      ],
      cancelLabel: "Keep delivery",
    });
  }

  const canCancel =
    delivery.state === "accepted" && delivery.delivery.status === "active";

  return (
    <View className="bg-background flex-1">
      <DeliveryMap
        stops={delivery.stops}
        serverPath={serverPath}
        localPath={local.pendingPoints}
        padding={mapPadding}
        attributionBottom={sheetHeight + 8}
        isSheetMeasured={measuredSheetHeight !== null}
        cameraRef={cameraRef}
      />
      <DeliveryTopBar
        top={insets.top + 8}
        indicator={indicator}
        onBack={() =>
          router.canGoBack()
            ? router.back()
            : router.replace("/(app)/deliveries")
        }
        onRecenter={recenter}
        onMessages={() =>
          router.push({
            pathname: "/(app)/deliveries/[requestId]/messages",
            params: { requestId },
          })
        }
        unreadMessageCount={unreadMessageCount}
        onOptions={canCancel ? openOptions : null}
        onExplain={(title, message) =>
          showDialog({ title, message, actions: [], cancelLabel: "OK" })
        }
      />
      <CheckInPrompt
        userId={userId}
        requestId={requestId}
        loadNumber={delivery.delivery.loadNumber}
        isFocused={isFocused}
        deliveryActive={delivery.delivery.status === "active"}
        top={insets.top + TOP_BAR_HEIGHT + 16}
      />
      {detail.error ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void detail.refetch();
          }}
          className="bg-destructive-muted absolute self-center rounded-full px-4 py-2"
          style={{ top: insets.top + TOP_BAR_HEIGHT + 32 }}
        >
          <AppText weight="medium" className="text-destructive text-meta">
            Could not refresh. Tap to retry.
          </AppText>
        </Pressable>
      ) : null}
      <DeliverySheet
        sheetRef={sheetRef}
        detail={delivery}
        step={step}
        now={now}
        bottomInset={insets.bottom}
        recording={recordingControl()}
        doneMessage={doneMessage}
        confirmation={{
          pending: isBusy,
          blockedReason: online ? null : "You're offline. Connect to confirm.",
          onConfirm: confirm,
        }}
        directions={{
          available: directionsUrl !== null,
          onPress: () => {
            if (directionsUrl) {
              void Linking.openURL(directionsUrl);
            }
          },
        }}
        proof={proof}
        proofWaiting={countWaitingUploads(proofUploads)}
        onSummaryHeight={setMeasuredSheetHeight}
        documents={
          <DriverDocumentsList userId={userId} requestId={requestId} />
        }
        equipment={
          <EquipmentNumbersRow
            userId={userId}
            requestId={requestId}
            detail={delivery}
          />
        }
        equipmentNeedsAttention={canCancel && isMissingEquipment(delivery)}
      />
    </View>
  );
}

function useOnline() {
  return useSyncExternalStore(
    onlineManager.subscribe,
    () => onlineManager.isOnline(),
    () => onlineManager.isOnline()
  );
}

function isMissingEquipment(delivery: {
  truckNumber: string | null;
  trailerNumber: string | null;
}) {
  return !(delivery.truckNumber && delivery.trailerNumber);
}

function sheetHeightOrInitial(measured: number | null) {
  return measured ?? INITIAL_SHEET_HEIGHT;
}
