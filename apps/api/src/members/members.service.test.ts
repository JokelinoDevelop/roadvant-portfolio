import type { AuthService } from "@thallesp/nestjs-better-auth";
import { describe, expect, it } from "vitest";
import { mock, mockDeep } from "vitest-mock-extended";

import type { Auth } from "@/auth/auth.config";
import type { OrganizationRole } from "@/auth/organization.permissions";

import { MembersRepository } from "./members.repository";
import { MembersService } from "./members.service";

describe(MembersService, () => {
  it.each([true, false])(
    "transfers ownership to a user with an existing membership: %s",
    async (hasMembership) => {
      const repository = mock<MembersRepository>();
      const organizationId = "11111111-1111-4111-8111-111111111111";

      const oldOwner = {
        id: "22222222-2222-4222-8222-222222222222",
        organizationId,
        userId: "33333333-3333-4333-8333-333333333333",
        role: "owner" as const,
        createdAt: new Date("2026-10-17T10:00:00Z"),
      };

      const newOwner = {
        ...oldOwner,
        id: "44444444-4444-4444-8444-444444444444",
        userId: "55555555-5555-4555-8555-555555555555",
        role: "broker" as const,
      };

      type Membership = NonNullable<
        Awaited<ReturnType<MembersRepository["findMembership"]>>
      >;
      const saved = new Map<string, Membership>([[oldOwner.id, oldOwner]]);

      if (hasMembership) {
        saved.set(newOwner.id, newOwner);
      }

      repository.findOwnerMembershipByOrgId.mockResolvedValue(oldOwner);

      repository.findMembership.mockResolvedValue(
        hasMembership ? newOwner : undefined
      );

      repository.setMemberRole.mockImplementation(
        (id, role: OrganizationRole) => {
          const member = saved.get(id);

          if (!member) {
            return Promise.resolve(member);
          }

          const updated = { ...member, role };
          saved.set(id, updated);

          return Promise.resolve(updated);
        }
      );

      repository.addMember.mockImplementation((membership) => {
        const added = { ...newOwner, ...membership };
        saved.set(added.id, added);

        return Promise.resolve([added]);
      });

      const service = new MembersService(
        repository,
        mockDeep<AuthService<Auth>>()
      );

      await service.transferOwner(organizationId, newOwner.userId);

      expect(
        [...saved.values()].map(({ userId, role }) => ({ userId, role }))
      ).toStrictEqual([
        { userId: oldOwner.userId, role: "manager" },
        { userId: newOwner.userId, role: "owner" },
      ]);
    }
  );
});
