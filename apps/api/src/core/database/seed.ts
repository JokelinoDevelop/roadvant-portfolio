import { reset } from "drizzle-seed";

import { env } from "@/env";

import { cliDatabase as db } from "./cli-database";
import * as schema from "./schemas/index";
import { createSeedActors } from "./seed/actors";
import type { SeedActors } from "./seed/actors";
import { assertSeedAllowed } from "./seed/config";
import { seedDeliveries } from "./seed/graph";
import type { SeedDeliverySummary } from "./seed/graph";
import { uploadSeedObjects } from "./seed/storage";
import { SEED_TRACKING_LINK_TOKEN } from "./seed/tracking-links";

function logSeedSummary(actors: SeedActors, deliveries: SeedDeliverySummary) {
  const { rowCounts } = deliveries;

  const counts = {
    ...actors.rowCounts,
    fleetDrivers: rowCounts.fleetDrivers,
    customers: rowCounts.customers,
    teams: rowCounts.teams,
    customerContacts: rowCounts.customerContacts,
    customerLocations: rowCounts.customerLocations,
    carriers: rowCounts.carriers,
    carrierDrivers: rowCounts.carrierDrivers,
    rosterDrivers: rowCounts.rosterDrivers,
    deliveries: rowCounts.deliveries,
    stops: rowCounts.stops,
    requests: rowCounts.requests,
    dispatches: rowCounts.dispatches,
    milestones: rowCounts.milestones,
    activityEvents: rowCounts.activityEvents,
    accessorials: rowCounts.accessorials,
    lumperCharges: rowCounts.lumperCharges,
    trackingSessions: rowCounts.trackingSessions,
    trackingPoints: rowCounts.trackingPoints,
    trackingLinks: rowCounts.trackingLinks,
    customerNotices: rowCounts.customerNotices,
    messages: rowCounts.messages,
    messageReads: rowCounts.messageReads,
    proofs: rowCounts.proofs,
    proofFiles: rowCounts.proofFiles,
    documents: rowCounts.documents,
    cancellationEmails: rowCounts.cancellationEmails,
    notifications: rowCounts.notifications,
  };

  console.log(
    `Rows: ${Object.entries(counts)
      .map(([table, total]) => `${table}=${total}`)
      .join(", ")}`
  );

  console.log(
    `Seed login emails: ${[
      actors.admin.email,
      actors.broker.email,
      actors.manager.email,
      actors.dispatcher.email,
      actors.accounting.email,
      actors.driver.email,
      actors.secondDriver.email,
      actors.unverifiedDriver.email,
      actors.emptyDriver.email,
    ].join(", ")}`
  );

  console.log(
    "Driver scenarios: Daniel Carter 23 requests / 6 active / 23 history; Maya Patel 2 requests / 1 active / 1 history; Lucas Morgan unverified (1 pending hidden / 1 active / 1 history); Emma Brooks empty."
  );

  console.log(
    "Scenario guide: docs/seed-data.md. Seed accounts use SEED_DEMO_PASSWORD; admin uses its configured credential."
  );

  console.log(
    `Organizations: ${Object.values(actors.organizationSlugs)
      .toSorted()
      .join(", ")}`
  );

  console.log(
    `Live tracking link for CRF-10484: ${new URL(`/t/${SEED_TRACKING_LINK_TOKEN}`, env.WEB_APP_URL).toString()}`
  );

  console.log(
    "Busy day: Cedar Ridge Freight trucks report now on CRF-10601 to CRF-10618. Run pnpm db:seed:refresh to bring this seed up to the current time later."
  );

  console.log(
    `Scenario loads: primary ${deliveries.loadNumbers.primary
      .slice(0, 6)
      .join(", ")}; secondary ${deliveries.loadNumbers.secondary[0]}`
  );
}

/**
 * The database is complete without storage, so an unreachable bucket only
 * warns: the seeded photos and documents then fail to open until a reseed.
 */
async function uploadPlaceholderFiles(deliveries: SeedDeliverySummary) {
  console.log(
    `Uploading ${deliveries.storedObjects.length} placeholder files to object storage...`
  );

  try {
    await uploadSeedObjects(deliveries.storedObjects);
  } catch (error) {
    const reason =
      error instanceof Error
        ? `${error.name}: ${error.message}`
        : String(error);

    console.warn(
      `WARNING: Could not upload placeholder files to object storage (${reason}). Seeded photos and documents will not open. Start object storage (pnpm dev starts it) and rerun pnpm db:seed.`
    );
  }
}

async function main() {
  const demoPassword = assertSeedAllowed({
    demoPassword: env.SEED_DEMO_PASSWORD,
    nodeEnv: env.NODE_ENV,
    postgresSeeding: env.POSTGRES_SEEDING,
  });

  let resetStarted = false;

  try {
    console.log("Resetting database...");
    resetStarted = true;
    await reset(db, schema);

    console.log("Seeding database...");
    const now = new Date();
    const actors = await createSeedActors(now, demoPassword);
    const deliveries = await seedDeliveries(actors, now);
    logSeedSummary(actors, deliveries);
    await uploadPlaceholderFiles(deliveries);
    console.log("Seeding complete! Sign in again to get a new session.");
  } catch (error) {
    if (resetStarted) {
      console.error(
        "Seed failed after reset started; database may contain incomplete demo data. Fix the error and rerun pnpm db:seed."
      );
    }

    throw error;
  }
}

async function runCli() {
  try {
    await main();
  } catch (error) {
    process.exitCode = 1;
    console.error("Database seed failed:", error);
  } finally {
    try {
      await db.$client.end();
    } catch (cleanupError) {
      process.exitCode = 1;
      console.error("Could not close the database client:", cleanupError);
    }
  }
}

void runCli();
