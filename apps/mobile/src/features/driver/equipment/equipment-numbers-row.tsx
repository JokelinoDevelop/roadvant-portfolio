import type { DriverDeliveryDetailResponseDtoOutput } from "@roadvant/api-client";
import { Truck } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { useThemeColors } from "@/lib/theme-colors";

import { EquipmentNumbersModal } from "./equipment-numbers-modal";
import { useSetEquipmentNumbers } from "./set-equipment-numbers.mutation";

type EquipmentNumbersRowProps = {
  userId: string;
  requestId: string;
  detail: DriverDeliveryDetailResponseDtoOutput;
};

/**
 * The carrier the driver hauls for and the truck/trailer on this load. While
 * the driver has accepted an active delivery they can add or correct the
 * numbers; it asks for them until both are known.
 */
export function EquipmentNumbersRow({
  userId,
  requestId,
  detail,
}: EquipmentNumbersRowProps) {
  const colors = useThemeColors();

  const [editing, setEditing] = useState(false);
  const save = useSetEquipmentNumbers(userId, requestId);

  const editable =
    detail.delivery.status === "active" && detail.state === "accepted";

  const missing = !(detail.truckNumber && detail.trailerNumber);

  const savedNumbers = [
    detail.truckNumber ? `Truck ${detail.truckNumber}` : null,
    detail.trailerNumber ? `Trailer ${detail.trailerNumber}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  if (!(editable || savedNumbers || detail.carrierName)) {
    return null;
  }

  return (
    <>
      <Pressable
        accessibilityRole={editable ? "button" : undefined}
        accessibilityHint={
          editable ? "Opens truck and trailer numbers" : undefined
        }
        disabled={!editable}
        onPress={() => {
          save.reset();
          setEditing(true);
        }}
        className="bg-background rounded-panel flex-row items-center gap-x-3 px-4 py-3 active:opacity-80"
      >
        <Truck color={colors.mutedForeground} size={20} />
        <View className="min-w-0 flex-1">
          {detail.carrierName ? (
            <AppText
              numberOfLines={1}
              className="text-meta text-muted-foreground"
            >
              {detail.carrierName}
            </AppText>
          ) : null}
          <AppText
            weight={missing && editable ? "semibold" : "regular"}
            numberOfLines={1}
            className="text-body"
          >
            {savedNumbers || "Add truck and trailer numbers"}
          </AppText>
        </View>
        {editable ? (
          <AppText weight="semibold" className="text-accent text-label">
            {missing ? "Add" : "Edit"}
          </AppText>
        ) : null}
      </Pressable>
      <EquipmentNumbersModal
        visible={editing}
        initial={{
          truckNumber: detail.truckNumber,
          trailerNumber: detail.trailerNumber,
        }}
        saving={save.isPending}
        error={save.error}
        onCancel={() => setEditing(false)}
        onSave={(numbers) =>
          save.mutate(numbers, { onSuccess: () => setEditing(false) })
        }
      />
    </>
  );
}
