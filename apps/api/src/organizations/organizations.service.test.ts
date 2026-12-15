import { ConflictException, NotFoundException } from "@nestjs/common";
import { AuthService } from "@thallesp/nestjs-better-auth";
import { beforeEach, describe, expect, it } from "vitest";
import { mock, mockDeep } from "vitest-mock-extended";
import type { DeepMockProxy, MockProxy } from "vitest-mock-extended";

import type { Auth } from "@/auth/auth.config";
import { MembersService } from "@/members/members.service";

import type { OrganizationDeletionService } from "./deletion/organization-deletion.service";
import { OrganizationsRepository } from "./organizations.repository";
import { OrganizationsService } from "./organizations.service";

describe(OrganizationsService, () => {
  let service: OrganizationsService;
  let organizationsRepo: MockProxy<OrganizationsRepository>;
  let membersService: MockProxy<MembersService>;
  let authService: DeepMockProxy<AuthService<Auth>>;

  beforeEach(() => {
    organizationsRepo = mock<OrganizationsRepository>();
    membersService = mock<MembersService>();
    authService = mockDeep<AuthService<Auth>>();

    service = new OrganizationsService(
      organizationsRepo,
      authService,
      membersService,
      mock<OrganizationDeletionService>()
    );
  });

  it("does not update organization columns for an ownership-only update", async () => {
    const organizationId = "11111111-1111-4111-8111-111111111111";
    const userId = "22222222-2222-4222-8222-222222222222";

    const organization = {
      createdAt: new Date(),
      id: organizationId,
      logo: null,
      name: "Northstar",
      slug: "northstar",
    };

    const owner = { email: "alex@northstar.dev", id: userId, name: "Alex" };
    organizationsRepo.findById.mockResolvedValue(organization);
    organizationsRepo.findOwner.mockResolvedValue(owner);

    await expect(
      service.update(organizationId, { userId })
    ).resolves.toStrictEqual({ ...organization, owner });

    expect(organizationsRepo.update).not.toHaveBeenCalled();

    expect(membersService.transferOwner).toHaveBeenCalledWith(
      organizationId,
      userId
    );
  });

  it("returns not found before transferring ownership for a missing organization", async () => {
    organizationsRepo.findById.mockResolvedValue(null);

    await expect(
      service.update("11111111-1111-4111-8111-111111111111", {
        userId: "22222222-2222-4222-8222-222222222222",
      })
    ).rejects.toThrow(NotFoundException);

    expect(membersService.transferOwner).not.toHaveBeenCalled();
  });

  it("turns a concurrent ownership transfer into a conflict", async () => {
    const organizationId = "11111111-1111-4111-8111-111111111111";

    organizationsRepo.findById.mockResolvedValue({
      createdAt: new Date(),
      id: organizationId,
      logo: null,
      name: "Northstar",
      slug: "northstar",
    });

    membersService.transferOwner.mockRejectedValue(
      Object.assign(new Error("duplicate key"), {
        code: "23505",
        constraint: "members_one_owner_per_organization_uidx",
      })
    );

    await expect(
      service.update(organizationId, {
        userId: "22222222-2222-4222-8222-222222222222",
      })
    ).rejects.toThrow(ConflictException);
  });

  it("falls back to a random suffix when the plain and numbered slugs are taken", async () => {
    const organization = {
      createdAt: new Date(),
      id: "11111111-1111-4111-8111-111111111111",
      logo: null,
      name: "Northstar",
      slug: "northstar-0a1b2c3d",
    };

    membersService.hasMembershipLockingUser.mockResolvedValue(false);

    organizationsRepo.createUnlessSlugTaken.mockImplementation(({ slug }) =>
      Promise.resolve(
        /^northstar-[0-9a-f]{8}$/u.test(slug) ? organization : undefined
      )
    );

    await expect(
      service.createOwn(
        { emailVerified: true, id: "22222222-2222-4222-8222-222222222222" },
        {
          name: "Northstar",
          timeZone: "America/Denver",
        }
      )
    ).resolves.toStrictEqual(organization);

    expect(
      organizationsRepo.createUnlessSlugTaken.mock.calls.map(
        ([{ slug }]) => slug
      )
    ).toStrictEqual([
      "northstar",
      "northstar-2",
      "northstar-3",
      "northstar-4",
      "northstar-5",
      "northstar-6",
      expect.stringMatching(/^northstar-[0-9a-f]{8}$/u),
    ]);
  });
});
