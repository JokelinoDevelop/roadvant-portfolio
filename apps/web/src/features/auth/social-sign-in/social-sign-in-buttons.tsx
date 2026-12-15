import googleLogoUrl from "@/assets/brands/google-g.png";
import microsoftLogoUrl from "@/assets/brands/microsoft.svg?url";
import { Button } from "@/components/ui/button";
import { isMicrosoftSignInEnabled } from "@/lib/feature-flags";

import { socialProviderNames } from "./social-sign-in.mutation";
import type { SocialProvider } from "./social-sign-in.mutation";

/**
 * Each provider's own mark, as its sign-in branding guidelines publish it.
 * They are images because the colours and shapes are the providers': never
 * the text colour, a theme token or a redrawn shape, in either theme.
 * Google's is its gradient "G", rendered at 4x from the icon-only button in
 * its sign-in assets (developers.google.com/identity/branding-guidelines):
 * that SVG builds the gradient from effects not every browser draws inside an
 * image, hence a PNG.
 */
const providerLogoUrls: Record<SocialProvider, string> = {
  google: googleLogoUrl,
  microsoft: microsoftLogoUrl,
};

type SocialSignInButtonsProps = {
  /** The provider whose sign-in is opening, if any. */
  pendingProvider: SocialProvider | null;
  onSelect: (provider: SocialProvider) => void;
};

/**
 * "Continue with Google" and, where the deployment has it, "Continue with
 * Microsoft": the large secondary actions above a sign-in or sign-up form.
 */
export function SocialSignInButtons({
  pendingProvider,
  onSelect,
}: SocialSignInButtonsProps) {
  const providers: SocialProvider[] = isMicrosoftSignInEnabled
    ? ["google", "microsoft"]
    : ["google"];

  return (
    <div className="flex flex-col gap-2.5">
      {providers.map((provider) => (
        <Button
          className="w-full"
          disabled={pendingProvider !== null}
          key={provider}
          onClick={() => onSelect(provider)}
          size="lg"
          type="button"
          variant="outline"
        >
          <img alt="" className="size-4.5" src={providerLogoUrls[provider]} />
          {pendingProvider === provider
            ? `Opening ${socialProviderNames[provider]}…`
            : `Continue with ${socialProviderNames[provider]}`}
        </Button>
      ))}
    </div>
  );
}
