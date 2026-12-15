import type { ImagePickerOptions, ImagePickerResult } from "expo-image-picker";
import {
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
} from "expo-image-picker";
import { Alert, Linking } from "react-native";

import { logger } from "@/lib/logger";

export type PictureSource = "camera" | "library";

const PICKER_OPTIONS: ImagePickerOptions = {
  allowsEditing: true,
  aspect: [1, 1],
  mediaTypes: ["images"],
  quality: 1,
};

/**
 * Takes or chooses a square photo and resolves to its local URI, or to null
 * when the driver cancels or denies the camera. The system photo picker needs
 * no library permission.
 */
export async function pickProfilePicture(
  source: PictureSource
): Promise<string | null> {
  if (source === "camera" && !(await hasCameraPermission())) {
    return null;
  }

  const picked: ImagePickerResult =
    source === "camera"
      ? await launchCameraAsync(PICKER_OPTIONS)
      : await launchImageLibraryAsync(PICKER_OPTIONS);

  const asset = picked.canceled ? undefined : picked.assets[0];

  return asset?.uri ?? null;
}

async function hasCameraPermission() {
  const permission = await requestCameraPermissionsAsync();

  if (!permission.granted) {
    Alert.alert(
      "Camera access needed",
      "Allow camera access in Settings to take your profile picture.",
      [
        { style: "cancel", text: "Not now" },
        { onPress: openSettings, text: "Open Settings" },
      ]
    );
  }

  return permission.granted;
}

async function openSettings() {
  try {
    await Linking.openSettings();
  } catch (error) {
    logger.warn("Could not open Settings", error);
  }
}
