import { sql } from "drizzle-orm";

import { refreshDwellStatement } from "@/customers/locations/customer-location-dwell.sql";

import { seedCancellationEmails } from "./cancellation-emails";
import { seedCheckIns } from "./check-ins";
import { seedCustomerNotices } from "./customer-notices";
import { seedDocuments } from "./documents";
import { seedMessages } from "./messages";
import { seedNotifications } from "./notifications";
import { seedProofs } from "./proofs";
import type { SeededGraph, SeedStoredObject, SeedTx } from "./seeded-graph";
import { seedTracking } from "./tracking";
import { seedTrackingLinks } from "./tracking-links";
import { seedZones } from "./zones";

export type SeedFeatureSummary = {
  rowCounts: {
    trackingSessions: number;
    trackingPoints: number;
    trackingLinks: number;
    customerNotices: number;
    messages: number;
    messageReads: number;
    checkIns: number;
    proofs: number;
    proofFiles: number;
    lumperCharges: number;
    documents: number;
    cancellationEmails: number;
    notifications: number;
    zones: number;
    zoneVisits: number;
  };
  /** Objects the seeded photo and document rows point at. */
  storedObjects: SeedStoredObject[];
};

/**
 * What happens on a load after it is booked: tracking, chat, proof of
 * delivery, paperwork, give-back emails and the inbox. Runs inside the core seed's
 * transaction, one table group after another on its single connection.
 */
export async function seedDeliveryFeatures(
  tx: SeedTx,
  graph: SeededGraph
): Promise<SeedFeatureSummary> {
  const tracking = await seedTracking(tx, graph);
  // Facility wait times from the seeded stays, as the engine keeps them.
  await tx.execute(refreshDwellStatement(sql`TRUE`));

  const zones = await seedZones(tx, graph, tracking.visits, tracking.trails);

  const trackingLinks = await seedTrackingLinks(tx, graph);
  const customerNotices = await seedCustomerNotices(tx, graph);
  const messages = await seedMessages(tx, graph);
  const checkIns = await seedCheckIns(tx, graph);
  const proofs = await seedProofs(tx, graph);
  const documents = await seedDocuments(tx, graph);
  const cancellationEmails = await seedCancellationEmails(tx, graph);
  const notifications = await seedNotifications(tx, graph);

  return {
    rowCounts: {
      trackingSessions: tracking.sessions,
      trackingPoints: tracking.points,
      trackingLinks,
      customerNotices,
      messages: messages.messages,
      messageReads: messages.reads,
      checkIns,
      proofs: proofs.proofs,
      proofFiles: proofs.files,
      lumperCharges: proofs.lumpers,
      documents: documents.documents,
      cancellationEmails,
      notifications,
      zones: zones.zones,
      zoneVisits: zones.zoneVisits,
    },
    storedObjects: [...proofs.storedObjects, ...documents.storedObjects],
  };
}
