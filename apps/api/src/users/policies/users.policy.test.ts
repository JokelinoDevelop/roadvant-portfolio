import { ForbiddenException } from "@nestjs/common";
import { describe, beforeEach, it, expect } from "vitest";

import { UsersPolicy } from "./users.policy";

describe(UsersPolicy, () => {
  let usersPolicy: UsersPolicy;

  beforeEach(() => {
    usersPolicy = new UsersPolicy();
  });

  describe("assertCanCreateUser", () => {
    it("allows an admin to create a regular user", () => {
      expect(() =>
        usersPolicy.assertCanCreateUser(
          { id: "admin-1", role: "admin" },
          "user"
        )
      ).not.toThrow();
    });

    it("rejects an admin creating another admin", () => {
      expect(() =>
        usersPolicy.assertCanCreateUser(
          { id: "admin-1", role: "admin" },
          "admin"
        )
      ).toThrow(ForbiddenException);
    });

    it("allows a superadmin to create an admin", () => {
      expect(() =>
        usersPolicy.assertCanCreateUser(
          { id: "superadmin-1", role: "superadmin" },
          "admin"
        )
      ).not.toThrow();
    });

    it("rejects a regular user creating another user", () => {
      expect(() =>
        usersPolicy.assertCanCreateUser({ id: "user-1", role: "user" }, "user")
      ).toThrow(ForbiddenException);
    });
  });

  describe("assertCanChangeRole", () => {
    it("allows a superadmin to set a user role to admin", () => {
      expect(() =>
        usersPolicy.assertCanChangeRole(
          { id: "superadmin-1", role: "superadmin" },
          { id: "user-1", role: "user" },
          "admin"
        )
      ).not.toThrow();
    });

    it("allows a superadmin to change an admin role", () => {
      expect(() =>
        usersPolicy.assertCanChangeRole(
          { id: "superadmin-1", role: "superadmin" },
          { id: "admin-1", role: "admin" },
          "user"
        )
      ).not.toThrow();
    });

    it("allows an admin to keep a normal user as user", () => {
      expect(() =>
        usersPolicy.assertCanChangeRole(
          { id: "admin-1", role: "admin" },
          { id: "user-1", role: "user" },
          "user"
        )
      ).not.toThrow();
    });

    it("rejects an admin promoting a user to admin", () => {
      expect(() =>
        usersPolicy.assertCanChangeRole(
          { id: "admin-1", role: "admin" },
          { id: "user-1", role: "user" },
          "admin"
        )
      ).toThrow(ForbiddenException);
    });

    it("rejects an admin promoting a user to superadmin", () => {
      expect(() =>
        usersPolicy.assertCanChangeRole(
          { id: "admin-1", role: "admin" },
          { id: "user-1", role: "user" },
          "superadmin"
        )
      ).toThrow(ForbiddenException);
    });

    it("rejects an admin changing an existing admin", () => {
      expect(() =>
        usersPolicy.assertCanChangeRole(
          { id: "admin-1", role: "admin" },
          { id: "admin-2", role: "admin" },
          "user"
        )
      ).toThrow(ForbiddenException);
    });

    it("rejects a normal user from changing roles", () => {
      expect(() =>
        usersPolicy.assertCanChangeRole(
          { id: "user-1", role: "user" },
          { id: "user-2", role: "user" },
          "user"
        )
      ).toThrow(ForbiddenException);
    });
  });
});
