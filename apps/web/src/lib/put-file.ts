/**
 * PUT `file` to a presigned storage URL, reporting progress from 0 to 1 when
 * asked.
 * `fetch` cannot report upload progress, so this uses XMLHttpRequest. The
 * declared content type must match the one the URL was signed with.
 */
export function putFile(
  url: string,
  file: Blob,
  contentType: string,
  onProgress?: (fraction: number) => void
) {
  // oxlint-disable-next-line promise/avoid-new -- XMLHttpRequest has no promise API.
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();

    request.open("PUT", url);
    request.setRequestHeader("Content-Type", contentType);

    request.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) {
        onProgress?.(event.loaded / event.total);
      }
    });

    request.addEventListener("load", () => {
      if (request.status >= 200 && request.status < 300) {
        resolve();
      } else {
        reject(new Error("The file could not be uploaded to storage."));
      }
    });

    request.addEventListener("error", () =>
      reject(new Error("The upload failed. Check your connection and retry."))
    );

    request.send(file);
  });
}
