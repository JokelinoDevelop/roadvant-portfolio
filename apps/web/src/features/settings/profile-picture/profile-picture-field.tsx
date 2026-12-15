import { Loader2, Upload } from "lucide-react";
import { useRef } from "react";
import type { ChangeEvent } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { getInitials } from "@/utils/get-initials";

import { useRemoveProfilePicture } from "./remove-profile-picture.mutation";
import { useUploadProfilePicture } from "./upload-profile-picture.mutation";

type ProfilePictureFieldProps = {
  name: string;
  image: string | null;
};

/** The signed-in user's picture, changed on its own without the profile form. */
export function ProfilePictureField({ name, image }: ProfilePictureFieldProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const upload = useUploadProfilePicture();
  const remove = useRemoveProfilePicture();
  const isSaving = upload.isPending || remove.isPending;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <Avatar size="xl" tone="selected">
        {image ? <AvatarImage alt={name} src={image} /> : null}
        <AvatarFallback>{getInitials(name)}</AvatarFallback>
      </Avatar>
      <div className="grid min-w-0 flex-1 gap-0.5">
        <p className="font-medium">Profile picture</p>
        <p className="text-muted-foreground text-meta">
          A square crop from the center is shown to your team.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {image ? (
          <Button
            disabled={isSaving}
            onClick={() => remove.mutate()}
            variant="ghost"
          >
            Remove
          </Button>
        ) : null}
        <Button
          disabled={isSaving}
          onClick={() => fileInput.current?.click()}
          variant="outline"
        >
          {upload.isPending ? (
            <Loader2 aria-hidden="true" className="animate-spin" />
          ) : (
            <Upload aria-hidden="true" />
          )}
          {image ? "Change picture" : "Upload a picture"}
        </Button>
      </div>
      <input
        accept="image/*"
        aria-label="Profile picture file"
        className="hidden"
        onChange={handleFileChange}
        ref={fileInput}
        type="file"
      />
    </div>
  );

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const [file] = event.target.files ?? [];
    // Cleared so choosing the same file again still fires a change.
    event.target.value = "";

    if (file) {
      upload.mutate(file);
    }
  }
}
