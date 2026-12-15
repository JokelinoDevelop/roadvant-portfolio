import { users } from "@/core/database/schemas/auth.table";
import { ICreateUser } from "@/users/dto/create-user.dto";
import { IUpdateUser } from "@/users/dto/update-user.dto";

type UserFixture = typeof users.$inferSelect;

export function createUserFixture(
  overrides: Partial<UserFixture> = {}
): UserFixture {
  return {
    banExpires: null,
    banReason: null,
    banned: null,
    createdAt: new Date("2026-07-31T10:00:00.000Z"),
    deletedAt: null,
    deletionRequestedAt: null,
    email: "alex@example.test",
    emailVerified: true,
    id: "user-1",
    image: null,
    lastActiveAt: null,
    name: "Alex",
    phoneNumber: null,
    phoneNumberVerified: false,
    role: "user",
    updatedAt: new Date("2026-07-31T10:00:00.000Z"),
    ...overrides,
  };
}

export function createUpdateUserDto(
  overrides: Partial<IUpdateUser> = {}
): IUpdateUser {
  return {
    email: "user@email.com",
    name: "user-1",
    role: "user",
    ...overrides,
  };
}

export function createCreateUserDto(
  overrides: Partial<ICreateUser> = {}
): ICreateUser {
  return {
    email: "user@email.com",
    name: "user-1",
    role: "user",
    ...overrides,
  };
}
