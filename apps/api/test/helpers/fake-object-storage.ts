import { Readable } from "node:stream";

import type {
  ObjectStorage,
  StoredObject,
} from "@/core/storage/object-storage";

/**
 * In-memory stand-in for the S3 bucket. Tests put objects directly, as the
 * phone's presigned PUT would, and inspect what the API deleted.
 */
export class FakeObjectStorage implements Pick<
  ObjectStorage,
  | "createUploadUrl"
  | "createDownloadUrl"
  | "head"
  | "listKeys"
  | "deleteMany"
  | "upload"
  | "read"
> {
  readonly objects = new Map<string, StoredObject>();

  /** Every key an upload link was issued for, oldest first. */
  readonly uploadKeys: string[] = [];

  /** Set to make the next deleteMany call fail, as a storage outage would. */
  failDeletes = false;

  put(key: string, object: StoredObject) {
    this.objects.set(key, object);
  }

  createUploadUrl(key: string, upload: { contentType: string }) {
    this.uploadKeys.push(key);

    return Promise.resolve(
      `https://storage.test/upload/${key}?type=${encodeURIComponent(upload.contentType)}`
    );
  }

  createDownloadUrl(key: string) {
    return Promise.resolve(`https://storage.test/download/${key}`);
  }

  head(key: string) {
    return Promise.resolve(this.objects.get(key));
  }

  /**
   * The bytes at `key`: the uploaded body, or for an object only `put` as
   * metadata, that many bytes of the key's name repeated.
   */
  read(key: string) {
    const object = this.objects.get(key);

    if (!object) {
      return Promise.reject(new Error(`No object stored at ${key}`));
    }

    const body =
      this.uploadedBodies.get(key) ??
      new TextEncoder()
        .encode(key.repeat(Math.ceil(object.byteSize / key.length)))
        .slice(0, object.byteSize);

    return Promise.resolve(Readable.from([body]));
  }

  /** Bodies of files the API uploaded itself, by key. */
  readonly uploadedBodies = new Map<string, Uint8Array>();

  upload(key: string, body: Uint8Array, contentType: string) {
    this.objects.set(key, { byteSize: body.byteLength, contentType });
    this.uploadedBodies.set(key, body);

    return Promise.resolve();
  }

  listKeys(prefix: string) {
    return Promise.resolve(
      [...this.objects.keys()].filter((key) => key.startsWith(prefix))
    );
  }

  deleteMany(keys: readonly string[]) {
    if (this.failDeletes) {
      return Promise.reject(new Error("Storage unavailable"));
    }

    for (const key of keys) {
      this.objects.delete(key);
    }

    return Promise.resolve();
  }

  clear() {
    this.objects.clear();
    this.uploadedBodies.clear();
    this.uploadKeys.length = 0;
    this.failDeletes = false;
  }
}
