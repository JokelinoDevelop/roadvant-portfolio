import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { ApiError } from "@roadvant/api-client";
import { MAX_EQUIPMENT_NUMBER_LENGTH } from "@roadvant/shared/carriers";
import { useState } from "react";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { Button } from "@/components/ui/button";
import { FormSheet } from "@/components/ui/form-sheet";
import { TextField } from "@/components/ui/text-field";

import type { EquipmentNumbers } from "./set-equipment-numbers.mutation";

type EquipmentNumbersModalProps = {
  visible: boolean;
  initial: EquipmentNumbers;
  saving: boolean;
  error: Error | null;
  onCancel: () => void;
  onSave: (numbers: EquipmentNumbers) => void;
};

/** Missing or no-longer-active assignments come back as 404/409. */
function saveErrorMessage(error: Error) {
  if (!(error instanceof ApiError)) {
    return "Could not save. Check your connection and try again.";
  }

  return error.status === 404 || error.status === 409
    ? "This load is no longer an active assignment of yours, so its numbers can't change."
    : error.message;
}

/** A blank field clears that number. */
function toNumber(value: string) {
  return value.trim() === "" ? null : value.trim();
}

/**
 * Where the driver types or confirms the unit numbers painted on the truck
 * and trailer. Its fields start from the saved numbers each time it opens.
 */
export function EquipmentNumbersModal({
  visible,
  initial,
  saving,
  error,
  onCancel,
  onSave,
}: EquipmentNumbersModalProps) {
  return (
    <FormSheet
      visible={visible}
      onClose={onCancel}
      accessibilityLabel="Truck and trailer numbers"
    >
      <EquipmentNumbersForm
        initial={initial}
        saving={saving}
        error={error}
        onCancel={onCancel}
        onSave={onSave}
      />
    </FormSheet>
  );
}

type EquipmentNumbersFormProps = Omit<EquipmentNumbersModalProps, "visible">;

// Mounted only while the sheet is open, so each opening starts from the saved values.
function EquipmentNumbersForm({
  initial,
  saving,
  error,
  onCancel,
  onSave,
}: EquipmentNumbersFormProps) {
  const [truckNumber, setTruckNumber] = useState(initial.truckNumber ?? "");

  const [trailerNumber, setTrailerNumber] = useState(
    initial.trailerNumber ?? ""
  );

  return (
    // Actions sit right under the fields so the keyboard never covers them.
    <View className="gap-y-4">
      <View className="gap-y-1">
        <AppText
          accessibilityRole="header"
          weight="semibold"
          className="text-title"
        >
          Truck and trailer
        </AppText>
        <AppText className="text-muted-foreground text-label">
          Enter the unit numbers painted on your equipment so the broker can
          match you at the dock.
        </AppText>
      </View>
      <TextField
        label="Truck number"
        value={truckNumber}
        onChangeText={setTruckNumber}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={MAX_EQUIPMENT_NUMBER_LENGTH}
        returnKeyType="next"
        inputComponent={BottomSheetTextInput}
      />
      <TextField
        label="Trailer number"
        value={trailerNumber}
        onChangeText={setTrailerNumber}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={MAX_EQUIPMENT_NUMBER_LENGTH}
        returnKeyType="done"
        inputComponent={BottomSheetTextInput}
      />
      {error ? (
        <AppText
          accessibilityLiveRegion="polite"
          className="text-destructive text-label"
        >
          {saveErrorMessage(error)}
        </AppText>
      ) : null}
      <View className="flex-row gap-x-2 pt-2">
        <View className="flex-1">
          <Button onPress={onCancel} title="Cancel" variant="secondary" />
        </View>
        <View className="flex-1">
          <Button
            loading={saving}
            loadingTitle="Saving"
            onPress={() =>
              onSave({
                truckNumber: toNumber(truckNumber),
                trailerNumber: toNumber(trailerNumber),
              })
            }
            title="Save"
          />
        </View>
      </View>
    </View>
  );
}
