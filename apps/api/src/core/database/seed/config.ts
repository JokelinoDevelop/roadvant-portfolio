import { passwordSchema } from "@/common/schemas/password.schema";

export type SeedConfig = {
  nodeEnv: string;
  postgresSeeding: boolean;
  demoPassword?: string;
};

export function assertSeedAllowed(config: SeedConfig): string {
  if (config.nodeEnv === "production") {
    throw new Error("Database seeding is disabled in production");
  }

  if (!config.postgresSeeding) {
    throw new Error(
      'You must set POSTGRES_SEEDING to "true" when running seeds'
    );
  }

  const parsedPassword = passwordSchema.safeParse(config.demoPassword);

  if (!parsedPassword.success) {
    throw new Error("SEED_DEMO_PASSWORD must be set to a valid password");
  }

  return parsedPassword.data;
}
