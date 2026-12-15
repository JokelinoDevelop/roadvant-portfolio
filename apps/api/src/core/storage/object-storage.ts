import { Readable } from "node:stream";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationShutdown } from "@nestjs/common";

import { env } from "@/env";

/** A storage answer without a readable body is a server fault. */
export class StoredObjectUnreadableError extends Error {
  constructor(key: string) {
    super(`Stored object ${key} has no readable body`);
    this.name = "StoredObjectUnreadableError";
  }
}

/** What storage reports about a stored object. */
export type StoredObject = { byteSize: number; contentType: string | null };

/** Deletes in flight at once. */
const DELETE_CONCURRENCY = 10;

/** How long to wait for a connection to storage before failing. */
const STORAGE_CONNECTION_TIMEOUT_MS = 5000;

/** How long a storage socket may sit idle mid-request before failing. */
const STORAGE_SOCKET_IDLE_TIMEOUT_MS = 30_000;

/**
 * The private object-storage bucket. Clients never receive credentials: they
 * read and write single objects through short-lived presigned URLs that this
 * service issues after the caller has been authorized. Files the API builds
 * itself are uploaded directly.
 */
@Injectable()
export class ObjectStorage implements OnApplicationShutdown {
  private readonly logger = new Logger(ObjectStorage.name);

  private readonly client = new S3Client({
    credentials: {
      accessKeyId: env.OBJECT_STORAGE_ACCESS_KEY_ID,
      secretAccessKey: env.OBJECT_STORAGE_SECRET_ACCESS_KEY,
    },
    endpoint: env.OBJECT_STORAGE_ENDPOINT,
    forcePathStyle: env.OBJECT_STORAGE_FORCE_PATH_STYLE,
    region: env.OBJECT_STORAGE_REGION,
    // The SDK waits on a stalled connection indefinitely by default, holding
    // the request or job that called it. The socket limit is idle time, not
    // total time, so large export uploads still finish.
    requestHandler: {
      connectionTimeout: STORAGE_CONNECTION_TIMEOUT_MS,
      socketTimeout: STORAGE_SOCKET_IDLE_TIMEOUT_MS,
    },
  });

  /**
   * A URL that accepts a PUT of `key`. Content type and length are signed, so
   * storage rejects any upload that is not exactly the declared file.
   */
  createUploadUrl(
    key: string,
    upload: { contentType: string; byteSize: number },
    expiresInSeconds: number
  ) {
    return getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: env.OBJECT_STORAGE_BUCKET,
        ContentLength: upload.byteSize,
        ContentType: upload.contentType,
        Key: key,
      }),
      {
        expiresIn: expiresInSeconds,
        signableHeaders: new Set(["content-length", "content-type"]),
      }
    );
  }

  /** Stores a file the API itself produced, such as an organization export. */
  async upload(key: string, body: Uint8Array, contentType: string) {
    await this.client.send(
      new PutObjectCommand({
        Body: body,
        Bucket: env.OBJECT_STORAGE_BUCKET,
        ContentLength: body.byteLength,
        ContentType: contentType,
        Key: key,
      })
    );
  }

  /**
   * A URL that allows reading `key` until it expires. With `fileName`, the
   * response is served inline under that name, so a browser shows it in a
   * tab and saves it with a meaningful name.
   */
  createDownloadUrl(
    key: string,
    expiresInSeconds: number,
    options: { fileName?: string } = {}
  ) {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: env.OBJECT_STORAGE_BUCKET,
        Key: key,
        ResponseContentDisposition:
          options.fileName === undefined
            ? undefined
            : inlineContentDisposition(options.fileName),
      }),
      { expiresIn: expiresInSeconds }
    );
  }

  /**
   * The object's bytes as a stream, for files the API passes on itself (a
   * document archive). Throws when nothing is stored at `key`.
   */
  async read(key: string): Promise<Readable> {
    const object = await this.client.send(
      new GetObjectCommand({ Bucket: env.OBJECT_STORAGE_BUCKET, Key: key })
    );

    if (!(object.Body instanceof Readable)) {
      throw new StoredObjectUnreadableError(key);
    }

    return object.Body;
  }

  /** The stored object's size and type, or `undefined` when nothing is stored at `key`. */
  async head(key: string): Promise<StoredObject | undefined> {
    try {
      const object = await this.client.send(
        new HeadObjectCommand({ Bucket: env.OBJECT_STORAGE_BUCKET, Key: key })
      );

      return {
        byteSize: object.ContentLength ?? 0,
        contentType: object.ContentType ?? null,
      };
    } catch (error) {
      if (
        error instanceof S3ServiceException &&
        error.$metadata.httpStatusCode === 404
      ) {
        return undefined;
      }

      throw error;
    }
  }

  /** Every key stored under `prefix`, across as many listing pages as storage returns. */
  async listKeys(prefix: string): Promise<string[]> {
    const keys: string[] = [];
    let continuationToken: string | undefined;

    do {
      // oxlint-disable-next-line no-await-in-loop -- each page needs the previous page's token
      const page = await this.client.send(
        new ListObjectsV2Command({
          Bucket: env.OBJECT_STORAGE_BUCKET,
          ContinuationToken: continuationToken,
          Prefix: prefix,
        })
      );

      for (const object of page.Contents ?? []) {
        if (object.Key) {
          keys.push(object.Key);
        }
      }

      continuationToken = page.NextContinuationToken;
    } while (continuationToken);

    return keys;
  }

  /**
   * Delete objects; keys that do not exist count as deleted. Single-object
   * deletes, a few at a time: batch DeleteObjects needs a Content-MD5 header
   * that current SDKs no longer send and some S3-compatible stores (MinIO
   * among them) still require. Volumes here are small.
   */
  async deleteMany(keys: readonly string[]): Promise<void> {
    const batch = keys.slice(0, DELETE_CONCURRENCY);

    if (batch.length === 0) {
      return;
    }

    await Promise.all(
      batch.map((key) =>
        this.client.send(
          new DeleteObjectCommand({
            Bucket: env.OBJECT_STORAGE_BUCKET,
            Key: key,
          })
        )
      )
    );

    await this.deleteMany(keys.slice(DELETE_CONCURRENCY));
  }

  onApplicationShutdown() {
    this.client.destroy();
    this.logger.log("Object storage client closed");
  }
}

/**
 * `inline` with an RFC 6266 file name: an ASCII fallback for old clients and
 * the exact UTF-8 name for the rest. Quotes, backslashes and control
 * characters never reach the header.
 */
/** Saves the response as a file under `fileName` instead of opening it. */
export function attachmentContentDisposition(fileName: string) {
  return inlineContentDisposition(fileName).replace(/^inline;/u, "attachment;");
}

export function inlineContentDisposition(fileName: string) {
  const asciiFallback = fileName
    .normalize("NFKD")
    .replaceAll(/[^\u0020-\u007E]/gu, "")
    .replaceAll(/["\\]/gu, "")
    .trim();

  return `inline; filename="${asciiFallback || "document"}"; filename*=UTF-8''${encodeRfc5987(fileName)}`;
}

function encodeRfc5987(value: string) {
  return encodeURIComponent(value).replaceAll(
    /['()*]/gu,
    (character) =>
      `%${(character.codePointAt(0) ?? 0).toString(16).toUpperCase()}`
  );
}
