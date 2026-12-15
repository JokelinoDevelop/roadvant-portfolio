import { eq, inArray } from "drizzle-orm";

import { auth } from "@/auth/auth.cli";
import { cliDatabase as db } from "@/core/database/cli-database";
import { accounts, users } from "@/core/database/schemas";
import { env } from "@/env";

export type SeedActor = { id: string; email: string };

export type SeedPeople = {
  admin: SeedActor;
  broker: SeedActor;
  manager: SeedActor;
  dispatcher: SeedActor;
  accounting: SeedActor;
  driver: SeedActor;
  secondDriver: SeedActor;
  unverifiedDriver: SeedActor;
  emptyDriver: SeedActor;
};

export const SEED_USERS = [
  { email: "olivia.bennett@cedarridge.test", name: "Olivia Bennett" },
  { email: "marcus.reed@cedarridge.test", name: "Marcus Reed" },
  { email: "sophie.turner@cedarridge.test", name: "Sophie Turner" },
  { email: "grace.kim@cedarridge.test", name: "Grace Kim" },
  { email: "daniel.carter@cedarridge.test", name: "Daniel Carter" },
  { email: "maya.patel@blueriver.test", name: "Maya Patel" },
  { email: "lucas.morgan@cedarridge.test", name: "Lucas Morgan" },
  { email: "emma.brooks@cedarridge.test", name: "Emma Brooks" },
] as const;

// The admin email is supplied by local configuration; derive its label from it.
function adminName(email: string) {
  return (email.split("@")[0] ?? "Admin")
    .split(/[._+-]/u)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

async function createActor(
  email: string,
  name: string,
  password: string,
  role: "user" | "superadmin"
): Promise<SeedActor> {
  const { user } = await auth.api.createUser({
    body: { email, name, password, role },
  });

  const [account] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(eq(accounts.userId, user.id));

  if (!account) {
    throw new Error(
      `Better Auth did not create a credential account for ${email}`
    );
  }

  return { id: user.id, email: user.email };
}

export async function createSeedUsers(
  demoPassword: string
): Promise<SeedPeople> {
  const admin = await createActor(
    env.ADMIN_EMAIL,
    adminName(env.ADMIN_EMAIL),
    env.ADMIN_PASSWORD,
    "superadmin"
  );

  const [
    broker,
    manager,
    dispatcher,
    accounting,
    driver,
    secondDriver,
    unverifiedDriver,
    emptyDriver,
  ] = await Promise.all(
    SEED_USERS.map(({ email, name }) =>
      createActor(email, name, demoPassword, "user")
    )
  );

  if (
    !(
      broker &&
      manager &&
      dispatcher &&
      accounting &&
      driver &&
      secondDriver &&
      unverifiedDriver &&
      emptyDriver
    )
  ) {
    throw new Error("Could not create all seed personas");
  }

  await db
    .update(users)
    .set({ emailVerified: true })
    .where(inArray(users.id, [driver.id, secondDriver.id, emptyDriver.id]));

  return {
    admin,
    broker,
    manager,
    dispatcher,
    accounting,
    driver,
    secondDriver,
    unverifiedDriver,
    emptyDriver,
  };
}
