import { Link } from "expo-router";

import { ListRow } from "@/components/ui/list-row";
import { isPhoneVerificationEnabled } from "@/lib/env";

import { AccountSection } from "../account-section";

type PhoneNumberSectionProps = {
  user:
    | { phoneNumber?: string | null; phoneNumberVerified?: boolean | null }
    | undefined;
};

/** Links to the phone screen; hidden while phone verification is off. */
export function PhoneNumberSection({ user }: PhoneNumberSectionProps) {
  if (!(isPhoneVerificationEnabled && user)) {
    return null;
  }

  const verifiedPhone = user.phoneNumberVerified
    ? (user.phoneNumber ?? null)
    : null;

  return (
    <AccountSection title="Phone">
      <Link asChild href="/account/phone">
        <ListRow
          accessibilityRole="link"
          position="only"
          title={verifiedPhone ? "Change phone number" : "Add phone number"}
          value={verifiedPhone ?? "Not added"}
        />
      </Link>
    </AccountSection>
  );
}
