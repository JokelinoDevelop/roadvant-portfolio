import { PROOF_FILE_CONTENT_TYPE } from "@roadvant/shared/proof-of-delivery";
import { Directory, File, Paths } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

import { ProofFileMissingError } from "./proof-upload-runner";

/** Long edge of a saved photo: BOL text stays legible at a few hundred KB. */
const MAX_PHOTO_EDGE_PX = 2000;
const JPEG_QUALITY = 0.7;

/**
 * Captures live in the app's documents directory, which the OS never purges,
 * until the upload is confirmed; the cache directory could lose them first.
 */
function proofDirectory() {
  const directory = new Directory(Paths.document, "proof-of-delivery");
  directory.create({ idempotent: true, intermediates: true });

  return directory;
}

export type SavedProofFile = { localUri: string; byteSize: number };

/** Resize and re-encode a camera capture to JPEG and keep it as `fileId.jpg`. */
export async function saveProofPhoto(
  sourceUri: string,
  width: number,
  height: number,
  fileId: string
): Promise<SavedProofFile> {
  const context = ImageManipulator.manipulate(sourceUri);

  if (Math.max(width, height) > MAX_PHOTO_EDGE_PX) {
    context.resize(
      width >= height
        ? { width: MAX_PHOTO_EDGE_PX }
        : { height: MAX_PHOTO_EDGE_PX }
    );
  }

  const image = await context.renderAsync();

  const saved = await image.saveAsync({
    compress: JPEG_QUALITY,
    format: SaveFormat.JPEG,
  });

  return keepFile(new File(saved.uri), fileId);
}

/** Keep a signature pad's base64 JPEG as `fileId.jpg`. */
export function saveProofSignature(base64Jpeg: string, fileId: string) {
  const file = new File(proofDirectory(), `${fileId}.jpg`);
  file.create({ overwrite: true });
  file.write(base64Jpeg, { encoding: "base64" });

  return { localUri: file.uri, byteSize: measuredSize(file) };
}

async function keepFile(source: File, fileId: string) {
  const destination = new File(proofDirectory(), `${fileId}.jpg`);
  await source.move(destination);

  return { localUri: destination.uri, byteSize: measuredSize(destination) };
}

/**
 * The upload declares this size and the server checks it, so a capture whose
 * size cannot be read fails now, while the driver can still retake it.
 */
function measuredSize(file: File) {
  const { size } = file;

  if (!size) {
    throw new Error("The saved capture has no readable size");
  }

  return size;
}

/** PUT a kept file to a presigned upload URL; non-2xx responses throw. */
export async function putProofFile(uploadUrl: string, localUri: string) {
  const file = new File(localUri);

  if (!file.exists) {
    throw new ProofFileMissingError();
  }

  const response = await file.upload(uploadUrl, {
    headers: { "Content-Type": PROOF_FILE_CONTENT_TYPE },
    httpMethod: "PUT",
    mimeType: PROOF_FILE_CONTENT_TYPE,
  });

  if (response.status < 200 || response.status >= 300) {
    throw new Error(`Storage refused the upload (${response.status})`);
  }
}

export function deleteProofFile(localUri: string) {
  const file = new File(localUri);

  if (file.exists) {
    file.delete();
  }
}
