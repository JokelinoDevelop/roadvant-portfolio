import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetView,
} from "@gorhom/bottom-sheet";
import type { BottomSheetBackdropProps } from "@gorhom/bottom-sheet";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSheetAnimationConfig } from "@/lib/motion/use-sheet-animation-config";
import { useThemeColors } from "@/lib/theme-colors";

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

type FormSheetProps = {
  visible: boolean;
  /** Called once the sheet has closed, however it was closed. */
  onClose: () => void;
  accessibilityLabel: string;
  children: ReactNode;
};

/**
 * A short form in a bottom sheet that rises with the keyboard. Its content is
 * mounted while open, so each opening starts fresh. Text fields inside pass
 * `BottomSheetTextInput` as their `inputComponent`.
 */
export function FormSheet({
  visible,
  onClose,
  accessibilityLabel,
  children,
}: FormSheetProps) {
  const sheetRef = useRef<BottomSheetModal>(null);
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const animationConfigs = useSheetAnimationConfig();
  // Content stays while the sheet animates closed, then unmounts.
  const [isMounted, setIsMounted] = useState(visible);

  if (visible && !isMounted) {
    setIsMounted(true);
  }

  // Dismissing a sheet that already closed itself (scrim tap, drag) leaves
  // the modal unable to present again, so only dismiss one that is showing.
  const isPresented = useRef(false);
  // Set when the parent closed the sheet; its dismissal then needs no onClose.
  const isClosingForParent = useRef(false);
  const isVisible = useRef(visible);

  useEffect(() => {
    isVisible.current = visible;

    if (visible && !isPresented.current) {
      isPresented.current = true;
      sheetRef.current?.present();
    } else if (!visible && isPresented.current) {
      isPresented.current = false;
      isClosingForParent.current = true;
      sheetRef.current?.dismiss();
    }
  }, [visible]);

  return (
    <BottomSheetModal
      ref={sheetRef}
      backdropComponent={renderBackdrop}
      animationConfigs={animationConfigs}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      // Edge-to-edge Android no longer resizes the window; the sheet rises itself.
      android_keyboardInputMode="adjustPan"
      onDismiss={() => {
        if (isClosingForParent.current) {
          isClosingForParent.current = false;

          // Reopened while closing: the new presentation keeps its content.
          if (!isVisible.current) {
            setIsMounted(false);
          }

          return;
        }

        isPresented.current = false;
        setIsMounted(false);
        onClose();
      }}
      backgroundStyle={{
        backgroundColor: colors.surface,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
      }}
      handleIndicatorStyle={{ backgroundColor: colors.border, width: 36 }}
      accessibilityLabel={accessibilityLabel}
    >
      <BottomSheetView
        style={{
          gap: 16,
          paddingHorizontal: 20,
          paddingTop: 4,
          paddingBottom: insets.bottom + 16,
        }}
      >
        {isMounted ? children : null}
      </BottomSheetView>
    </BottomSheetModal>
  );
}
