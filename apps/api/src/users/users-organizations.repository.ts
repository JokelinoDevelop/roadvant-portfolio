import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { eq } from "drizzle-orm";

import { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  organizations as orgTable,
  members,
} from "@/core/database/schemas/auth.table";

@Injectable()
export class UsersOrganizationsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async getUserOrganizations(userId: string) {
    const organizations = await this.txHost.tx
      .select({
        id: orgTable.id,
        logo: orgTable.logo,
        name: orgTable.name,
        role: members.role,
        slug: orgTable.slug,
        timeZone: orgTable.timeZone,
        autoStopProgressEnabled: orgTable.autoStopProgressEnabled,
        approachEmailsEnabled: orgTable.approachEmailsEnabled,
        delayEmailsEnabled: orgTable.delayEmailsEnabled,
        contactPhone: orgTable.contactPhone,
        contactEmail: orgTable.contactEmail,
        deletionScheduledFor: orgTable.deletionScheduledFor,
      })
      .from(members)
      .innerJoin(orgTable, eq(members.organizationId, orgTable.id))
      .where(eq(members.userId, userId));

    return organizations;
  }
}

export type IGetUserOrganizations = Awaited<
  ReturnType<UsersOrganizationsRepository["getUserOrganizations"]>
>;
