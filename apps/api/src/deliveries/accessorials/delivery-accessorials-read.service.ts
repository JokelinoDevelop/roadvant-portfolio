import { Injectable } from "@nestjs/common";

import type { DeliveryAccessorial } from "@/core/database/schemas";
import { ObjectStorage } from "@/core/storage/object-storage";

import { DeliveryNotFoundException } from "../delivery/delivery.exceptions";
import { PROOF_DOWNLOAD_URL_TTL_SECONDS } from "../proof/broker-proof.service";
import { AccessorialsRepository } from "./accessorials.repository";
import {
  calculateDetention,
  resolveDetentionRules,
} from "./detention/detention-calculation";
import type { DetentionRules } from "./detention/detention-calculation";
import { presenceEvidence } from "./detention/presence-evidence";
import type { PresenceVisit } from "./detention/presence-evidence";
import type { DeliveryAccessorialsResponseInput } from "./dto/accessorial-read.dto";
import { AccessorialSettingsRepository } from "./settings/accessorial-settings.repository";

type CurrentStop = Awaited<
  ReturnType<AccessorialsRepository["listCurrentStops"]>
>[number];

/**
 * The broker's accessorials review: each charge with its evidence (the
 * recorded times and who recorded them, the geofence visit proving presence,
 * the receipt) and each stop's wait under the current rules. Callers have
 * proven `delivery:read` in the active organization; the delivery lookup is
 * constrained to it.
 */
@Injectable()
export class DeliveryAccessorialsReadService {
  constructor(
    private readonly accessorials: AccessorialsRepository,
    private readonly settings: AccessorialSettingsRepository,
    private readonly storage: ObjectStorage
  ) {}

  /**
   * `canViewCarrierPay` is the caller's `rate:read`: without it,
   * detention owed to the carrier (rows, totals, terms) is left out, as
   * carrier rate and margin are on delivery reads.
   */
  async getDeliveryAccessorials(
    organizationId: string,
    deliveryId: string,
    canViewCarrierPay: boolean
  ): Promise<DeliveryAccessorialsResponseInput> {
    const delivery = await this.accessorials.findDelivery(
      organizationId,
      deliveryId
    );

    if (!delivery) {
      throw new DeliveryNotFoundException();
    }

    const [defaults, customerOverride, loadCarrierName, stops, rows, visits] =
      await Promise.all([
        this.settings.find(organizationId),
        this.accessorials.findCustomerOverride(
          organizationId,
          delivery.customerId
        ),
        delivery.carrierId
          ? this.accessorials.findCarrierName(
              organizationId,
              delivery.carrierId
            )
          : null,
        this.accessorials.listCurrentStops(deliveryId),
        this.accessorials.listForDelivery(deliveryId),
        this.accessorials.listConfirmedVisits(deliveryId),
      ]);

    const currentRules = resolveDetentionRules(defaults, customerOverride);

    const urlsExpireAt = new Date(
      Date.now() + PROOF_DOWNLOAD_URL_TTL_SECONDS * 1000
    );

    const visibleRows = canViewCarrierPay
      ? rows
      : rows.filter(({ accessorial }) => accessorial.party === "receivable");

    const accessorials = await Promise.all(
      visibleRows.map(
        async ({
          accessorial,
          decidedByName,
          carrierName,
          receiptObjectKey,
        }) => ({
          ...accessorial,
          decidedByName,
          carrierName,
          receiptUrl: receiptObjectKey
            ? await this.storage.createDownloadUrl(
                receiptObjectKey,
                PROOF_DOWNLOAD_URL_TTL_SECONDS
              )
            : null,
        })
      )
    );

    return {
      currentRules,
      carrier:
        canViewCarrierPay && delivery.carrierId && loadCarrierName
          ? {
              id: delivery.carrierId,
              name: loadCarrierName,
              detentionFreeMinutes: delivery.carrierDetentionFreeMinutes,
              detentionRateCents: delivery.carrierDetentionRateCents,
            }
          : null,
      stops: stops.map((stop) =>
        stopEvidence(
          stop,
          currentRules,
          visits.filter((visit) => visit.stopId === stop.id)
        )
      ),
      accessorials,
      totals: {
        receivable: totalsByCurrency(
          accessorials.filter(({ party }) => party === "receivable")
        ),
        payable: totalsByCurrency(
          accessorials.filter(({ party }) => party === "payable")
        ),
      },
      urlsExpireAt,
    };
  }
}

function stopEvidence(
  stop: CurrentStop,
  rules: DetentionRules,
  visits: PresenceVisit[]
) {
  const calculation = calculateDetention(stop, rules);

  return {
    stopId: stop.id,
    position: stop.position,
    type: stop.type,
    locationName: stop.locationName,
    city: stop.city,
    timeZone: stop.timeZone,
    appointmentStart: stop.appointmentStart,
    appointmentEnd: stop.appointmentEnd,
    arrivedAt: stop.arrivedAt,
    departedAt: stop.departedAt,
    arrivalSource: stop.arrivalSource,
    departureSource: stop.departureSource,
    coordinates:
      stop.latitude === null || stop.longitude === null
        ? null
        : { latitude: stop.latitude, longitude: stop.longitude },
    arrivalArea: stop.arrivalArea,
    wait: calculation.known
      ? {
          waitMinutes: calculation.waitMinutes,
          freeMinutes: rules.freeMinutes,
          billableMinutes: calculation.billableMinutes,
        }
      : null,
    presence: presenceEvidence(stop, visits),
  };
}

function totalsByCurrency(
  accessorials: Pick<
    DeliveryAccessorial,
    "status" | "currency" | "amountCents"
  >[]
) {
  const totals = new Map<string, number>();

  for (const { status, currency, amountCents } of accessorials) {
    if (status !== "waived") {
      totals.set(currency, (totals.get(currency) ?? 0) + amountCents);
    }
  }

  return [...totals].map(([currency, amountCents]) => ({
    currency,
    amountCents,
  }));
}
