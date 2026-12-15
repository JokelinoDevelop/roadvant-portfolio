// oxlint-disable eslint/no-await-in-loop -- Apply migration statements in order on the same isolated connection.
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { Client } from "pg";

import { env } from "@/env";

const originalMigration = "20261029230412_concerned_nekra";

const migrationsRoot = fileURLToPath(
  new URL("../../../../drizzle/", import.meta.url)
);

describe("cancellation email table rename", () => {
  it("preserves pending emails and their uniqueness and recipient constraints", async () => {
    const client = new Client({ connectionString: env.POSTGRES_URL });
    const schemaName = `migration_${randomUUID().replaceAll("-", "")}`;
    const requestId = randomUUID();
    const recipientId = randomUUID();
    const createdAt = new Date("2026-10-29T12:00:00.000Z");
    await client.connect();

    try {
      await client.query(`CREATE SCHEMA "${schemaName}"`);
      await client.query(`SET search_path TO "${schemaName}"`);
      await client.query("CREATE TABLE users (id uuid PRIMARY KEY)");
      await client.query("CREATE TABLE driver_requests (id uuid PRIMARY KEY)");
      await client.query("INSERT INTO users VALUES ($1)", [recipientId]);

      await client.query("INSERT INTO driver_requests VALUES ($1)", [
        requestId,
      ]);

      const directories = [
        originalMigration,
        "20261030103537_steady_gunslinger",
        "20261030111734_marvelous_switch",
      ];

      for (const directory of directories) {
        const migration = await readFile(
          `${migrationsRoot}${directory}/migration.sql`,
          "utf-8"
        );

        for (const statement of migration
          .split("--> statement-breakpoint")
          .filter((part) => part.trim())) {
          await client.query(statement);
        }

        if (directory === originalMigration) {
          await client.query(
            "INSERT INTO driver_cancellation_email_intents VALUES ($1, $2, $3)",
            [requestId, recipientId, createdAt]
          );
        }
      }

      const emails = await client.query(
        "SELECT * FROM driver_cancellation_emails"
      );

      expect(emails.rows).toMatchObject([
        {
          request_id: requestId,
          recipient_id: recipientId,
          created_at: createdAt,
          status: "queued",
          attempt_count: 0,
          claim_expires_at: null,
          sent_at: null,
        },
      ]);

      await expect(
        client.query(
          "INSERT INTO driver_cancellation_emails (request_id, recipient_id, created_at) VALUES ($1, $2, $3)",
          [requestId, recipientId, createdAt]
        )
      ).rejects.toMatchObject({ code: "23505" });

      await expect(
        client.query("UPDATE driver_cancellation_emails SET attempt_count = 4")
      ).rejects.toMatchObject({ code: "23514" });

      await expect(
        client.query("DELETE FROM users WHERE id = $1", [recipientId])
      ).rejects.toMatchObject({ code: "23503" });

      await expect(
        client.query("DELETE FROM driver_requests WHERE id = $1", [requestId])
      ).rejects.toMatchObject({ code: "23503" });
    } finally {
      await client.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
      await client.end();
    }
  });
});
