import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { BrandLogo } from "@/components/brand-logo";

import { formatEffectiveDate } from "./format-effective-date";

export type LegalSection = {
  id: string;
  title: string;
  content: ReactNode;
};

type LegalLayoutProps = {
  title: string;
  /**
   * The document's version, which is its effective date (`YYYY-MM-DD`);
   * absent for help pages that are not agreements.
   */
  version?: string;
  intro: ReactNode;
  sections: LegalSection[];
};

/**
 * A public legal document: plain server-rendered text with a table of
 * contents of in-page links, so it reads the same without a session or
 * JavaScript.
 */
export function LegalLayout({
  title,
  version,
  intro,
  sections,
}: LegalLayoutProps) {
  return (
    <div className="bg-background text-foreground min-h-svh">
      <header className="relative h-16 border-b">
        <Link aria-label="Roadvant home" to="/">
          <BrandLogo className="top-5 left-4 sm:left-6" />
        </Link>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        {version ? (
          <p className="text-muted-foreground mt-2">
            Effective {formatEffectiveDate(version)}
          </p>
        ) : null}

        <div className="legal-prose mt-8">{intro}</div>

        <nav
          aria-labelledby="legal-contents"
          className="bg-muted/40 mt-8 rounded-lg border p-5"
        >
          <h2 className="font-semibold" id="legal-contents">
            Contents
          </h2>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5">
            {sections.map((section) => (
              <li key={section.id}>
                <a
                  className="underline-offset-4 hover:underline"
                  href={`#${section.id}`}
                >
                  {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        {sections.map((section, index) => (
          <section
            aria-labelledby={section.id}
            className="legal-prose mt-10 scroll-mt-6"
            key={section.id}
          >
            <h2
              className="text-xl font-semibold tracking-tight"
              id={section.id}
            >
              {index + 1}. {section.title}
            </h2>
            {section.content}
          </section>
        ))}
      </main>

      <footer className="border-t">
        <nav
          aria-label="Legal documents"
          className="text-muted-foreground mx-auto flex w-full max-w-3xl flex-wrap gap-x-6 gap-y-2 px-4 py-6 text-sm sm:px-6"
        >
          <Link className="hover:text-foreground" to="/legal/terms">
            Terms of Service
          </Link>
          <Link className="hover:text-foreground" to="/legal/privacy">
            Privacy Policy
          </Link>
          <Link className="hover:text-foreground" to="/legal/dpa">
            Data Processing Agreement
          </Link>
        </nav>
      </footer>
    </div>
  );
}
