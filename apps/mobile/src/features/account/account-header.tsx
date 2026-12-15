import { useQuery } from "@tanstack/react-query";
import { BadgeCheck } from "lucide-react-native";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { useThemeColors } from "@/lib/theme-colors";

import { accountQueries } from "./account.queries";
import { ProfilePictureButton } from "./profile-picture/profile-picture-button";

type AccountHeaderProps = {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    image?: string | null;
  };
};

/** Who is signed in: picture, name, email and the role they use the app in. */
export function AccountHeader({ user }: AccountHeaderProps) {
  const colors = useThemeColors();

  const organizations = useQuery(accountQueries.organizations(user.id));
  const organization = organizations.data?.[0]?.name;

  return (
    <View className="flex-row items-center gap-x-4">
      <ProfilePictureButton image={user.image ?? null} name={user.name} />
      <View className="min-w-0 flex-1 gap-y-1">
        <AppText
          accessibilityRole="header"
          weight="semibold"
          numberOfLines={1}
          className="text-title"
        >
          {user.name}
        </AppText>
        <View
          accessible
          accessibilityLabel={`${user.email}, ${user.emailVerified ? "verified" : "not verified"}`}
          className="flex-row items-center gap-x-1.5"
        >
          <AppText
            numberOfLines={1}
            ellipsizeMode="middle"
            className="text-body text-muted-foreground shrink"
          >
            {user.email}
          </AppText>
          {user.emailVerified ? (
            <BadgeCheck color={colors.accent} size={16} strokeWidth={2} />
          ) : null}
        </View>
        <View className="bg-chip mt-0.5 self-start rounded-full px-2.5 py-1">
          <AppText weight="medium" numberOfLines={1} className="text-caption">
            {organization ? `${organization} · Driver` : "Driver"}
          </AppText>
        </View>
      </View>
    </View>
  );
}
