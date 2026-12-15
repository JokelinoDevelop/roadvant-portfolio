import { Injectable, Logger } from "@nestjs/common";
import { sendOrganizationNoticeMail } from "@roadvant/email";
import { strToU8 } from "fflate";

import { ObjectStorage } from "@/core/storage/object-storage";
import { env } from "@/env";

import { toCsv } from "./csv";
import {
  OrganizationExportInProgressException,
  OrganizationExportNotFoundException,
} from "./organization-export.exceptions";
import { OrganizationExportQueue } from "./organization-export.queue";
import { OrganizationExportRepository } from "./organization-export.repository";
import { buildZipArchive } from "./zip-archive";

/** How long a finished export can be downloaded before it is deleted. */
export const EXPORT_RETENTION_MS = 7 * 24 * 60 * 60_000;

/** A download link is good for this long; the owner asks again for another. */
const DOWNLOAD_LINK_SECONDS = 5 * 60;

const EXPIRED_BATCH_SIZE = 100;

export function exportObjectKey(organizationId: string, exportId: string) {
  return `organization-exports/${organizationId}/${exportId}.zip`;
}

/** Where every stored export of an organization lives. */
export function exportsPrefix(organizationId: string) {
  return `organization-exports/${organizationId}/`;
}

/**
 * An owner's export of the organization's records: a ZIP of CSV files built
 * in the background, kept for seven days. Documents and proof-of-delivery
 * files are not included in this version.
 */
@Injectable()
export class OrganizationExportService {
  private readonly logger = new Logger(OrganizationExportService.name);

  constructor(
    private readonly exports: OrganizationExportRepository,
    private readonly queue: OrganizationExportQueue,
    private readonly storage: ObjectStorage
  ) {}

  /** Starts an export; one may be in progress per organization. */
  async request(organizationId: string, requestedBy: string) {
    const created = await this.exports.insertPending(
      organizationId,
      requestedBy
    );

    if (!created) {
      throw new OrganizationExportInProgressException();
    }

    try {
      await this.queue.enqueueBuild(created.id);
    } catch (error) {
      // A pending export nobody builds would block every retry.
      await this.exports.markFailed(created.id);

      throw error;
    }

    return this.getLatest(organizationId);
  }

  async getLatest(organizationId: string) {
    const latest = await this.exports.findLatest(organizationId);

    return { export: latest ?? null };
  }

  /** A short-lived link to a ready export of the caller's organization. */
  async createDownloadUrl(organizationId: string, exportId: string) {
    const found = await this.exports.findById(organizationId, exportId);

    if (
      !found?.storageKey ||
      found.status !== "ready" ||
      !found.expiresAt ||
      found.expiresAt.getTime() <= Date.now()
    ) {
      throw new OrganizationExportNotFoundException();
    }

    const url = await this.storage.createDownloadUrl(
      found.storageKey,
      DOWNLOAD_LINK_SECONDS,
      { fileName: `roadvant-export-${exportId}.zip` }
    );

    return { url };
  }

  /**
   * Builds a pending export, stores it and emails whoever asked. Does nothing
   * for an export that is no longer pending, so a repeated job is harmless.
   */
  async build(exportId: string) {
    const pending = await this.exports.findPending(exportId);

    if (!pending) {
      return;
    }

    const files = await this.exports.readExportFiles(pending.organizationId);

    const archive = await buildZipArchive(
      files.map((file) => ({
        fileName: file.fileName,
        content: strToU8(toCsv(file.columns, file.rows)),
      }))
    );

    const storageKey = exportObjectKey(pending.organizationId, exportId);
    await this.storage.upload(storageKey, archive, "application/zip");

    const expiresAt = new Date(Date.now() + EXPORT_RETENTION_MS);

    const ready = await this.exports.markReady(exportId, {
      storageKey,
      byteSize: archive.byteLength,
      expiresAt,
    });

    // The organization was erased while the file was built: drop the file.
    if (!ready) {
      await this.storage.deleteMany([storageKey]);

      return;
    }

    await this.notifyReady(exportId);
  }

  /** Called once retries are exhausted, so the owner can ask again. */
  async markFailed(exportId: string) {
    await this.exports.markFailed(exportId);
  }

  /** Deletes expired export files and their rows. */
  async purgeExpired(now: Date) {
    const expired = await this.exports.findExpired(now, EXPIRED_BATCH_SIZE);

    await this.storage.deleteMany(
      expired.flatMap(({ storageKey }) => (storageKey ? [storageKey] : []))
    );

    for (const { id } of expired) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Small, bounded batch.
      await this.exports.deleteById(id);
    }

    return expired.length;
  }

  private async notifyReady(exportId: string) {
    const recipient = await this.exports.findRequesterContact(exportId);

    if (!recipient) {
      return;
    }

    try {
      await sendOrganizationNoticeMail(
        recipient.email,
        `Your ${recipient.organizationName} export is ready`,
        {
          heading: "Your data export is ready",
          paragraphs: [
            `The export of ${recipient.organizationName} you asked for is ready to download from organization settings for the next 7 days.`,
            "It contains your customers, locations, contacts, carriers, drivers, deliveries, stops and accessorials as CSV files.",
          ],
          action: {
            label: "Open organization settings",
            url: new URL(
              "/settings?section=organization",
              env.WEB_APP_URL
            ).toString(),
          },
        }
      );
    } catch (error) {
      // Survived on purpose: the export is ready in settings either way.
      this.logger.warn(
        `Export ${exportId} ready email failed`,
        error instanceof Error ? error.stack : undefined
      );
    }
  }
}
