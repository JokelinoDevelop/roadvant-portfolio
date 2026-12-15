import { Global, Module } from "@nestjs/common";

import { RedisLifecycle } from "./redis.lifecycle";
import { RedisProvider } from "./redis.provider";

@Global()
@Module({
  exports: [RedisProvider],
  providers: [RedisLifecycle, RedisProvider],
})
export class CoreRedisModule {}
