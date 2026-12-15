import { Image } from "expo-image";
import { Camera } from "lucide-react-native";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  View,
} from "react-native";
import type { AlertButton } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { nameInitials } from "@/features/driver/list/route-labels";
import { logger } from "@/lib/logger";
import { useThemeColors } from "@/lib/theme-colors";

import { pickProfilePicture } from "./pick-profile-picture";
import type { PictureSource } from "./pick-profile-picture";
import { useRemoveProfilePicture } from "./remove-profile-picture.mutation";
import { useUploadProfilePicture } from "./upload-profile-picture.mutation";

type ProfilePictureButtonProps = {
  name: string;
  image: string | null;
};

/** The driver's picture, or their initials; tapping it changes or removes the picture. */
export function ProfilePictureButton({
  name,
  image,
}: ProfilePictureButtonProps) {
  const colors = useThemeColors();
  const upload = useUploadProfilePicture();
  const remove = useRemoveProfilePicture();
  const isSaving = upload.isPending || remove.isPending;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        image ? "Change profile picture" : "Add profile picture"
      }
      accessibilityState={{ busy: isSaving, disabled: isSaving }}
      disabled={isSaving}
      onPress={showOptions}
      className="h-16 w-16"
    >
      <View className="bg-primary h-16 w-16 items-center justify-center overflow-hidden rounded-full">
        {image ? (
          <Image
            source={{ uri: image }}
            contentFit="cover"
            transition={150}
            style={{ height: "100%", width: "100%" }}
          />
        ) : (
          <AppText
            weight="semibold"
            className="text-primary-foreground text-[22px]"
          >
            {nameInitials(name)}
          </AppText>
        )}
        {isSaving ? (
          <View className="absolute inset-0 items-center justify-center bg-black/40">
            <ActivityIndicator color="#ffffff" />
          </View>
        ) : null}
      </View>
      <View className="bg-surface border-background absolute -right-0.5 -bottom-0.5 h-6 w-6 items-center justify-center rounded-full border-2">
        <Camera color={colors.foreground} size={12} strokeWidth={2} />
      </View>
    </Pressable>
  );

  function showOptions() {
    const buttons: AlertButton[] = [
      {
        onPress: () => {
          void choose("camera");
        },
        text: "Take photo",
      },
      {
        onPress: () => {
          void choose("library");
        },
        text: "Choose from library",
      },
    ];

    if (image) {
      buttons.push({
        onPress: () => remove.mutate(),
        style: "destructive",
        text: "Remove photo",
      });
    }

    // Android shows at most three buttons; there, tapping outside cancels.
    if (Platform.OS === "ios" || buttons.length < 3) {
      buttons.push({ style: "cancel", text: "Cancel" });
    }

    Alert.alert(
      "Profile picture",
      "Brokers see it on deliveries you accept.",
      buttons,
      { cancelable: true }
    );
  }

  async function choose(source: PictureSource) {
    try {
      const pickedUri = await pickProfilePicture(source);

      if (pickedUri) {
        upload.mutate(pickedUri);
      }
    } catch (error) {
      logger.error("Could not pick a profile picture", error);
      Alert.alert("Couldn’t open photos", "Something went wrong. Try again.");
    }
  }
}
