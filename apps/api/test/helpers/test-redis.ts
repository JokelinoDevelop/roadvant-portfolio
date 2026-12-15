import { createRedis } from "@/core/redis/redis.provider";

/** The tests' own Redis connection, separate from the app's. */
export const redis = createRedis();
