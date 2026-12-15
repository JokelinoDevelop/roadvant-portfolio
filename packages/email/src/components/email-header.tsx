import { Img } from "react-email";

/** The props every template takes for its header. */
export type EmailHeaderProps = {
  /** Absolute URL of the lockup PNG the web app serves (`emailLogoUrl()`). */
  logoUrl: string;
};

/**
 * The lockup in `apps/web/public/`, a copy of
 * `brand/exports/email/roadvant-lockup-email@2x.png`: the lockup with a soft
 * white halo, invisible on the white card. Mail clients that force dark mode
 * darken the card but not images, and without the halo the navy ink
 * disappears into the dark background.
 */
export const EMAIL_LOGO_PATH = "/roadvant-lockup-email@2x.png";

/** Example URL for the `email dev` previews: the web app's local dev server. */
export const PREVIEW_LOGO_URL = `http://localhost:5173${EMAIL_LOGO_PATH}`;

/**
 * The Roadvant lockup at the top of every email. The PNG is 2x (516×112), so
 * it stays sharp at its displayed 258×56. It is never a link: the
 * approaching-stop email carries no links at all.
 */
export function EmailHeader({ logoUrl }: EmailHeaderProps) {
  return (
    <Img
      alt="Roadvant"
      // Otherwise React's renderer adds a <link rel="preload"> for the image
      // to the head, which mail clients ignore.
      fetchPriority="low"
      height={56}
      src={logoUrl}
      // The lockup sits 10px inside the image; pull it onto the text edge.
      style={{ display: "block", margin: "0 0 16px -10px" }}
      width={258}
    />
  );
}
