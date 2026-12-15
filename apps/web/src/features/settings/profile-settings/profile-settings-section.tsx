import { isPhoneVerificationEnabled } from "@/lib/feature-flags";
import { ThemeToggle } from "@/lib/theme/theme-toggle";

import { ChangePasswordForm } from "../change-password/change-password-form";
import { DeleteAccountSection } from "../delete-account/delete-account-section";
import { PhoneNumberSettings } from "../phone-number/phone-number-settings";
import { ProfilePictureField } from "../profile-picture/profile-picture-field";
import { SettingsCard, SettingsColumns } from "../shared/settings-card";
import { ProfileSettingsForm } from "./profile-settings-form";

type ProfileSettingsSectionProps = {
  user: {
    name: string;
    email: string;
    image?: string | null;
    phoneNumber?: string | null;
    phoneNumberVerified?: boolean | null;
  };
};

/** The signed-in person: picture, name, phone, password and their account. */
export function ProfileSettingsSection({ user }: ProfileSettingsSectionProps) {
  return (
    <SettingsColumns
      aside={
        <>
          <SettingsCard
            description="Saved in this browser. System follows your device's light or dark setting."
            title="Appearance"
          >
            <ThemeToggle className="self-start" labelled />
          </SettingsCard>

          {isPhoneVerificationEnabled ? (
            <SettingsCard
              description="Shown to brokers on loads you accept, once verified."
              title="Phone"
            >
              <PhoneNumberSettings
                verifiedPhone={
                  user.phoneNumberVerified ? (user.phoneNumber ?? null) : null
                }
              />
            </SettingsCard>
          ) : null}

          <SettingsCard title="Danger zone" tone="danger">
            <DeleteAccountSection />
          </SettingsCard>
        </>
      }
    >
      <SettingsCard description="How you appear to your team." title="Profile">
        <ProfilePictureField image={user.image ?? null} name={user.name} />
        <ProfileSettingsForm email={user.email} name={user.name} />
      </SettingsCard>

      <SettingsCard
        description="Change the password you sign in with."
        title="Password"
      >
        <ChangePasswordForm />
      </SettingsCard>
    </SettingsColumns>
  );
}
