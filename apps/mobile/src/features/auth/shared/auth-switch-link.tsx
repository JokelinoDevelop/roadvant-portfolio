import { Link } from "expo-router";
import { Pressable } from "react-native";

import { AppText } from "@/components/ui/app-text";

type AuthSwitchLinkProps = {
  href: "/sign-in" | "/sign-up";
  prompt: string;
  action: string;
};

/**
 * Moves between sign-in and sign-up. Sign-up opens on top of sign-in, so
 * returning to sign-in dismisses back to it instead of stacking another copy.
 */
export function AuthSwitchLink({ href, prompt, action }: AuthSwitchLinkProps) {
  return (
    <Link href={href} dismissTo={href === "/sign-in"} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${prompt} ${action}`}
        className="min-h-11 flex-row items-center justify-center"
      >
        <AppText className="text-muted-foreground text-label">
          {prompt}{" "}
          <AppText weight="semibold" className="text-foreground text-label">
            {action}
          </AppText>
        </AppText>
      </Pressable>
    </Link>
  );
}
