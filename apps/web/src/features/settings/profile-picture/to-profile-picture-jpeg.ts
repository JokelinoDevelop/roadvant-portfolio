import {
  PROFILE_PICTURE_CONTENT_TYPE,
  PROFILE_PICTURE_SIZE_PX,
} from "@roadvant/shared/profile-pictures";

const JPEG_QUALITY = 0.85;

/**
 * The chosen image cropped to its centered square and re-encoded as the small
 * JPEG the API accepts. EXIF orientation is applied while decoding, so phone
 * photos keep the way up they were taken.
 */
export async function toProfilePictureJpeg(file: File): Promise<Blob> {
  const bitmap = await decodeImage(file);

  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = PROFILE_PICTURE_SIZE_PX;
    canvas.height = PROFILE_PICTURE_SIZE_PX;

    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("Your browser can't process images.");
    }

    context.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      PROFILE_PICTURE_SIZE_PX,
      PROFILE_PICTURE_SIZE_PX
    );

    return await canvasToJpeg(canvas);
  } finally {
    bitmap.close();
  }
}

async function decodeImage(file: File) {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch (error) {
    // The browser reports undecodable files without a reason worth showing.
    throw new Error("That file isn't an image this browser can open.", {
      cause: error,
    });
  }
}

function canvasToJpeg(canvas: HTMLCanvasElement) {
  // oxlint-disable-next-line promise/avoid-new -- toBlob has no promise API.
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("The picture could not be prepared."));
        }
      },
      PROFILE_PICTURE_CONTENT_TYPE,
      JPEG_QUALITY
    );
  });
}
