import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetModalProvider,
  BottomSheetView,
} from "@gorhom/bottom-sheet";
import type { BottomSheetBackdropProps } from "@gorhom/bottom-sheet";
import type { PropsWithChildren } from "react";
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText } from "@/components/ui/app-text";
import { haptics } from "@/lib/motion/haptics";
import { useSheetAnimationConfig } from "@/lib/motion/use-sheet-animation-config";
import { useThemeColors } from "@/lib/theme-colors";
import { cn } from "@/lib/utils";

import { AppDialogContext } from "./app-dialog";
import type { AppDialogAction, AppDialogRequest } from "./app-dialog";

function renderBackdrop(props: BottomSheetBackdropProps) {
  return (
    <BottomSheetBackdrop
      {...props}
      appearsOnIndex={0}
      disappearsOnIndex={-1}
      opacity={0.45}
    />
  );
}

/** Hosts the single dialog sheet that `useAppDialog` opens. */
export function AppDialogProvider({ children }: PropsWithChildren) {
  const sheetRef = useRef<BottomSheetModal>(null);
  const pendingAction = useRef<AppDialogAction["onPress"] | null>(null);
  const isClosingWithAction = useRef(false);
  const queuedRequest = useRef<AppDialogRequest | null>(null);
  const shownRequest = useRef<AppDialogRequest | null>(null);
  const [request, setRequest] = useState<AppDialogRequest | null>(null);

  function show(next: AppDialogRequest) {
    // A chosen action runs once its sheet has closed; a dialog asked for in
    // the meantime waits for it instead of replacing (and dropping) it.
    if (isClosingWithAction.current) {
      queuedRequest.current = next;

      return;
    }

    pendingAction.current = null;
    shownRequest.current = next;
    setRequest(next);
    sheetRef.current?.present();
  }

  function choose(action: AppDialogAction) {
    if (action.tone === "destructive") {
      haptics.warning();
    }

    pendingAction.current = action.onPress ?? null;
    isClosingWithAction.current = true;
    sheetRef.current?.dismiss();
  }

  return (
    <BottomSheetModalProvider>
      <AppDialogContext value={show}>{children}</AppDialogContext>
      <DialogSheet
        sheetRef={sheetRef}
        request={request}
        onChoose={choose}
        onDismissed={() => {
          const action = pendingAction.current;
          const queued = queuedRequest.current;

          const cancel = isClosingWithAction.current
            ? undefined
            : shownRequest.current?.onCancel;

          pendingAction.current = null;
          queuedRequest.current = null;
          shownRequest.current = null;
          isClosingWithAction.current = false;
          action?.();
          cancel?.();

          if (queued) {
            show(queued);
          }
        }}
      />
    </BottomSheetModalProvider>
  );
}

type DialogSheetProps = {
  sheetRef: React.RefObject<BottomSheetModal | null>;
  request: AppDialogRequest | null;
  onChoose: (action: AppDialogAction) => void;
  onDismissed: () => void;
};

function DialogSheet({
  sheetRef,
  request,
  onChoose,
  onDismissed,
}: DialogSheetProps) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const animationConfigs = useSheetAnimationConfig();

  return (
    <BottomSheetModal
      ref={sheetRef}
      backdropComponent={renderBackdrop}
      animationConfigs={animationConfigs}
      onDismiss={onDismissed}
      backgroundStyle={{
        backgroundColor: colors.surface,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
      }}
      handleIndicatorStyle={{ backgroundColor: colors.border, width: 36 }}
      accessibilityLabel={request?.title}
    >
      <BottomSheetView
        // Third-party view: NativeWind class names do not reach it.
        style={{
          gap: 20,
          paddingHorizontal: 20,
          paddingTop: 4,
          paddingBottom: insets.bottom + 16,
        }}
      >
        {request ? (
          <>
            <View className="gap-y-1.5">
              <AppText
                accessibilityRole="header"
                weight="semibold"
                className="text-title"
              >
                {request.title}
              </AppText>
              {request.message ? (
                <AppText className="text-body text-muted-foreground">
                  {request.message}
                </AppText>
              ) : null}
            </View>
            <View className="gap-y-2">
              {request.actions.map((action) => (
                <DialogButton
                  key={action.label}
                  action={action}
                  onPress={() => onChoose(action)}
                />
              ))}
              {request.cancelLabel ? (
                <DialogButton
                  action={{ label: request.cancelLabel }}
                  onPress={() => sheetRef.current?.dismiss()}
                />
              ) : null}
            </View>
          </>
        ) : null}
      </BottomSheetView>
    </BottomSheetModal>
  );
}

type DialogButtonProps = { action: AppDialogAction; onPress: () => void };

function DialogButton({ action, onPress }: DialogButtonProps) {
  const tone = action.tone ?? "default";

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className={cn(
        "min-h-13 items-center justify-center rounded-full px-5 active:opacity-80",
        tone === "primary" && "bg-primary",
        tone === "default" && "bg-chip",
        tone === "destructive" && "bg-destructive-muted"
      )}
    >
      <AppText
        weight="semibold"
        className={cn(
          "text-body",
          tone === "primary" && "text-primary-foreground",
          tone === "default" && "text-foreground",
          tone === "destructive" && "text-destructive"
        )}
      >
        {action.label}
      </AppText>
    </Pressable>
  );
}
