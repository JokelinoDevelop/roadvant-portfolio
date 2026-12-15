import { readFileSync } from "node:fs";
import path from "node:path";

import { ObjectStorage } from "@/core/storage/object-storage";

import type { SeedStoredObject } from "./seeded-graph";

/** Seed scripts run from the API package root, as `pnpm db:seed` does. */
const FIXTURE_DIR = path.resolve("src/core/database/seed/fixtures");

const PLACEHOLDERS = {
  photo: { file: "placeholder-photo.jpg", contentType: "image/jpeg" },
  document: {
    file: "placeholder-document.pdf",
    contentType: "application/pdf",
  },
} as const satisfies Record<
  SeedStoredObject["content"],
  { file: string; contentType: string }
>;

/** Prefixes the seed owns in the bucket; a reseed clears them like the database. */
const SEED_PREFIXES = ["proof-of-delivery/", "delivery-documents/"];

const UPLOAD_CONCURRENCY = 8;
const UPLOAD_URL_TTL_SECONDS = 300;

const bytesCache = new Map<SeedStoredObject["content"], Buffer>();

/** The placeholder file stored for every seeded object of this kind. */
export function placeholderFile(content: SeedStoredObject["content"]) {
  const cached = bytesCache.get(content);

  const bytes =
    cached ?? readFileSync(path.join(FIXTURE_DIR, PLACEHOLDERS[content].file));

  bytesCache.set(content, bytes);

  return { bytes, contentType: PLACEHOLDERS[content].contentType };
}

async function uploadOne(storage: ObjectStorage, object: SeedStoredObject) {
  const { bytes, contentType } = placeholderFile(object.content);

  const url = await storage.createUploadUrl(
    object.key,
    { contentType, byteSize: bytes.length },
    UPLOAD_URL_TTL_SECONDS
  );

  const response = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: new Uint8Array(bytes),
  });

  if (!response.ok) {
    throw new Error(`Storage rejected ${object.key}: HTTP ${response.status}`);
  }
}

/**
 * Replaces the seed's prefixes in the bucket with a placeholder for every
 * seeded photo and document, uploaded through presigned URLs as clients do.
 */
export async function uploadSeedObjects(objects: SeedStoredObject[]) {
  const storage = new ObjectStorage();

  try {
    const staleByPrefix = await Promise.all(
      SEED_PREFIXES.map((prefix) => storage.listKeys(prefix))
    );

    await storage.deleteMany(staleByPrefix.flat());

    for (let start = 0; start < objects.length; start += UPLOAD_CONCURRENCY) {
      // oxlint-disable-next-line no-await-in-loop -- bounded batches keep local storage responsive
      await Promise.all(
        objects
          .slice(start, start + UPLOAD_CONCURRENCY)
          .map((object) => uploadOne(storage, object))
      );
    }
  } finally {
    storage.onApplicationShutdown();
  }
}
