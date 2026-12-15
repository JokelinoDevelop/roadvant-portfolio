import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";

import { BrandMark } from "@/components/brand-mark";
import { cn } from "@/lib/utils";

type AuthSplitLayoutProps = {
  children: ReactNode;
  /**
   * Names the page inside the layout. When it changes, the new page fades in
   * while the photo stays put. The sign-in routes share one layout and pass
   * their path; a page that owns its layout leaves it out.
   */
  pageKey?: string;
};

/**
 * Every signed-out page: the road photo with the brand and headline on the
 * left, the form on the warm canvas on the right. The form hangs from a fixed
 * height rather than sitting centred, so its heading stays where it is from
 * page to page and when an error appears. Below `lg` the photo steps aside
 * and the brand sits above the form.
 */
export function AuthSplitLayout({ children, pageKey }: AuthSplitLayoutProps) {
  return (
    <div className="bg-muted text-foreground min-h-svh lg:grid lg:grid-cols-[minmax(0,1.03fr)_minmax(0,1fr)]">
      <AuthPhotoPanel />
      <main className="flex min-h-svh flex-col items-center px-6">
        <div className="flex w-full max-w-100 flex-col gap-6 pt-10 pb-10 lg:pt-36">
          <AuthBrand className="mb-2 lg:hidden" />
          <div
            className="motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1 flex flex-col gap-6 motion-safe:duration-300"
            key={pageKey}
          >
            {children}
          </div>
        </div>
        <AuthFooter />
      </main>
    </div>
  );
}

function AuthPhotoPanel() {
  return (
    <aside className="bg-map relative hidden overflow-hidden text-white lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col lg:p-11">
      <picture>
        <source
          sizes="(min-width: 1024px) 150vh, 1px"
          srcSet="/photo-signin-960.webp 960w, /photo-signin-1600.webp 1600w, /photo-signin-2400.webp 2400w"
          type="image/webp"
        />
        <img
          alt="A semi truck on a two-lane highway at dusk with its lights on"
          className="absolute inset-0 size-full object-cover object-[76%_50%]"
          decoding="async"
          height={1067}
          src="/photo-signin-1600.jpg"
          width={1600}
        />
      </picture>
      {/* Darkens the top behind the brand and the bottom behind the headline. */}
      <div
        aria-hidden="true"
        className="from-map/50 via-map/5 to-map/90 absolute inset-0 bg-linear-to-b via-30%"
      />
      <AuthBrand className="relative" onPhoto />
      <SampleLoadCard />
      <p className="text-hero motion-safe:animate-rise-in motion-safe:animation-duration-600 relative mt-6 max-w-110 font-semibold text-balance motion-safe:delay-250">
        Every load, from booked to delivered.
      </p>
    </aside>
  );
}

/**
 * A glimpse of the product over the photo: one made-up load on its way, in
 * the glass the live map uses. Decorative, so hidden from assistive tech.
 */
function SampleLoadCard() {
  return (
    <div
      aria-hidden="true"
      className="bg-map-overlay motion-safe:animate-rise-in motion-safe:animation-duration-600 relative mt-auto w-full max-w-88 rounded-xl border border-white/18 p-4 shadow-lg backdrop-blur-md motion-safe:delay-150"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-map-muted text-control font-mono">L-48213</span>
        <span className="text-map-on-time text-control flex items-center gap-1.5 font-medium">
          <span className="bg-map-on-time motion-safe:animate-live-pulse size-1.5 rounded-full" />
          On time
        </span>
      </div>
      <p className="mt-2.5 flex items-center gap-2 text-sm font-medium">
        Dallas, TX
        <ArrowRight className="text-map-muted size-3.5" />
        Memphis, TN
      </p>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/15">
        {/* The truck's progress draws once, after the card has landed. */}
        <div className="bg-map-on-time motion-safe:animate-grow-x motion-safe:animation-duration-1100 h-full w-[64%] origin-left rounded-full motion-safe:delay-500" />
      </div>
      <div className="text-map-muted text-meta mt-2.5 flex items-center justify-between gap-3">
        <span>Picked up 8:10 AM</span>
        <span>Arrives 4:20 PM</span>
      </div>
    </div>
  );
}

type AuthBrandProps = {
  /**
   * On the photo, which is dark in both themes: white text and a navy tile
   * that does not follow the theme.
   */
  onPhoto?: boolean;
  className?: string;
};

function AuthBrand({ onPhoto = false, className }: AuthBrandProps) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <BrandMark
        className={cn(
          onPhoto && "from-map to-map text-white ring-1 ring-white/20"
        )}
      />
      <span
        className={cn(
          "text-dialog-title font-semibold",
          onPhoto && "text-white"
        )}
      >
        Roadvant
      </span>
    </div>
  );
}

const authFooterLinkClassName =
  "hover:text-foreground focus-visible:outline-ring hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2";

/** The quiet last line of every signed-out page. */
function AuthFooter() {
  return (
    <footer className="text-subtle-foreground mt-auto flex w-full max-w-100 flex-wrap items-center gap-x-4 gap-y-1 pb-6 text-xs">
      <a
        className={authFooterLinkClassName}
        href="/legal/terms"
        rel="noopener"
        target="_blank"
      >
        Terms
      </a>
      <a
        className={authFooterLinkClassName}
        href="/legal/privacy"
        rel="noopener"
        target="_blank"
      >
        Privacy
      </a>
      <span className="ml-auto hidden lg:inline">
        Photo: Josiah Farrow, Unsplash
      </span>
    </footer>
  );
}

type AuthHeadingProps = {
  title: ReactNode;
  description?: ReactNode;
};

/** The page's heading over the form: "Sign in", one line under it. */
export function AuthHeading({ title, description }: AuthHeadingProps) {
  return (
    <div>
      <h1 className="text-title font-semibold">{title}</h1>
      {description ? (
        <p className="text-muted-foreground mt-1.5 text-sm">{description}</p>
      ) : null}
    </div>
  );
}

type AuthFootnoteProps = { children: ReactNode };

/** Small centred text under the form: "New to Roadvant? Create an account". */
export function AuthFootnote({ children }: AuthFootnoteProps) {
  return (
    <p className="text-muted-foreground text-center text-sm">{children}</p>
  );
}

/** The accent link style used across the signed-out pages. */
export const authLinkClassName =
  "text-primary-text font-medium hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
