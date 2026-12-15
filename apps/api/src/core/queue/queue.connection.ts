import { env } from "@/env";

export const queueConnection = {
  host: env.REDIS_HOST,
  password: env.REDIS_PASSWORD,
  port: env.REDIS_PORT,
};
