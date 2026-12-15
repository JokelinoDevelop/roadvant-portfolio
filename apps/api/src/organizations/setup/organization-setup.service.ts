import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";

import type { CustomerScope } from "@/teams/customer-scope/customer-scope";

import { OrganizationNotFoundException } from "../organizations.exceptions";
import type { ISetupProgressResponseInput } from "./dto/setup-progress.dto";
import { OrganizationSetupRepository } from "./organization-setup.repository";

@Injectable()
export class OrganizationSetupService {
  constructor(private readonly setupRepository: OrganizationSetupRepository) {}

  async getProgress(
    organizationId: string,
    scope: CustomerScope
  ): Promise<ISetupProgressResponseInput> {
    const progress = await this.setupRepository.findProgress(
      organizationId,
      scope
    );

    if (!progress) {
      throw new OrganizationNotFoundException();
    }

    return progress;
  }

  /** Hides the setup guide for the whole organization. Safe to repeat. */
  @Transactional()
  async dismissGuide(
    organizationId: string,
    scope: CustomerScope
  ): Promise<ISetupProgressResponseInput> {
    await this.setupRepository.dismissGuide(organizationId, new Date());

    return this.getProgress(organizationId, scope);
  }
}
