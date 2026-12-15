import { Global, Module } from "@nestjs/common";

import { ObjectStorage } from "./object-storage";

@Global()
@Module({
  exports: [ObjectStorage],
  providers: [ObjectStorage],
})
export class CoreStorageModule {}
