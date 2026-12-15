import { randomBytes } from "node:crypto";

import { Transactional } from "@nestjs-cls/transactional";
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { AuthService } from "@thallesp/nestjs-better-auth";

import { Auth } from "@/auth/auth.config";
import { isUniqueViolation } from "@/common/database/errors";
import { buildPaginatedResponse } from "@/common/schemas/pagination.schema";
import { MembersService } from "@/members/members.service";

import { OrganizationDeletionService } from "./deletion/organization-deletion.service";
import type {
  ICreateOrganizationBody,
  ICreateOrganizationResponseInput,
} from "./dto/create-organization.dto";
import type { ICreateOwnOrganizationBody } from "./dto/create-own-organization.dto";
import type { IFindAllOrganizationsQuery } from "./dto/find-all-organizations.dto";
import type { IUpdateOrganizationBody } from "./dto/update-organization.dto";
import { deriveOrganizationSlug, withSlugSuffix } from "./organization-slug";
import { fromBetterAuthOrganization } from "./organizations.adapter";
import {
  AlreadyInOrganizationException,
  EmailNotVerifiedException,
  OrganizationNotFoundException,
  OrganizationSlugUnavailableError,
} from "./organizations.exceptions";
import { OrganizationsRepository } from "./organizations.repository";

/** The caller of `createOwn`, as the session reads them from the database. */
type OrganizationFounder = { id: string; emailVerified: boolean };

/** Numbered slugs tried after the plain one: `name-2` … `name-6`. */
const NUMBERED_SLUG_SUFFIXES = ["2", "3", "4", "5", "6"];

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly organizationRepo: OrganizationsRepository,
    private readonly authService: AuthService<Auth>,
    private readonly membersService: MembersService,
    private readonly organizationDeletion: OrganizationDeletionService
  ) {}

  /** One organization and its members, for the platform admin's page. */
  async findDetail(organizationId: string) {
    const [organization, members] = await Promise.all([
      this.organizationRepo.findDetailById(organizationId),
      this.organizationRepo.findMembers(organizationId),
    ]);

    if (!organization) {
      throw new OrganizationNotFoundException();
    }

    return { ...organization, members };
  }

  async findAll(query: IFindAllOrganizationsQuery) {
    const { page, pageSize } = query;

    const { rows, total } = await this.organizationRepo.findAllWithOwner({
      createdFrom: query.createdFrom,
      createdTo: query.createdTo,
      deleting: query.deleting,
      page,
      pageSize,
      search: query.search,
      sort: query.sort,
      sortBy: query.sortBy,
    });

    return buildPaginatedResponse(rows, { page, pageSize, total });
  }

  async create(
    body: ICreateOrganizationBody
  ): Promise<ICreateOrganizationResponseInput> {
    const organization = await this.authService.api.createOrganization({
      body: {
        keepCurrentActiveOrganization: true,
        name: body.name,
        slug: body.slug,
        userId: body.userId,
      },
    });

    return fromBetterAuthOrganization(organization);
  }

  /**
   * Opens the first organization of a user who belongs to none, as its owner.
   * The user must have verified their email address, so an organization is
   * never opened under an address nobody receives mail at.
   *
   * One transaction holds the caller's user row and writes the organization
   * and the owner membership, so a double submit waits and then conflicts
   * instead of opening a second organization. The rows are written here
   * rather than through Better Auth, which would write on a second connection
   * while this one is held.
   */
  @Transactional()
  async createOwn(
    founder: OrganizationFounder,
    body: ICreateOwnOrganizationBody
  ): Promise<ICreateOrganizationResponseInput> {
    if (!founder.emailVerified) {
      throw new EmailNotVerifiedException();
    }

    if (await this.membersService.hasMembershipLockingUser(founder.id)) {
      throw new AlreadyInOrganizationException();
    }

    const organization = await this.createWithFreeSlug(body);

    await this.membersService.transferOwner(organization.id, founder.id);

    return organization;
  }

  @Transactional()
  async update(organizationId: string, body: IUpdateOrganizationBody) {
    const { userId, ...fields } = body;

    if (fields.slug) {
      const foundOrg = await this.organizationRepo.findOtherWithSlug(
        organizationId,
        fields.slug
      );

      if (foundOrg) {
        throw new ConflictException("The slug is already taken!");
      }
    }

    // An ownership-only body carries no organization columns, so there is no
    // `SET` clause to run — verify the row exists and move straight to the
    // membership change. This also avoids an empty SQL update.
    const organization =
      Object.keys(fields).length > 0
        ? await this.organizationRepo.update(organizationId, fields)
        : await this.organizationRepo.findById(organizationId);

    if (!organization) {
      throw new NotFoundException(`Organization ${organizationId} not found`);
    }

    if (userId) {
      try {
        await this.membersService.transferOwner(organizationId, userId);
      } catch (error) {
        if (
          isUniqueViolation(error, "members_one_owner_per_organization_uidx")
        ) {
          throw new ConflictException(
            "Organization ownership changed concurrently. Please retry."
          );
        }

        throw error;
      }
    }

    return {
      ...organization,
      owner: await this.organizationRepo.findOwner(organizationId),
    };
  }

  /**
   * A platform admin's deletion: due at once and erased by the background
   * job with its stored files, like an owner's after the grace period.
   */
  async remove(organizationId: string) {
    await this.organizationDeletion.deleteNow(organizationId);
  }

  /**
   * Creates the organization under the name's slug, or the first numbered or
   * random variant that is free. Each attempt is one insert that skips a
   * taken slug, so two companies with the same name cannot collide.
   */
  private async createWithFreeSlug({
    name,
    timeZone,
  }: ICreateOwnOrganizationBody) {
    const slug = deriveOrganizationSlug(name);

    const candidates = [
      slug,
      ...NUMBERED_SLUG_SUFFIXES.map((suffix) => withSlugSuffix(slug, suffix)),
      withSlugSuffix(slug, randomBytes(4).toString("hex")),
    ];

    for (const candidate of candidates) {
      // oxlint-disable-next-line no-await-in-loop -- candidates are tried in order
      const organization = await this.organizationRepo.createUnlessSlugTaken({
        name,
        slug: candidate,
        timeZone,
      });

      if (organization) {
        return organization;
      }
    }

    throw new OrganizationSlugUnavailableError();
  }
}
