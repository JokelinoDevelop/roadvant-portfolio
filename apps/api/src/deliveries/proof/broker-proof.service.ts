import { Injectable } from "@nestjs/common";
import {
  missingProofRequirements,
  proofStopRole,
} from "@roadvant/shared/proof-of-delivery";

import { ObjectStorage } from "@/core/storage/object-storage";

import { DeliveryNotFoundException } from "../delivery/delivery.exceptions";
import { ProofRepository } from "./proof.repository";

/** Long enough to open a lightbox; the web app refetches well before expiry. */
export const PROOF_DOWNLOAD_URL_TTL_SECONDS = 15 * 60;

/**
 * Broker reads of a delivery's proof of delivery. Callers have already proven
 * `delivery:read` in the active organization; the delivery is additionally
 * looked up within that organization, so an id alone never discloses proof.
 */
@Injectable()
export class BrokerProofService {
  constructor(
    private readonly proofRepository: ProofRepository,
    private readonly storage: ObjectStorage
  ) {}

  /**
   * Each current stop's proof, uploaded files with short-lived download URLs,
   * and what its proof still lacks under the shared requirement rules.
   */
  async getDeliveryProof(organizationId: string, deliveryId: string) {
    const delivery = await this.proofRepository.findOrganizationDelivery(
      organizationId,
      deliveryId
    );

    if (!delivery) {
      throw new DeliveryNotFoundException();
    }

    const [stops, proofs, files] = await Promise.all([
      this.proofRepository.listCurrentStops(deliveryId),
      this.proofRepository.listStopProofs(deliveryId),
      this.proofRepository.listUploadedFiles(deliveryId),
    ]);

    const urlsExpireAt = new Date(
      Date.now() + PROOF_DOWNLOAD_URL_TTL_SECONDS * 1000
    );

    const filesWithUrls = await Promise.all(
      files.map(async ({ objectKey, ...file }) => ({
        ...file,
        url: await this.storage.createDownloadUrl(
          objectKey,
          PROOF_DOWNLOAD_URL_TTL_SECONDS
        ),
      }))
    );

    return {
      urlsExpireAt,
      stops: stops.map((stop) => {
        const proof = proofs.find((candidate) => candidate.stopId === stop.id);

        const stopFiles = filesWithUrls.filter(
          (file) => file.stopId === stop.id
        );

        const role = proofStopRole(stops, stop.id);

        return {
          stopId: stop.id,
          role,
          missingRequirements: missingProofRequirements(role, {
            hasBolPhoto: stopFiles.some((file) => file.kind === "bol_photo"),
            receiverName: proof?.receiverName ?? null,
            outcome: proof?.outcome ?? null,
            note: proof?.note ?? null,
          }),
          proof: proof ?? null,
          files: stopFiles,
        };
      }),
    };
  }
}
