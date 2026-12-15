import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import {
  DEFAULT_ACCESSORIAL_CURRENCY,
  DEFAULT_DETENTION_FREE_MINUTES,
  DEFAULT_DETENTION_ROUNDING_MINUTES,
} from "@roadvant/shared/accessorials";
import { eq } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { organizationAccessorialSettings } from "@/core/database/schemas";

import type { OrganizationDetentionDefaults } from "../detention/detention-calculation";

export type AccessorialSettingsValues = OrganizationDetentionDefaults;

const DEFAULT_SETTINGS: AccessorialSettingsValues = {
  currency: DEFAULT_ACCESSORIAL_CURRENCY,
  detentionFreeMinutes: DEFAULT_DETENTION_FREE_MINUTES,
  detentionRateCents: null,
  detentionRoundingMinutes: DEFAULT_DETENTION_ROUNDING_MINUTES,
};

/** Organization accessorial defaults; an organization without a row uses the defaults. */
@Injectable()
export class AccessorialSettingsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async find(organizationId: string): Promise<AccessorialSettingsValues> {
    const [row] = await this.txHost.tx
      .select({
        currency: organizationAccessorialSettings.currency,
        detentionFreeMinutes:
          organizationAccessorialSettings.detentionFreeMinutes,
        detentionRateCents: organizationAccessorialSettings.detentionRateCents,
        detentionRoundingMinutes:
          organizationAccessorialSettings.detentionRoundingMinutes,
      })
      .from(organizationAccessorialSettings)
      .where(eq(organizationAccessorialSettings.organizationId, organizationId))
      .limit(1);

    return row ?? DEFAULT_SETTINGS;
  }

  async save(
    organizationId: string,
    actorId: string,
    values: AccessorialSettingsValues
  ): Promise<AccessorialSettingsValues> {
    await this.txHost.tx
      .insert(organizationAccessorialSettings)
      .values({ organizationId, updatedBy: actorId, ...values })
      .onConflictDoUpdate({
        target: organizationAccessorialSettings.organizationId,
        set: { updatedBy: actorId, ...values },
      });

    return values;
  }
}
