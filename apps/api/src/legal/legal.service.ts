import { Injectable } from "@nestjs/common";
import { LEGAL_DOCUMENT_VERSIONS } from "@roadvant/shared/legal-documents";

import type { AcceptLegalDocuments } from "./dto/legal-acceptance.dto";
import { LegalVersionNotCurrentException } from "./legal.exceptions";
import { LegalRepository } from "./legal.repository";

const CURRENT_VERSIONS = {
  termsVersion: LEGAL_DOCUMENT_VERSIONS.terms,
  privacyVersion: LEGAL_DOCUMENT_VERSIONS.privacy,
};

/** Whether a user has agreed to the current terms of service and privacy policy. */
@Injectable()
export class LegalService {
  constructor(private readonly legal: LegalRepository) {}

  async getAcceptance(userId: string) {
    const latest = await this.legal.findLatestAcceptance(userId);

    return {
      hasAcceptedCurrent: latest !== undefined && isCurrent(latest),
      current: CURRENT_VERSIONS,
    };
  }

  /**
   * Records acceptance of the versions the client read from `getAcceptance`.
   * Versions that changed in between are rejected so nobody agrees to text
   * they never saw. Accepting again what is already accepted adds no row.
   */
  async accept(userId: string, versions: AcceptLegalDocuments) {
    if (!isCurrent(versions)) {
      throw new LegalVersionNotCurrentException();
    }

    const { hasAcceptedCurrent } = await this.getAcceptance(userId);

    if (!hasAcceptedCurrent) {
      await this.legal.insertAcceptance(userId, versions);
    }

    return { hasAcceptedCurrent: true, current: CURRENT_VERSIONS };
  }
}

function isCurrent({ termsVersion, privacyVersion }: AcceptLegalDocuments) {
  return (
    termsVersion === CURRENT_VERSIONS.termsVersion &&
    privacyVersion === CURRENT_VERSIONS.privacyVersion
  );
}
