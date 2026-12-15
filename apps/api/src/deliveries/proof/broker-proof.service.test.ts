import { beforeEach, describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";

import { ObjectStorage } from "@/core/storage/object-storage";

import { DeliveryNotFoundException } from "../delivery/delivery.exceptions";
import { BrokerProofService } from "./broker-proof.service";
import { ProofRepository } from "./proof.repository";

const ORG_ID = "org-1";
const DELIVERY_ID = "delivery-1";

const stops = [
  { id: "pickup-1", type: "pickup" as const },
  { id: "drop-1", type: "dropoff" as const },
  { id: "drop-final", type: "dropoff" as const },
];

type ProofOverrides = {
  outcome?: "clean" | "damaged" | "short" | "refused";
  receiverName?: string | null;
  note?: string | null;
};

function proof(stopId: string, overrides: ProofOverrides = {}) {
  return {
    stopId,
    outcome: "clean" as const,
    receiverName: null,
    sealNumber: null,
    note: null,
    capturedAt: new Date("2026-11-10T12:00:00Z"),
    ...overrides,
  };
}

function bolPhoto(stopId: string) {
  return {
    id: `${stopId}-bol`,
    stopId,
    kind: "bol_photo" as const,
    byteSize: 1000,
    objectKey: `key/${stopId}`,
    uploadedAt: new Date("2026-11-10T12:00:00Z"),
  };
}

describe(BrokerProofService, () => {
  let repository: ReturnType<typeof mock<ProofRepository>>;
  let storage: ReturnType<typeof mock<ObjectStorage>>;
  let service: BrokerProofService;

  beforeEach(() => {
    repository = mock<ProofRepository>();
    storage = mock<ObjectStorage>();
    repository.findOrganizationDelivery.mockResolvedValue({ id: DELIVERY_ID });
    repository.listCurrentStops.mockResolvedValue(stops);
    repository.listStopProofs.mockResolvedValue([]);
    repository.listUploadedFiles.mockResolvedValue([]);

    storage.createDownloadUrl.mockImplementation((key) =>
      Promise.resolve(`https://storage.test/${key}`)
    );

    service = new BrokerProofService(repository, storage);
  });

  async function missingByStop() {
    const response = await service.getDeliveryProof(ORG_ID, DELIVERY_ID);

    return Object.fromEntries(
      response.stops.map((stop) => [stop.stopId, stop.missingRequirements])
    );
  }

  it("requires a BOL photo at pickups and BOL plus receiver at the final drop-off only", async () => {
    await expect(missingByStop()).resolves.toStrictEqual({
      "pickup-1": ["bol_photo"],
      "drop-1": [],
      "drop-final": ["bol_photo", "receiver_name"],
    });
  });

  it("treats a blank receiver name as missing", async () => {
    repository.listUploadedFiles.mockResolvedValue([bolPhoto("drop-final")]);

    repository.listStopProofs.mockResolvedValue([
      proof("drop-final", { receiverName: "   " }),
    ]);

    await expect(missingByStop()).resolves.toMatchObject({
      "drop-final": ["receiver_name"],
    });
  });

  it("is complete once required photos and receiver are present", async () => {
    repository.listUploadedFiles.mockResolvedValue([
      bolPhoto("pickup-1"),
      bolPhoto("drop-final"),
    ]);

    repository.listStopProofs.mockResolvedValue([
      proof("drop-final", { receiverName: "Dana Receiver" }),
    ]);

    await expect(missingByStop()).resolves.toStrictEqual({
      "pickup-1": [],
      "drop-1": [],
      "drop-final": [],
    });
  });

  it("requires a note for a non-clean outcome at any stop", async () => {
    repository.listStopProofs.mockResolvedValue([
      proof("drop-1", { outcome: "damaged" }),
    ]);

    await expect(missingByStop()).resolves.toMatchObject({
      "drop-1": ["exception_note"],
    });
  });

  it("has no final drop-off when the plan ends with a pickup", async () => {
    repository.listCurrentStops.mockResolvedValue([
      { id: "drop-1", type: "dropoff" },
      { id: "pickup-1", type: "pickup" },
    ]);

    const response = await service.getDeliveryProof(ORG_ID, DELIVERY_ID);

    expect(response.stops.map((stop) => stop.role)).toStrictEqual([
      "other",
      "pickup",
    ]);
  });

  it("signs a download URL for each uploaded file without exposing its key", async () => {
    repository.listUploadedFiles.mockResolvedValue([bolPhoto("pickup-1")]);

    const response = await service.getDeliveryProof(ORG_ID, DELIVERY_ID);

    expect(response.stops[0]?.files).toStrictEqual([
      {
        id: "pickup-1-bol",
        stopId: "pickup-1",
        kind: "bol_photo",
        byteSize: 1000,
        uploadedAt: expect.any(Date),
        url: "https://storage.test/key/pickup-1",
      },
    ]);
  });

  it("hides deliveries outside the organization", async () => {
    repository.findOrganizationDelivery.mockReset();

    await expect(service.getDeliveryProof(ORG_ID, DELIVERY_ID)).rejects.toThrow(
      DeliveryNotFoundException
    );

    expect(repository.listUploadedFiles).not.toHaveBeenCalled();
  });
});
