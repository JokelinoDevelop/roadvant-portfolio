import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { AuthService } from "@thallesp/nestjs-better-auth";

import type { Auth } from "@/auth/auth.config";
import { buildPaginatedResponse } from "@/common/schemas/pagination.schema";

import { IFindAllMembersQuery } from "./dto/find-all-members.dto";
import { MembersRepository } from "./members.repository";
import type { FindMembersByOrganizationCriteria } from "./members.repository";

@Injectable()
export class MembersService {
  constructor(
    private readonly membersRepository: MembersRepository,
    private readonly authService: AuthService<Auth>
  ) {}
  async findAll(query: IFindAllMembersQuery) {
    const { members, totalCount } = await this.membersRepository.findAll(query);

    return buildPaginatedResponse(members, {
      page: query.page,
      pageSize: query.pageSize,
      total: totalCount,
    });
  }

  @Transactional()
  async transferOwner(organizationId: string, userId: string): Promise<void> {
    const currentOwner =
      await this.membersRepository.findOwnerMembershipByOrgId(organizationId);

    if (currentOwner?.userId === userId) {
      return;
    }

    if (currentOwner) {
      await this.membersRepository.setMemberRole(currentOwner.id, "manager");
    }

    const membership = await this.membersRepository.findMembership(
      organizationId,
      userId
    );

    await (membership
      ? this.membersRepository.setMemberRole(membership.id, "owner")
      : this.membersRepository.addMember({
          organizationId,
          role: "owner",
          userId,
        }));
  }

  /**
   * Whether the user belongs to any organization. Must run inside the
   * caller's transaction: it holds the user's row until that transaction
   * ends, so two concurrent decisions about the same user cannot both see
   * "no membership".
   */
  hasMembershipLockingUser(userId: string): Promise<boolean> {
    return this.membersRepository.hasMembershipLockingUser(userId);
  }

  async listForOrganization(
    query: FindMembersByOrganizationCriteria,
    organizationId: string
  ) {
    const { rows, total } =
      await this.membersRepository.findMembersByOrganizationId(
        query,
        organizationId
      );

    return buildPaginatedResponse(
      rows.map(({ seesAllCustomers, ...row }) => ({
        ...row,
        customerAccess: seesAllCustomers
          ? ("all" as const)
          : ("teams" as const),
      })),
      { ...query, total }
    );
  }

  async removeFromOrganization(
    memberId: string,
    organizationId: string,
    headers: Headers
  ) {
    const { member } = await this.authService.api.removeMember({
      body: { memberIdOrEmail: memberId, organizationId },
      headers,
    });

    return {
      ...member,
      user: member.user
        ? { ...member.user, image: member.user.image ?? null }
        : null,
    };
  }
}
