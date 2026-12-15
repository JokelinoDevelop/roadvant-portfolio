import { Link } from "expo-router";
import { View } from "react-native";

import { FormErrorBanner } from "@/components/form/form-error-banner";
import { SafeAreaView } from "@/components/safe-area-view";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

import { ViewMessagesLink } from "../messages/view-messages-link";
import { DeliveryScreenSkeleton } from "./delivery-screen-skeleton";

type DeliveryScreenFallbackProps = {
  isUnavailable: boolean;
  isLoading: boolean;
  onRetry: () => void;
  /**
   * A cancelled load whose chat its driver can still read; absent when the
   * load is gone for another reason (reassigned, removed).
   */
  cancelledChat?: { requestId: string } | null;
};

/** Loading, initial-failure and no-longer-available states before the map can show. */
export function DeliveryScreenFallback({
  isUnavailable,
  isLoading,
  onRetry,
  cancelledChat,
}: DeliveryScreenFallbackProps) {
  if (!isUnavailable && isLoading) {
    return <DeliveryScreenSkeleton />;
  }

  return (
    <SafeAreaView className="bg-background flex-1 justify-center px-5">
      {isUnavailable ? (
        <EmptyState
          illustration="no-results"
          title={
            cancelledChat ? "This load was cancelled" : "Delivery unavailable"
          }
          message={
            cancelledChat
              ? "Your messages with the broker stay readable."
              : "This load may have been reassigned or removed."
          }
          action={
            <View className="gap-y-3 self-stretch">
              {cancelledChat ? (
                <ViewMessagesLink requestId={cancelledChat.requestId} />
              ) : null}
              <Link href="/(app)/deliveries" replace asChild>
                <Button
                  title="Back to Deliveries"
                  variant={cancelledChat ? "secondary" : "primary"}
                  accessibilityRole="link"
                />
              </Link>
            </View>
          }
        />
      ) : null}
      {isUnavailable ? null : (
        <View className="gap-y-3">
          <FormErrorBanner message="Unable to load this delivery. Check your connection and retry." />
          <Button variant="secondary" title="Try again" onPress={onRetry} />
        </View>
      )}
    </SafeAreaView>
  );
}
