import { Inject, Provider } from "@nestjs/common";
import { Redis } from "ioredis";

import { env } from "@/env";

/**
 * Opens a Redis connection. The app gets one through `RedisProvider` (inject
 * it with `@InjectRedis()`), closed by `RedisLifecycle` at shutdown.
 */
export function createRedis() {
  return new Redis({
    host: env.REDIS_HOST,
    lazyConnect: false,
    password: env.REDIS_PASSWORD,
    port: env.REDIS_PORT,
  });
}

export const REDIS_CONNECTION = Symbol("REDIS_CONNECTION");

export const RedisProvider = {
  provide: REDIS_CONNECTION,
  useFactory: createRedis,
} satisfies Provider;

export const InjectRedis = () => Inject(REDIS_CONNECTION);

export type RedisService = ReturnType<typeof createRedis>;
