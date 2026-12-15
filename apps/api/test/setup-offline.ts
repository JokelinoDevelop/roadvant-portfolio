import { TEST_ENV_DEFAULTS } from "./helpers/test-environment";
import type { TestEnvironment } from "./helpers/test-environment";

// Never load the developer's credentials or connect to a running service.
Object.assign(process.env, {
  ...TEST_ENV_DEFAULTS,
  POSTGRES_DB: "unit",
  POSTGRES_HOST: "127.0.0.1",
  POSTGRES_PASSWORD: "unused",
  POSTGRES_PORT: "1",
  POSTGRES_URL: "postgresql://127.0.0.1:1/unit",
  POSTGRES_USER: "unit",
  REDIS_HOST: "127.0.0.1",
  REDIS_PASSWORD: "unused",
  REDIS_PORT: "1",
  REDIS_URL: "redis://127.0.0.1:1",
} satisfies TestEnvironment);

process.env.DOTENV_CONFIG_PATH = "/dev/null";
