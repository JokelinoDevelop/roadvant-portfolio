import { eq } from "drizzle-orm";

import { offsetByHours } from "@/common/utils/date";
import {
  deliveryActivityEvents,
  deliveryTrackingLinks,
  organizations,
  trackingLinkApproachEmails,
} from "@/core/database/schemas";
import type {
  DeliveryActivityEventInsert,
  DeliveryTrackingLink,
} from "@/core/database/schemas";
import type { ActivityDetails } from "@/deliveries/activity/activity.schema";
import { trackingLinkActivityId } from "@/deliveries/tracking-links/tracking-link-activity";
import {
  generateTrackingLinkToken,
  hashTrackingLinkToken,
} from "@/deliveries/tracking-links/tracking-link-token";

import { graphLookups, offsetByMinutes } from "./seeded-graph";
import type { SeededGraph, SeedTenant, SeedTx } from "./seeded-graph";

/**
 * A fixed, well-formed token for the live demo link, so the public page for
 * CRF-10484 has a stable URL across reseeds. Fictional data only.
 */
export const SEED_TRACKING_LINK_TOKEN =
  "seedDemoLiveTrackingCRF10484ReceiverDock000";

type LinkSpec = {
  tenant: SeedTenant;
  loadNumber: string;
  label: string | null;
  createdHours: number;
  /** The demo link uses the fixed token; the rest get unguessable ones. */
  token?: string;
  emailedTo?: string;
  revokedHours?: number;
  views?: { count: number; lastHours: number };
};

const LINK_SPECS: LinkSpec[] = [
  {
    tenant: "primary",
    loadNumber: "CRF-10484",
    label: "Receiver dock — Lakeshore Paper",
    createdHours: -2,
    token: SEED_TRACKING_LINK_TOKEN,
    emailedTo: "victor.alvarez@hearthland-retail.test",
    views: { count: 7, lastHours: -0.3 },
  },
  {
    tenant: "primary",
    loadNumber: "CRF-10484",
    label: "Sent to the wrong address",
    createdHours: -3,
    revokedHours: -2.5,
  },
  // Completed hours ago; the link keeps working for the retention window.
  {
    tenant: "primary",
    loadNumber: "CRF-10485",
    label: "Hearthland accounts payable",
    createdHours: -8,
    views: { count: 2, lastHours: -0.5 },
  },
];

function linkActivity(
  link: DeliveryTrackingLink,
  action: "created" | "emailed" | "revoked",
  occurredAt: Date,
  email: string | null
): DeliveryActivityEventInsert {
  return {
    id: trackingLinkActivityId(link.id, action),
    deliveryId: link.deliveryId,
    actorId: link.createdBy,
    occurredAt,
    details: {
      kind: "tracking_link",
      linkId: link.id,
      label: link.label,
      email,
      action,
    } satisfies ActivityDetails,
  };
}

/** Public share links for live loads: one in use, one revoked, one on a finished load. */
/**
 * The receiver on the live load was told the truck is about 30 minutes out
 * (the organization emails shippers on approach).
 */
async function seedApproachEmail(
  tx: SeedTx,
  graph: SeededGraph,
  links: { id: string; deliveryId: string; recipientEmail: string | null }[]
) {
  const { deliveryByLoad, stopsOf } = graphLookups(graph);
  const live = deliveryByLoad("primary", "CRF-10484");
  const dropoff = stopsOf(live.id).at(-1);

  const emailed = links.find(
    (link) => link.deliveryId === live.id && link.recipientEmail !== null
  );

  if (!(dropoff && emailed)) {
    throw new Error("The live load lost its emailed link or drop-off");
  }

  await tx.insert(trackingLinkApproachEmails).values({
    linkId: emailed.id,
    stopId: dropoff.id,
    status: "sent",
    attempts: 1,
    createdAt: offsetByMinutes(graph.now, -12),
    completedAt: offsetByMinutes(graph.now, -12),
  });

  await tx
    .update(organizations)
    .set({ approachEmailsEnabled: true })
    .where(eq(organizations.id, live.organizationId));
}

export async function seedTrackingLinks(tx: SeedTx, graph: SeededGraph) {
  const { deliveryByLoad } = graphLookups(graph);
  const { now } = graph;

  const links = await tx
    .insert(deliveryTrackingLinks)
    .values(
      LINK_SPECS.map((spec) => {
        const delivery = deliveryByLoad(spec.tenant, spec.loadNumber);

        return {
          organizationId: delivery.organizationId,
          deliveryId: delivery.id,
          label: spec.label,
          tokenHash: hashTrackingLinkToken(
            spec.token ?? generateTrackingLinkToken()
          ),
          createdBy: graph.actors.broker.id,
          createdAt: offsetByHours(now, spec.createdHours),
          revokedAt:
            spec.revokedHours === undefined
              ? null
              : offsetByHours(now, spec.revokedHours),
          recipientEmail: spec.emailedTo ?? null,
          viewCount: spec.views?.count ?? 0,
          lastViewedAt: spec.views
            ? offsetByHours(now, spec.views.lastHours)
            : null,
        };
      })
    )
    .returning();

  const events = links.flatMap((link, index) => {
    const spec = LINK_SPECS[index];

    if (!spec) {
      throw new Error(`Seeded tracking link ${link.id} lost its fixture`);
    }

    return [
      linkActivity(link, "created", link.createdAt, null),
      ...(spec.emailedTo
        ? [
            linkActivity(
              link,
              "emailed",
              offsetByMinutes(link.createdAt, 1),
              spec.emailedTo
            ),
          ]
        : []),
      ...(link.revokedAt
        ? [linkActivity(link, "revoked", link.revokedAt, null)]
        : []),
    ];
  });

  await tx.insert(deliveryActivityEvents).values(events);
  await seedApproachEmail(tx, graph, links);

  return links.length;
}
