import { LEGAL_DOCUMENT_VERSIONS } from "@roadvant/shared/legal-documents";

import { cliDatabase as db } from "@/core/database/cli-database";
import { legalAcceptances } from "@/core/database/schemas";

import type { SeedPeople } from "./users";

/**
 * Every demo account has accepted the current terms and privacy policy, so
 * signing in goes straight to the app. A version bump re-prompts them, as it
 * would real users.
 */
export async function seedLegalAcceptances(
  people: SeedPeople,
  now: Date
): Promise<number> {
  const rows = Object.values(people).map((person) => ({
    userId: person.id,
    termsVersion: LEGAL_DOCUMENT_VERSIONS.terms,
    privacyVersion: LEGAL_DOCUMENT_VERSIONS.privacy,
    acceptedAt: now,
  }));

  await db.insert(legalAcceptances).values(rows);

  return rows.length;
}
