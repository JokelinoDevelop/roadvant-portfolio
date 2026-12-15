import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { MapPanel } from "./map-panel";

type MapHeroProps = {
  /**
   * The map; it fills the panel behind the text from `md` up. Null leaves
   * the plain navy panel, for a route with nothing to place on a map.
   */
  map: ReactNode;
  /** The white card that states the one thing that matters now. */
  card: ReactNode;
  /** The headline block on the left: badges, title, one line of facts. */
  children: ReactNode;
  "aria-label": string;
  className?: string;
};

/**
 * A map-led header: the dark map fills the panel, the headline sits on its
 * darkened left side and a white card floats on the right. On a phone the
 * map becomes a strip at the top with the headline and card under it. A map
 * inside frames itself around the headline and card with
 * `mapHeaderFreeAreas`.
 */
export function MapHero({
  map,
  card,
  children,
  "aria-label": ariaLabel,
  className,
}: MapHeroProps) {
  return (
    <MapPanel className={cn("rounded-[18px] text-white", className)}>
      <section
        aria-label={ariaLabel}
        className="flex flex-col md:min-h-[336px]"
        data-map-hero=""
      >
        {map ? (
          <div className="relative h-44 shrink-0 md:absolute md:inset-0 md:h-auto">
            {map}
            {/* Fades the map into the panel under the text: down on a phone,
                from the left on wider screens. */}
            <div
              aria-hidden="true"
              className="to-map md:from-map/95 md:via-map/70 pointer-events-none absolute inset-0 bg-linear-to-b from-transparent from-55% md:bg-linear-to-r md:from-0% md:via-30% md:to-transparent md:to-48%"
            />
          </div>
        ) : null}
        <div
          className={cn(
            "pointer-events-none relative flex flex-1 flex-col gap-4 p-4 md:flex-row md:flex-wrap md:items-stretch md:p-5",
            map ? "pt-1" : "pt-5"
          )}
        >
          {/* Left without pointer events so the map behind stays draggable. */}
          <div
            className="flex min-w-0 flex-col md:flex-[999_1_340px]"
            data-map-hero-headline=""
          >
            {children}
          </div>
          <div
            className="bg-card text-card-foreground shadow-dialog pointer-events-auto flex flex-col gap-3.5 rounded-xl p-5 md:max-w-[404px] md:flex-[1_1_350px] md:self-center"
            data-map-hero-card=""
          >
            {card}
          </div>
        </div>
      </section>
    </MapPanel>
  );
}

type MapHeroTitleProps = { children: ReactNode };

/** The route as the hero's headline: "Ontario, CA → Phoenix, AZ". */
export function MapHeroTitle({ children }: MapHeroTitleProps) {
  return (
    <h1 className="text-hero [&_[data-slot=arrow]]:text-map-muted mt-2.5 font-semibold text-balance break-words">
      {children}
    </h1>
  );
}

type MapHeroMetaProps = { children: ReactNode };

/** "In transit" beside the hero's badge. */
export function MapHeroMeta({ children }: MapHeroMetaProps) {
  return <span className="text-map-foreground text-control">{children}</span>;
}

type MapHeroFigureProps = {
  /** `late` is red and `done` teal, as time state colours. */
  tone?: "default" | "late" | "done";
  children: ReactNode;
};

/** The big figure in the hero card: "Delivered", "2h 5m late". */
export function MapHeroFigure({
  tone = "default",
  children,
}: MapHeroFigureProps) {
  return (
    <p
      className={cn(
        "text-display mt-1 font-semibold",
        tone === "late" && "text-destructive-text",
        tone === "done" && "text-success-text"
      )}
    >
      {children}
    </p>
  );
}
