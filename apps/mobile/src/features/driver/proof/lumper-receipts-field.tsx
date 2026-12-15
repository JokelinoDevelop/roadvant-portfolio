import { Image } from "expo-image";
import { ReceiptText, X } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { withForm } from "@/components/form/form-hooks";
import { AppText } from "@/components/ui/app-text";
import { useThemeColors } from "@/lib/theme-colors";

import { EMPTY_PROOF_FORM_VALUES } from "./proof-form.options";

type LumperReceiptsFieldProps = {
  disabled: boolean;
  onCapture: () => Promise<void>;
  onRemove: (fileId: string) => void;
};

/**
 * Lumper receipts photographed at this stop, each with the amount paid and
 * how. The amount becomes a lumper charge the broker bills back.
 */
export const LumperReceiptsField = withForm({
  defaultValues: EMPTY_PROOF_FORM_VALUES,
  // SAFETY: `withForm` reads `props` only for its type; the parent passes real values.
  props: {} as LumperReceiptsFieldProps,
  // oxlint-disable-next-line func-name-matching -- Name the field component in React DevTools.
  render: function LumperReceiptsField({
    form,
    disabled,
    onCapture,
    onRemove,
  }) {
    const colors = useThemeColors();

    return (
      <View className="gap-y-3">
        <form.Field
          name="lumperReceipts"
          mode="array"
          children={(field) =>
            field.state.value.map((receipt, index) => (
              <View
                className="border-border flex-row gap-x-3 rounded-[14px] border p-3"
                key={receipt.file.id}
              >
                <View className="bg-raised border-border size-20 overflow-hidden rounded-[10px] border">
                  <Image
                    accessibilityLabel="Lumper receipt photo"
                    contentFit="cover"
                    source={{ uri: receipt.file.localUri }}
                    style={{ flex: 1, backgroundColor: colors.surface }}
                  />
                  <Pressable
                    accessibilityLabel="Remove lumper receipt"
                    accessibilityRole="button"
                    className="absolute top-0 right-0 size-11 items-end p-1"
                    hitSlop={4}
                    onPress={() => onRemove(receipt.file.id)}
                  >
                    <View className="bg-primary size-6 items-center justify-center rounded-full">
                      <X
                        color={colors.primaryForeground}
                        size={14}
                        strokeWidth={2}
                      />
                    </View>
                  </Pressable>
                </View>
                <View className="flex-1 gap-y-2.5">
                  <form.AppField
                    name={`lumperReceipts[${index}].amount`}
                    children={(amountField) => (
                      <amountField.TextField
                        inputMode="decimal"
                        keyboardType="decimal-pad"
                        label="Amount paid"
                      />
                    )}
                  />
                  <form.AppField
                    name={`lumperReceipts[${index}].paymentNote`}
                    children={(noteField) => (
                      <noteField.TextField
                        autoCapitalize="sentences"
                        label="Paid with (optional)"
                      />
                    )}
                  />
                </View>
              </View>
            ))
          }
        />
        <Pressable
          accessibilityLabel="Photograph lumper receipt"
          accessibilityRole="button"
          accessibilityState={{ disabled }}
          className="bg-chip min-h-11 flex-row items-center gap-x-1.5 self-start rounded-full px-4 active:opacity-80"
          disabled={disabled}
          onPress={onCapture}
        >
          <ReceiptText color={colors.foreground} size={18} strokeWidth={1.8} />
          <AppText weight="semibold" className="text-label">
            Lumper receipt
          </AppText>
        </Pressable>
      </View>
    );
  },
});
