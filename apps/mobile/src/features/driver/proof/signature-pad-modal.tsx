import { X } from "lucide-react-native";
import { useRef } from "react";
import { Modal, Pressable, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import SignatureScreen from "react-native-signature-canvas";
import type { SignatureViewRef } from "react-native-signature-canvas";

import { SafeAreaView } from "@/components/safe-area-view";
import { AppText } from "@/components/ui/app-text";
import { Button } from "@/components/ui/button";
import { useThemeColors } from "@/lib/theme-colors";

const JPEG_DATA_URL_PREFIX = "data:image/jpeg;base64,";

// The pad's built-in footer is hidden; the app's own buttons below drive it.
const padStyle = `
  .m-signature-pad { box-shadow: none; border: none; margin: 0; }
  .m-signature-pad--body { border: none; }
  .m-signature-pad--footer { display: none; }
  body, html { background-color: #ffffff; }
`;

/**
 * The pad's canvas loses its background fill when it first resizes, so a JPEG
 * export would turn the transparent pixels black. Exports are flattened onto
 * white instead.
 */
const flattenExportsOnWhite = `
  (function () {
    var toDataURL = SignaturePad.prototype.toDataURL;
    SignaturePad.prototype.toDataURL = function (type, quality) {
      if (type !== "image/jpeg") {
        return toDataURL.call(this, type, quality);
      }
      var flat = document.createElement("canvas");
      flat.width = this.canvas.width;
      flat.height = this.canvas.height;
      var context = flat.getContext("2d");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, flat.width, flat.height);
      context.drawImage(this.canvas, 0, 0);
      return flat.toDataURL(type, quality);
    };
  })();
  true;
`;

type SignaturePadModalProps = {
  visible: boolean;
  onCancel: () => void;
  /** Base64 JPEG of the signature on a white background. */
  onSigned: (base64Jpeg: string) => void;
};

/** Full-screen pad where the receiver signs on the driver's phone. */
export function SignaturePadModal({
  visible,
  onCancel,
  onSigned,
}: SignaturePadModalProps) {
  const padRef = useRef<SignatureViewRef>(null);
  const colors = useThemeColors();

  return (
    <Modal
      animationType="fade"
      onRequestClose={onCancel}
      presentationStyle="fullScreen"
      visible={visible}
    >
      {/* A modal is a new native root; safe-area insets must be provided again. */}
      <SafeAreaProvider>
        <SafeAreaView className="bg-background flex-1">
          <View className="flex-1 gap-y-4 px-5 pb-4">
            <View className="flex-row items-center justify-between pt-2">
              <Pressable
                accessibilityLabel="Close without signing"
                accessibilityRole="button"
                hitSlop={6}
                onPress={onCancel}
                className="bg-chip h-11 w-11 items-center justify-center rounded-full active:opacity-70"
              >
                <X color={colors.foreground} size={20} strokeWidth={2} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                hitSlop={6}
                onPress={() => padRef.current?.clearSignature()}
                className="min-h-11 justify-center px-2 active:opacity-70"
              >
                <AppText weight="semibold" className="text-label">
                  Clear
                </AppText>
              </Pressable>
            </View>
            <View className="gap-y-1">
              <AppText
                accessibilityRole="header"
                weight="semibold"
                className="text-title"
              >
                Receiver signature
              </AppText>
              <AppText className="text-muted-foreground text-label">
                Hand the phone to the receiver. They sign with a finger above
                the line.
              </AppText>
            </View>
            {/* The signature itself is always dark ink on white, in both themes. */}
            <View className="border-border flex-1 overflow-hidden rounded-[22px] border bg-white">
              <SignatureScreen
                ref={padRef}
                backgroundColor="rgb(255,255,255)"
                imageType="image/jpeg"
                onEmpty={onCancel}
                onOK={(dataUrl) => {
                  if (dataUrl.startsWith(JPEG_DATA_URL_PREFIX)) {
                    onSigned(dataUrl.slice(JPEG_DATA_URL_PREFIX.length));
                  }
                }}
                penColor="#0b0c0e"
                webStyle={padStyle}
                webviewProps={{ injectedJavaScript: flattenExportsOnWhite }}
              />
              <View
                pointerEvents="none"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                className="absolute inset-x-6 bottom-16 flex-row items-end gap-x-2"
              >
                <AppText className="text-[22px] leading-[24px] text-[#9aa0ab]">
                  ×
                </AppText>
                <View className="mb-1 h-px flex-1 bg-[#d5d8de]" />
              </View>
              <View
                pointerEvents="none"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                className="absolute inset-x-0 bottom-8 items-center"
              >
                <AppText className="text-meta text-[#9aa0ab]">
                  Sign here
                </AppText>
              </View>
            </View>
            <Button
              size="large"
              onPress={() => padRef.current?.readSignature()}
              title="Use this signature"
            />
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}
