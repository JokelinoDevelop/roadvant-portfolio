import { PUBLIC_APP_URL } from "astro:env/client";

const appUrl = PUBLIC_APP_URL.replace(/\/$/u, "");

/** Pages that live in the web app, not on this site. */
export const appLinks = {
  privacy: `${appUrl}/legal/privacy`,
  register: `${appUrl}/register`,
  signIn: `${appUrl}/`,
  terms: `${appUrl}/legal/terms`,
} as const;
