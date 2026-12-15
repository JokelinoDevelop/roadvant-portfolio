import { AppSession } from "@/auth/auth.config";

type SessionFixtureOverrides = {
  session?: Partial<AppSession["session"]>;
  user?: Partial<AppSession["user"]>;
};

export function createSessionFixture(
  overrides: SessionFixtureOverrides = {}
): AppSession {
  return {
    session: {
      createdAt: new Date("2026-07-31T10:00:00.000Z"),
      expiresAt: new Date("2099-01-01T00:00:00.000Z"),
      id: "session-1",
      token: "test-token",
      updatedAt: new Date("2026-07-31T10:00:00.000Z"),
      userId: "user-1",
      ...overrides.session,
    },
    user: {
      createdAt: new Date("2026-07-31T10:00:00.000Z"),
      email: "test@example.com",
      emailVerified: true,
      id: "user-1",
      image: null,
      name: "Test User",
      role: "user",
      updatedAt: new Date("2026-07-31T10:00:00.000Z"),
      ...overrides.user,
    },
  };
}
