import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { AuthService } from "@thallesp/nestjs-better-auth";
import { describe, it, beforeEach, expect } from "vitest";
import { DeepMockProxy, mock, mockDeep, MockProxy } from "vitest-mock-extended";

import { Auth } from "@/auth/auth.config";

import { createSessionFixture } from "../../test/fixtures/sessions.fixture";
import {
  createCreateUserDto,
  createUpdateUserDto,
  createUserFixture,
} from "../../test/fixtures/users.fixture";
import { UsersPolicy } from "./policies/users.policy";
import { UsersRepository } from "./users.repository";
import { UsersService } from "./users.service";

describe(UsersService, () => {
  let usersService: UsersService;

  let usersRepo: MockProxy<UsersRepository>;
  let authService: DeepMockProxy<AuthService<Auth>>;
  let usersPolicy: UsersPolicy;

  beforeEach(() => {
    usersRepo = mock<UsersRepository>();
    authService = mockDeep<AuthService<Auth>>();
    usersPolicy = new UsersPolicy();

    usersService = new UsersService(usersRepo, authService, usersPolicy);
  });

  describe("findById", () => {
    it("returns the user when it exists", async () => {
      const user = createUserFixture();

      usersRepo.findById.mockResolvedValue(user);

      const result = await usersService.findById(user.id);

      expect(result).toBe(user);

      expect(usersRepo.findById).toHaveBeenCalledWith(user.id);
    });

    it("throw NotFoundException when the user doesn't exist", async () => {
      usersRepo.findById.mockResolvedValue(null);

      await expect(
        usersService.findById("missing-user")
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe("create", () => {
    it("creates a user when the actor is authorized", async () => {
      const createDto = createCreateUserDto({
        email: "user@example.com",
        name: "Test User",
        role: "user",
      });

      const createdUser = createUserFixture({
        email: createDto.email,
        name: createDto.name,
        role: createDto.role,
      });

      authService.api.createUser.mockResolvedValue({
        user: createdUser,
      });

      const session = createSessionFixture({
        user: {
          id: "admin-1",
          role: "admin",
        },
      });

      const result = await usersService.create(createDto, session);

      expect(result).toBe(createdUser);

      expect(authService.api.createUser).toHaveBeenCalledWith({
        body: {
          email: createDto.email,
          name: createDto.name,
          role: createDto.role,
        },
      });
    });

    it("does not allow an admin to create another admin", async () => {
      const dto = createCreateUserDto({
        email: "admin@example.com",
        name: "Another Admin",
        role: "admin",
      });

      const session = createSessionFixture({
        user: {
          id: "admin-1",
          role: "admin",
        },
      });

      const result = usersService.create(dto, session);

      await expect(result).rejects.toBeInstanceOf(ForbiddenException);

      expect(authService.api.createUser).not.toHaveBeenCalled();
    });

    it("does not allow a normal user to create a user", async () => {
      const createDto = createCreateUserDto({
        email: "user@example.com",
        name: "Test User",
        role: "user",
      });

      const session = createSessionFixture({
        user: {
          id: "user-1",
          role: "user",
        },
      });

      const result = usersService.create(createDto, session);

      await expect(result).rejects.toBeInstanceOf(ForbiddenException);

      expect(authService.api.createUser).not.toHaveBeenCalled();
    });

    it("allows a superadmin to create an admin", async () => {
      const createDto = createCreateUserDto({
        email: "admin@example.com",
        name: "Admin User",
        role: "admin",
      });

      const createdUser = createUserFixture({
        email: createDto.email,
        name: createDto.name,
        role: createDto.role,
      });

      authService.api.createUser.mockResolvedValue({
        user: createdUser,
      });

      const session = createSessionFixture({
        user: {
          id: "superadmin-1",
          role: "superadmin",
        },
      });

      const result = await usersService.create(createDto, session);

      expect(result).toBe(createdUser);

      expect(authService.api.createUser).toHaveBeenCalledOnce();
    });
  });

  describe("updateById", () => {
    it("updates the user when authorization and policy checks pass", async () => {
      const existingUser = createUserFixture({
        id: "user-1",
        role: "user",
      });

      const dto = createUpdateUserDto({
        role: "user",
      });

      const updatedUser = createUserFixture({
        ...existingUser,
        ...dto,
      });

      usersRepo.findById.mockResolvedValue(existingUser);
      usersRepo.updateById.mockResolvedValue(updatedUser);

      const result = await usersService.updateById(existingUser.id, dto, {
        userId: "admin-1",
        userRole: "admin",
      });

      expect(result).toStrictEqual(updatedUser);

      expect(usersRepo.updateById).toHaveBeenCalledWith(existingUser.id, dto);
    });

    it("throws NotFoundException when the user does not exist", async () => {
      usersRepo.findById.mockResolvedValue(null);

      const result = usersService.updateById(
        "missing-user",
        createUpdateUserDto(),
        {
          userId: "admin-1",
          userRole: "admin",
        }
      );

      await expect(result).rejects.toBeInstanceOf(NotFoundException);

      expect(usersRepo.updateById).not.toHaveBeenCalled();
    });

    it("does not allow a normal user to update a user", async () => {
      const existingUser = createUserFixture({
        id: "user-1",
        role: "user",
      });

      const dto = createUpdateUserDto({
        role: "user",
      });

      usersRepo.findById.mockResolvedValue(existingUser);

      const result = usersService.updateById(existingUser.id, dto, {
        userId: "user-2",
        userRole: "user",
      });

      await expect(result).rejects.toBeInstanceOf(ForbiddenException);

      expect(usersRepo.updateById).not.toHaveBeenCalled();
    });

    it("does not update when the role transition policy rejects the change", async () => {
      const existingUser = createUserFixture({
        id: "user-1",
        role: "user",
      });

      const dto = createUpdateUserDto({
        role: "admin",
      });

      usersRepo.findById.mockResolvedValue(existingUser);

      const result = usersService.updateById(existingUser.id, dto, {
        userId: "admin-1",
        userRole: "admin",
      });

      await expect(result).rejects.toBeInstanceOf(ForbiddenException);

      expect(usersRepo.updateById).not.toHaveBeenCalled();
    });
  });
});
