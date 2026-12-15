import type { ProofFileKind } from "@roadvant/shared/proof-of-delivery";
import { randomUUID } from "expo-crypto";
import {
  launchCameraAsync,
  requestCameraPermissionsAsync,
} from "expo-image-picker";
import { useState } from "react";
import { Linking } from "react-native";

import { useAppDialog } from "@/components/dialog/app-dialog";
import { logger } from "@/lib/logger";

import { saveProofPhoto } from "./proof-files";
import type { CapturedProofFile } from "./queue-stop-proof";

/**
 * Takes a photo and keeps a compressed JPEG copy on the phone. Resolves to
 * null when the driver cancels or denies the camera.
 */
export function useProofCamera() {
  const [isCapturing, setIsCapturing] = useState(false);
  const showDialog = useAppDialog();

  async function capture(
    kind: ProofFileKind
  ): Promise<CapturedProofFile | null> {
    setIsCapturing(true);

    try {
      const permission = await requestCameraPermissionsAsync();

      if (!permission.granted) {
        showDialog({
          title: "Camera access needed",
          message:
            "Allow camera access in Settings to photograph the proof of delivery.",
          actions: [
            {
              label: "Open Settings",
              tone: "primary",
              onPress: openSettings,
            },
          ],
          cancelLabel: "Not now",
        });

        return null;
      }

      const cameraOutcome = await launchCameraAsync({
        mediaTypes: ["images"],
        quality: 1,
      });

      const asset = cameraOutcome.canceled
        ? undefined
        : cameraOutcome.assets[0];

      if (!asset) {
        return null;
      }

      const id = randomUUID();

      const saved = await saveProofPhoto(
        asset.uri,
        asset.width,
        asset.height,
        id
      );

      return { id, kind, ...saved };
    } catch (error) {
      logger.error("Could not capture a proof photo", error);

      showDialog({
        title: "Photo not saved",
        message: "Something went wrong. Try taking it again.",
        actions: [],
        cancelLabel: "OK",
      });

      return null;
    } finally {
      setIsCapturing(false);
    }
  }

  return { capture, isCapturing };
}

async function openSettings() {
  try {
    await Linking.openSettings();
  } catch (error) {
    logger.warn("Could not open Settings", error);
  }
}
