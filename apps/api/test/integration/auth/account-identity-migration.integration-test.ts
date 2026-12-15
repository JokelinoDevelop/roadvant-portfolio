import { readFile } from "node:fs/promises";

import { Client } from "pg";

import { env } from "@/env";

const migration = new URL(
  "../../../drizzle/20261214141316_provider_account_identity/migration.sql",
  import.meta.url
);

it("preserves legacy issuers and enforces account uniqueness within each provider", async () => {
  const client = new Client({ connectionString: env.POSTGRES_URL });
  await client.connect();

  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL search_path TO pg_temp");

    await client.query(`
      CREATE TEMP TABLE accounts (
        provider_id text NOT NULL, account_id text NOT NULL, issuer text NOT NULL
      );
      CREATE UNIQUE INDEX "accounts_issuer_accountId_uidx" ON accounts (issuer, account_id);
      INSERT INTO accounts VALUES ('google', '123', 'legacy');
    `);

    await client.query(await readFile(migration, "utf-8"));

    await client.query(
      "INSERT INTO accounts (provider_id, account_id) VALUES ('microsoft', '123')"
    );

    const accounts = await client.query(
      "SELECT provider_id, issuer FROM accounts ORDER BY provider_id"
    );

    expect(accounts.rows).toEqual([
      { provider_id: "google", issuer: "legacy" },
      { provider_id: "microsoft", issuer: null },
    ]);

    await expect(
      client.query(
        "INSERT INTO accounts (provider_id, account_id) VALUES ('google', '123')"
      )
    ).rejects.toMatchObject({
      code: "23505",
      constraint: "accounts_providerId_accountId_uidx",
    });
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
});
