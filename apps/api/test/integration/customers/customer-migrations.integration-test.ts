// oxlint-disable eslint/no-await-in-loop -- Apply migration statements in their declared order on one connection.
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { Client } from "pg";

import { env } from "@/env";

describe("development customer migrations", () => {
  it("preserves customers and deliveries when removing customer codes", async () => {
    const client = new Client({ connectionString: env.POSTGRES_URL });
    await client.connect();
    const schemaName = `migration_${randomUUID().replaceAll("-", "")}`;

    const migrationsRoot = fileURLToPath(
      new URL("../../../drizzle/", import.meta.url)
    );

    async function apply(directories: string[]) {
      for (const directory of directories) {
        const sql = await readFile(
          `${migrationsRoot}${directory}/migration.sql`,
          "utf-8"
        );

        for (const statement of sql
          .split("--> statement-breakpoint")
          .filter((part) => part.trim())) {
          await client.query(statement);
        }
      }
    }

    try {
      await client.query(`CREATE SCHEMA "${schemaName}"`);
      // PostGIS types live in public, where the extension is installed.
      await client.query(`SET search_path TO "${schemaName}", public`);
      const entries = await readdir(migrationsRoot);

      const directories = entries
        .filter((name) => /^\d/u.test(name))
        .toSorted();

      const previous = directories.filter((name) => name < "20261007");

      const customerMigrations = directories.filter(
        (name) => name >= "20261007"
      );

      await apply(previous);
      const actorId = randomUUID();
      const organizationId = randomUUID();
      const deliveryId = randomUUID();
      const stopId = randomUUID();
      const requestId = randomUUID();

      await client.query(
        "INSERT INTO users (id, name, email) VALUES ($1, $2, $3)",
        [actorId, "Migration actor", "migration@test.local"]
      );

      await client.query(
        "INSERT INTO organizations (id, name, slug) VALUES ($1, $2, $3)",
        [organizationId, "Preserved organization", "preserved"]
      );

      await client.query(
        "INSERT INTO sessions (user_id, token, expires_at, updated_at) VALUES ($1, $2, now() + interval '1 day', now())",
        [actorId, "preserved-session"]
      );

      await client.query(
        "INSERT INTO accounts (user_id, account_id, provider_id, issuer, updated_at) VALUES ($1::uuid, $1::text, $2, $2, now())",
        [actorId, "credential"]
      );

      await client.query(
        "INSERT INTO members (user_id, organization_id, role) VALUES ($1, $2, $3)",
        [actorId, organizationId, "owner"]
      );

      await client.query(
        "INSERT INTO deliveries (id, organization_id, created_by, load_number) VALUES ($1, $2, $3, $4)",
        [deliveryId, organizationId, actorId, "OLD"]
      );

      await client.query(
        "INSERT INTO delivery_stops (id, delivery_id, position, type, time_zone) VALUES ($1, $2, 0, $3, $4)",
        [stopId, deliveryId, "pickup", "UTC"]
      );

      await client.query(
        "INSERT INTO driver_requests (id, delivery_id, email, sender_id) VALUES ($1, $2, $3, $4)",
        [requestId, deliveryId, "driver@test.local", actorId]
      );

      await client.query(
        "INSERT INTO request_email_dispatches (request_id) VALUES ($1)",
        [requestId]
      );

      await client.query(
        "INSERT INTO stop_milestone_history (stop_id, milestone, actor_id) VALUES ($1, $2, $3)",
        [stopId, "arrival", actorId]
      );

      await client.query(
        "INSERT INTO delivery_activity_events (id, delivery_id, occurred_at, details) VALUES ($1, $2, now(), $3)",
        ["old-event", deliveryId, JSON.stringify({ kind: "stop_milestone" })]
      );

      const codeRemovalMigrations = customerMigrations.filter(
        (name) => name >= "20261016"
      );

      await apply(customerMigrations.filter((name) => name < "20261016"));

      for (const table of [
        "deliveries",
        "delivery_stops",
        "driver_requests",
        "request_email_dispatches",
        "stop_milestone_history",
        "delivery_activity_events",
      ]) {
        const result = await client.query(
          `SELECT count(*)::int AS count FROM "${table}"`
        );

        expect(result.rows[0].count).toBe(0);
      }

      for (const table of [
        "users",
        "organizations",
        "sessions",
        "accounts",
        "members",
      ]) {
        const result = await client.query(
          `SELECT count(*)::int AS count FROM "${table}"`
        );

        expect(result.rows[0].count).toBe(1);
      }

      const customerId = randomUUID();

      await client.query(
        "INSERT INTO customers (id, organization_id, created_by, code, name) VALUES ($1, $2, $3, $4, $5)",
        [
          customerId,
          organizationId,
          actorId,
          "CUST-000001",
          "Migration customer",
        ]
      );

      await expect(
        client.query(
          "INSERT INTO deliveries (organization_id, created_by, load_number) VALUES ($1, $2, $3)",
          [organizationId, actorId, "NULL"]
        )
      ).rejects.toMatchObject({ code: "23502" });

      await client.query(
        "INSERT INTO customer_code_counters (organization_id, last_number) VALUES ($1, 1)",
        [organizationId]
      );

      const otherOrganizationId = randomUUID();

      await client.query(
        "INSERT INTO organizations (id, name, slug) VALUES ($1, $2, $3)",
        [otherOrganizationId, "Other organization", "other"]
      );

      await expect(
        client.query(
          "INSERT INTO deliveries (organization_id, created_by, load_number, customer_id) VALUES ($1, $2, $3, $4)",
          [otherOrganizationId, actorId, "FOREIGN", customerId]
        )
      ).rejects.toMatchObject({ code: "23503" });

      await client.query(
        "INSERT INTO deliveries (organization_id, created_by, load_number, customer_id) VALUES ($1, $2, $3, $4)",
        [organizationId, actorId, "NEW", customerId]
      );

      await expect(
        client.query("DELETE FROM customers WHERE id = $1", [customerId])
      ).rejects.toMatchObject({ code: "23503" });

      await apply(codeRemovalMigrations);

      const preservedCustomer = await client.query(
        "SELECT * FROM customers WHERE id = $1",
        [customerId]
      );

      expect(preservedCustomer.rows[0]).toMatchObject({
        id: customerId,
        name: "Migration customer",
      });

      expect(preservedCustomer.rows[0]).not.toHaveProperty("code");

      const preservedDelivery = await client.query(
        "SELECT customer_id FROM deliveries WHERE load_number = 'NEW'"
      );

      expect(preservedDelivery.rows).toEqual([{ customer_id: customerId }]);

      const removedCounter = await client.query(
        "SELECT to_regclass('customer_code_counters') AS table_name"
      );

      expect(removedCounter.rows[0].table_name).toBeNull();

      await client.query("DELETE FROM organizations WHERE id = $1", [
        organizationId,
      ]);

      for (const table of ["deliveries", "customers"]) {
        const remaining = await client.query(
          `SELECT count(*)::int AS count FROM "${table}"`
        );

        expect(remaining.rows[0].count).toBe(0);
      }

      const preservedActor = await client.query(
        "SELECT id FROM users WHERE id = $1",
        [actorId]
      );

      expect(preservedActor.rows).toHaveLength(1);
    } finally {
      await client.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
      await client.end();
    }
  });
});
