import {
  PROFILE_PICTURE_CONTENT_TYPE,
  PROFILE_PICTURE_SIZE_PX,
} from "@roadvant/shared/profile-pictures";
import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

const JPEG_QUALITY = 0.85;

export type PreparedProfilePicture = { uri: string; byteSize: number };

/**
 * The picked image cropped to its centered square and saved as the small JPEG
 * the API accepts. The size is measured from the decoded image, which already
 * has its orientation applied, rather than taken from the picker's metadata.
 */
export async function prepareProfilePicture(
  pickedUri: string
): Promise<PreparedProfilePicture> {
  const decoded = await ImageManipulator.manipulate(pickedUri).renderAsync();
  const side = Math.min(decoded.width, decoded.height);

  const context = ImageManipulator.manipulate(decoded)
    .crop({
      height: side,
      originX: Math.floor((decoded.width - side) / 2),
      originY: Math.floor((decoded.height - side) / 2),
      width: side,
    })
    .resize({
      height: PROFILE_PICTURE_SIZE_PX,
      width: PROFILE_PICTURE_SIZE_PX,
    });

  const image = await context.renderAsync();

  const saved = await image.saveAsync({
    compress: JPEG_QUALITY,
    format: SaveFormat.JPEG,
  });

  // The upload declares this size and storage enforces it.
  const { size } = new File(saved.uri);

  if (!size) {
    throw new Error("The prepared picture has no readable size");
  }

  return { byteSize: size, uri: saved.uri };
}

/** PUT the prepared picture to a presigned upload URL; non-2xx responses throw. */
export async function putProfilePicture(uploadUrl: string, uri: string) {
  const response = await new File(uri).upload(uploadUrl, {
    headers: { "Content-Type": PROFILE_PICTURE_CONTENT_TYPE },
    httpMethod: "PUT",
    mimeType: PROFILE_PICTURE_CONTENT_TYPE,
  });

  if (response.status < 200 || response.status >= 300) {
    throw new Error(`Storage refused the upload (${response.status})`);
  }
}

export function deletePreparedPicture(uri: string) {
  const file = new File(uri);

  if (file.exists) {
    file.delete();
  }
}
