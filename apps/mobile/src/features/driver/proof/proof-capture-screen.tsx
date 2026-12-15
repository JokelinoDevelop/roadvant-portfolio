import { proofStopRole } from "@roadvant/shared/proof-of-delivery";
import { useIsFocused, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { KeyboardAvoidingView, Pressable, View } from "react-native";

import { useAppDialog } from "@/components/dialog/app-dialog";
import { SafeAreaView } from "@/components/safe-area-view";
import { AppText } from "@/components/ui/app-text";
import { useSession } from "@/features/auth/hooks/use-session";
import { logger } from "@/lib/logger";
import { useThemeColors } from "@/lib/theme-colors";

import { DeliveryScreenFallback } from "../delivery/delivery-screen-fallback";
import { useDriverDetail } from "../detail/use-driver-detail";
import { ProofCaptureForm } from "./proof-capture-form";
import { queueStopProof } from "./queue-stop-proof";
import { describeStopUploads, stopProofState } from "./stop-proof-state";
import { useProofUploads } from "./use-proof-uploads";

type ProofCaptureScreenProps = { requestId: string; stopId: string };

/** Capture or add to one stop's proof of delivery before departing it. */
export function ProofCaptureScreen({
  requestId,
  stopId,
}: ProofCaptureScreenProps) {
  const { data: session } = useSession();
  const accountId = session?.user.id ?? "";
  const router = useRouter();
  const showDialog = useAppDialog();
  const colors = useThemeColors();
  const isFocused = useIsFocused();
  const detail = useDriverDetail(accountId, "deliveries", requestId, isFocused);
  const uploads = useProofUploads(accountId, requestId);

  const stopIndex =
    detail.data?.stops.findIndex((stop) => stop.id === stopId) ?? -1;

  const stop = detail.data?.stops[stopIndex];

  if (!(detail.data && stop)) {
    return (
      <DeliveryScreenFallback
        isLoading={detail.isPending}
        isUnavailable={detail.isUnavailable || (!!detail.data && !stop)}
        onRetry={() => {
          void detail.refetch();
        }}
      />
    );
  }

  const stopProof = stopProofState(
    uploads,
    stopId,
    proofStopRole(detail.data.stops, stopId)
  );

  const uploadStatus = describeStopUploads(stopProof);

  const stopName =
    stop.locationName?.trim() || stop.city?.trim() || `Stop ${stopIndex + 1}`;

  return (
    <SafeAreaView className="bg-surface flex-1">
      <KeyboardAvoidingView
        // Edge-to-edge Android does not resize for the keyboard either.
        behavior="padding"
        className="flex-1"
      >
        <ProofCaptureForm
          header={
            <>
              <View className="flex-row items-center gap-x-3">
                <Pressable
                  accessibilityLabel="Back to delivery"
                  accessibilityRole="button"
                  hitSlop={6}
                  onPress={() => router.back()}
                  className="bg-chip h-11 w-11 items-center justify-center rounded-full active:opacity-70"
                >
                  <ChevronLeft
                    color={colors.foreground}
                    size={22}
                    strokeWidth={2}
                  />
                </Pressable>
                <View className="min-w-0 flex-1">
                  <AppText
                    accessibilityRole="header"
                    weight="semibold"
                    className="text-title"
                  >
                    Proof of delivery
                  </AppText>
                  <AppText
                    className="text-muted-foreground text-label"
                    numberOfLines={1}
                  >
                    {stop.type === "pickup" ? "Pickup" : "Drop-off"}{" "}
                    {stopIndex + 1} · {stopName}
                  </AppText>
                </View>
              </View>
              {uploadStatus ? (
                <AppText
                  accessibilityLiveRegion="polite"
                  className="text-muted-foreground text-meta"
                >
                  Saved on this phone: {uploadStatus}
                </AppText>
              ) : null}
            </>
          }
          key={stopId}
          isDropoff={stop.type === "dropoff"}
          onSave={async (captures) => {
            try {
              await queueStopProof({
                accountId,
                requestId,
                stopId,
                ...captures,
              });

              return true;
            } catch (error) {
              logger.error("Could not save proof of delivery", error);

              showDialog({
                title: "Proof not saved",
                message:
                  "The phone could not store it. Try again; your photos are still here.",
                actions: [],
                cancelLabel: "OK",
              });

              return false;
            }
          }}
          onSaved={() => router.back()}
          stopProof={stopProof}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
