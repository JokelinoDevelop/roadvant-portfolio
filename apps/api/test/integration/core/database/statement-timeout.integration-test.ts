import { TransactionHost } from "@nestjs-cls/transactional";
import type { TestingModule } from "@nestjs/testing";
import { sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  StatementTimeoutOutsideTransactionError,
  withStatementTimeout,
} from "@/core/database/statement-timeout";

import { createRepositoryTestModule } from "../../helpers/database-harness";

/** PostgreSQL's `query_canceled`, raised when `statement_timeout` fires. */
const QUERY_CANCELED = "57014";

// The suites configure POSTGRES_STATEMENT_TIMEOUT_MS=3000 (test/global-setup.ts).
const sleepPastTimeout = sql`select pg_sleep(3.5)`;

describe("statement timeout (integration)", () => {
  let moduleRef: TestingModule;
  let txHost: TransactionHost<DrizzleTransactionAdapter>;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([]);
    txHost = moduleRef.get(TransactionHost);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it("cancels a statement that runs past the pool's timeout", async () => {
    await expect(txHost.tx.execute(sleepPastTimeout)).rejects.toMatchObject({
      cause: { code: QUERY_CANCELED },
    });
  });

  it("lets a transaction that lifted the timeout run longer, then restores it", async () => {
    await txHost.withTransaction(async () => {
      await withStatementTimeout(txHost, 10_000);
      await txHost.tx.execute(sleepPastTimeout);
    });

    // The connection went back to the pool with the default timeout.
    const setting = await txHost.tx.execute<{ statement_timeout: string }>(
      sql`show statement_timeout`
    );

    expect(setting.rows[0]?.statement_timeout).toBe("3s");
  });

  it("refuses to lift the timeout outside a transaction, where it would do nothing", async () => {
    await expect(withStatementTimeout(txHost, 10_000)).rejects.toBeInstanceOf(
      StatementTimeoutOutsideTransactionError
    );
  });
});
