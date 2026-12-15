import { Injectable, NotFoundException } from "@nestjs/common";
import { AuthService } from "@thallesp/nestjs-better-auth";

import { AppSession, Auth } from "@/auth/auth.config";
import { buildPaginatedResponse } from "@/common/schemas/pagination.schema";

import type {
  ICountUsersQuery,
  ICountUsersResponse,
} from "./dto/count-users.dto";
import { ICreateUser } from "./dto/create-user.dto";
import type { IFindAllUsersQuery } from "./dto/find-all-users.dto";
import { IUpdateUser } from "./dto/update-user.dto";
import { UsersPolicy } from "./policies/users.policy";
import { UsersRepository } from "./users.repository";
import { IFindAllUsersScope, IUpdateUserScope } from "./users.types";

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepo: UsersRepository,
    private readonly authService: AuthService<Auth>,
    private readonly usersPolicy: UsersPolicy
  ) {}

  async findAll(query: IFindAllUsersQuery, scope: IFindAllUsersScope) {
    const { page, pageSize } = query;

    const { rows, total } = await this.usersRepo.findAll(query, scope);

    const memberships = await this.usersRepo.findMembershipsByUserIds(
      rows.map((user) => user.id)
    );

    const users = rows.map((user) => ({
      ...user,
      organizations: memberships
        .filter((membership) => membership.userId === user.id)
        .map(({ id, logo, name, role }) => ({ id, logo, name, role })),
    }));

    return buildPaginatedResponse(users, { page, pageSize, total });
  }

  /** One user as the directory shows them, with their organizations. */
  async findOneInDirectory(id: string, scope: IFindAllUsersScope) {
    const user = await this.usersRepo.findListItemById(id, scope);

    // A user this admin may not see reads the same as one who does not exist.
    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    const memberships = await this.usersRepo.findMembershipsByUserIds([id]);

    return {
      ...user,
      organizations: memberships.map(
        ({ id: organizationId, logo, name, role }) => ({
          id: organizationId,
          logo,
          name,
          role,
        })
      ),
    };
  }

  async findById(id: string) {
    const user = await this.usersRepo.findById(id);

    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    return user;
  }

  findByEmail(email: string) {
    return this.usersRepo.findByEmail(email);
  }

  async create(dto: ICreateUser, session: AppSession) {
    this.usersPolicy.assertCanCreateUser(
      { id: session.user.id, role: session.user.role },
      dto.role
    );

    // We use the authService to create the user here, so better auth can auto-create
    // an account and do all the linking behind the scenes
    const { user } = await this.authService.api.createUser({
      body: {
        email: dto.email,
        name: dto.name,
        role: dto.role,
      },
    });

    return user;
  }

  async updateById(id: string, dto: IUpdateUser, scope: IUpdateUserScope) {
    const existingUser = await this.usersRepo.findById(id);

    if (!existingUser) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    this.usersPolicy.assertCanChangeRole(
      { id: scope.userId, role: scope.userRole },
      existingUser,
      dto.role
    );

    const user = await this.usersRepo.updateById(id, dto);

    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    return user;
  }

  /** The directory's tab counts under one search, as this admin sees them. */
  async countByGroup(
    query: ICountUsersQuery,
    scope: IFindAllUsersScope
  ): Promise<ICountUsersResponse> {
    const counts = await this.usersRepo.countByGroup(query, scope);

    return {
      activeLast7Days: counts?.activeLast7Days ?? 0,
      admins: counts?.admins ?? 0,
      banned: counts?.banned ?? 0,
      total: counts?.total ?? 0,
      unverified: counts?.unverified ?? 0,
    };
  }
}
