import { Link } from "expo-router";

import { ListRow } from "@/components/ui/list-row";
import { openLegalDocumentFromTap } from "@/features/legal/open-legal-document";

import { AccountSection } from "./account-section";

/** The published terms and privacy policy, and deleting the account. */
export function LegalSection() {
  return (
    <AccountSection title="Legal">
      <ListRow
        accessibilityRole="link"
        onPress={() => openLegalDocumentFromTap("terms")}
        position="first"
        title="Terms of Service"
      />
      <ListRow
        accessibilityRole="link"
        onPress={() => openLegalDocumentFromTap("privacy")}
        position="middle"
        title="Privacy Policy"
      />
      <Link href="/account/delete-account" asChild>
        <ListRow
          accessibilityRole="link"
          position="last"
          title="Delete account"
        />
      </Link>
    </AccountSection>
  );
}
