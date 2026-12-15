import { ProfilePicture } from "@roadvant/api-client";
import { PROFILE_PICTURE_CONTENT_TYPE } from "@roadvant/shared/profile-pictures";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { authKeys } from "@/features/auth/auth.queries";
import { teamKeys } from "@/features/team/team.queries";
import { putFile } from "@/lib/put-file";

import { toProfilePictureJpeg } from "./to-profile-picture-jpeg";

/**
 * Crops the chosen image to a small square JPEG, uploads it straight to
 * storage and makes it the signed-in user's picture.
 */
export function useUploadProfilePicture() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (file: File) => {
      const picture = await toProfilePictureJpeg(file);

      const { data: registered } = await ProfilePicture.requestUpload({
        body: {
          contentType: PROFILE_PICTURE_CONTENT_TYPE,
          byteSize: picture.size,
        },
        throwOnError: true,
      });

      await putFile(
        registered.upload.url,
        picture,
        PROFILE_PICTURE_CONTENT_TYPE
      );

      const { data: saved } = await ProfilePicture.save({
        body: { pictureId: registered.pictureId },
        throwOnError: true,
      });

      return saved;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async () => {
      toast.success("Profile picture updated");

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: authKeys.session() }),
        queryClient.invalidateQueries({ queryKey: teamKeys.listsMembers() }),
      ]);
    },
  });
}
