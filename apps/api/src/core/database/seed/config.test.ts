import { describe, expect, it } from "vitest";

import { assertSeedAllowed } from "./config";

describe(assertSeedAllowed, () => {
  const validConfig = {
    demoPassword: "Roadvant-demo-123!",
    nodeEnv: "test",
    postgresSeeding: true,
  };

  it("returns the seed-only demo password for an enabled nonproduction seed", () => {
    expect(assertSeedAllowed(validConfig)).toBe(validConfig.demoPassword);
  });

  it("rejects production even when destructive seeding is enabled", () => {
    expect(() =>
      assertSeedAllowed({ ...validConfig, nodeEnv: "production" })
    ).toThrow(/disabled|POSTGRES_SEEDING|SEED_DEMO_PASSWORD/u);
  });

  it("rejects seeding unless the explicit PostgreSQL gate is enabled", () => {
    expect(() =>
      assertSeedAllowed({ ...validConfig, postgresSeeding: false })
    ).toThrow(/disabled|POSTGRES_SEEDING|SEED_DEMO_PASSWORD/u);
  });

  it("rejects a missing or invalid seed-only password", () => {
    expect(() =>
      assertSeedAllowed({ ...validConfig, demoPassword: undefined })
    ).toThrow(/disabled|POSTGRES_SEEDING|SEED_DEMO_PASSWORD/u);

    expect(() =>
      assertSeedAllowed({ ...validConfig, demoPassword: "weak" })
    ).toThrow(/disabled|POSTGRES_SEEDING|SEED_DEMO_PASSWORD/u);
  });
});
