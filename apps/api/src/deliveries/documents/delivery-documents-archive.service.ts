import { Injectable } from "@nestjs/common";
import type { ProofFileKind } from "@roadvant/shared/proof-of-delivery";

import {
  attachmentContentDisposition,
  ObjectStorage,
} from "@/core/storage/object-storage";

import { DeliveryNotFoundException } from "../delivery/delivery.exceptions";
import {
  safeFileName,
  streamZipArchive,
  uniquePaths,
} from "./archive/document-archive";
import { DeliveryDocumentsArchiveEmptyException } from "./delivery-documents.exceptions";
import { DeliveryDocumentsRepository } from "./delivery-documents.repository";

const PROOF_FILE_NAMES: Record<ProofFileKind, string> = {
  bol_photo: "Bill of lading",
  cargo_photo: "Cargo",
  signature: "Signature",
  exception_photo: "Exception",
  lumper_receipt: "Lumper receipt",
};

/**
 * One ZIP with everything on a delivery's paper trail: the broker's uploaded
 * documents under `documents/`, and the driver's proof photos under
 * `proof/<stop>/`. Read access is enough, as for opening a single document.
 */
@Injectable()
export class DeliveryDocumentsArchiveService {
  constructor(
    private readonly documents: DeliveryDocumentsRepository,
    private readonly storage: ObjectStorage
  ) {}

  async open(organizationId: string, deliveryId: string) {
    const files = await this.documents.listArchiveFiles(
      organizationId,
      deliveryId
    );

    if (!files) {
      throw new DeliveryNotFoundException();
    }

    const sources = [
      ...files.documents.map((document) => ({
        path: `documents/${safeFileName(document.displayName, "document")}`,
        key: document.storageKey,
      })),
      ...files.proofFiles.map((file) => {
        const stop = `Stop ${file.stopPosition + 1}${file.stopName ? ` - ${file.stopName}` : ""}`;

        return {
          path: `proof/${safeFileName(stop, "stop")}/${PROOF_FILE_NAMES[file.kind]}.jpg`,
          key: file.objectKey,
        };
      }),
    ];

    if (sources.length === 0) {
      throw new DeliveryDocumentsArchiveEmptyException();
    }

    const paths = uniquePaths(sources.map((source) => source.path));

    return {
      contentDisposition: attachmentContentDisposition(
        `${safeFileName(files.loadNumber, "delivery")} documents.zip`
      ),
      stream: streamZipArchive(
        sources.map((source, index) => ({
          path: paths[index] ?? source.path,
          open: () => this.storage.read(source.key),
        }))
      ),
    };
  }
}
