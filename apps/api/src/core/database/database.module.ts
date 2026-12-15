import { Global, Module } from "@nestjs/common";

import { DatabaseLifecycle } from "./database.lifecycle";
import { DatabaseProvider } from "./database.provider";
import { PostgisRequirement } from "./postgis-requirement";

@Global()
@Module({
  exports: [DatabaseProvider],
  providers: [DatabaseProvider, DatabaseLifecycle, PostgisRequirement],
})
export class CoreDatabaseModule {}
