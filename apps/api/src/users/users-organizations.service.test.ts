import { describe, it, beforeEach, expect } from "vitest";
import { mock, MockProxy } from "vitest-mock-extended";

import { createBetterAuthOrganizationFixture } from "../../test/fixtures/organizations.fixture";
import {
  IGetUserOrganizations,
  UsersOrganizationsRepository,
} from "./users-organizations.repository";
import { UsersOrganizationsService } from "./users-organizations.service";

describe(UsersOrganizationsService, () => {
  let usersOrganizationsService: UsersOrganizationsService;

  let usersOrganizationsRepository: MockProxy<UsersOrganizationsRepository>;

  beforeEach(() => {
    usersOrganizationsRepository = mock<UsersOrganizationsRepository>();

    usersOrganizationsService = new UsersOrganizationsService(
      usersOrganizationsRepository
    );
  });

  describe("getUserOrganizations", () => {
    it("returns the user's organizations", async () => {
      const userId = "user-1";

      const org1 = createBetterAuthOrganizationFixture({
        id: "org-1",
        name: "Organization-1",
      });

      const org2 = createBetterAuthOrganizationFixture({
        id: "org-2",
        name: "Organization-2",
      });

      const organizations: IGetUserOrganizations = [
        {
          id: org1.id,
          logo: org1.logo ?? null,
          name: org1.name,
          slug: org1.name,
          role: "owner",
          timeZone: "America/Chicago",
          autoStopProgressEnabled: true,
          approachEmailsEnabled: false,
          delayEmailsEnabled: false,
          contactPhone: null,
          contactEmail: null,
          deletionScheduledFor: null,
        },
        {
          id: org2.id,
          logo: org2.logo ?? null,
          name: org2.name,
          slug: org2.name,
          role: "manager",
          timeZone: "America/Chicago",
          autoStopProgressEnabled: true,
          approachEmailsEnabled: false,
          delayEmailsEnabled: false,
          contactPhone: null,
          contactEmail: null,
          deletionScheduledFor: null,
        },
      ];

      usersOrganizationsRepository.getUserOrganizations.mockResolvedValue(
        organizations
      );

      const result =
        await usersOrganizationsService.getUserOrganizations(userId);

      expect(result).toStrictEqual(organizations);

      expect(
        usersOrganizationsRepository.getUserOrganizations
      ).toHaveBeenCalledWith(userId);
    });
  });
});
