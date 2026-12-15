import { ClsPluginTransactional } from "@nestjs-cls/transactional";
import { TransactionalAdapterDrizzleOrm } from "@nestjs-cls/transactional-adapter-drizzle-orm";
import { Module } from "@nestjs/common";
import { ClsModule } from "nestjs-cls";

import { CoreDatabaseModule } from "../database/database.module";
import { DATABASE_CONNECTION } from "../database/database.provider";
import type { DatabaseService } from "../database/database.provider";

/**
 * Continuation-local storage, and with it the transactional plugin.
 *
 * A `@Transactional()` method runs its own queries — and those of everything it
 * calls — on one connection, without threading a transaction handle through
 * every signature. Repositories read the handle from
 * `TransactionHost#tx`, which falls back to the pooled connection outside a
 * transaction, so the same method works either way.
 *
 * `global: true` because the transaction host is infrastructure every slice may
 * need, like the database connection itself.
 */
@Module({
  imports: [
    ClsModule.forRoot({
      global: true,
      middleware: {
        mount: true,
        saveReq: true,
      },
      plugins: [
        new ClsPluginTransactional({
          adapter: new TransactionalAdapterDrizzleOrm<DatabaseService>({
            drizzleInstanceToken: DATABASE_CONNECTION,
          }),
          imports: [CoreDatabaseModule],
        }),
      ],
    }),
  ],
})
export class CoreClsModule {}
