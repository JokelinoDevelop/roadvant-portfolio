import { ProfilePicture } from "@roadvant/api-client";
import { PROFILE_PICTURE_CONTENT_TYPE } from "@roadvant/shared/profile-pictures";
import { useMutation } from "@tanstack/react-query";
import Toast from "react-native-toast-message";

import { authClient } from "@/lib/auth-client";

import {
  deletePreparedPicture,
  prepareProfilePicture,
  putProfilePicture,
} from "./profile-picture-file";

/**
 * Crops the picked image to a small square JPEG, uploads it straight to
 * storage and makes it the driver's picture. The local copy is temporary.
 */
export function useUploadProfilePicture() {
  return useMutation({
    mutationFn: async (pickedUri: string) => {
      const picture = await prepareProfilePicture(pickedUri);

      try {
        const { data: registered } = await ProfilePicture.requestUpload({
          body: {
            byteSize: picture.byteSize,
            contentType: PROFILE_PICTURE_CONTENT_TYPE,
          },
          throwOnError: true,
        });

        await putProfilePicture(registered.upload.url, picture.uri);

        await ProfilePicture.save({
          body: { pictureId: registered.pictureId },
          throwOnError: true,
        });
      } finally {
        deletePreparedPicture(picture.uri);
      }
    },
    onError: (error) => {
      Toast.show({
        type: "error",
        text1: "Profile picture not saved",
        text2: error.message,
      });
    },
    onSuccess: async () => {
      await authClient.$store.atoms.session
        .get()
        .refetch({ query: { disableCookieCache: true } });
    },
  });
}
