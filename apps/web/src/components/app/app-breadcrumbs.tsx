import { Link, useMatches } from "@tanstack/react-router";
import { Fragment } from "react";
import type { ReactElement, ReactNode } from "react";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

declare module "@tanstack/react-router" {
  // Must stay an `interface` — module augmentation works by declaration
  // merging, which a type alias can't do.
  // oxlint-disable-next-line typescript/consistent-type-definitions
  interface StaticDataRouteOption {
    /**
     * Label for this route in the breadcrumb trail. Routes without one — the
     * root and pathless layouts — are skipped, so the trail follows the URL the
     * user sees rather than the route tree.
     */
    crumb?: string;
  }
}

type AppBreadcrumbsProps = {
  /** Replaces the current page's static label, e.g. with a load number. */
  current?: ReactNode;
  /**
   * A link crumb before the current page, for pages whose parent is not a
   * route above them, e.g. back to the list with its filters kept. Several
   * make a deeper trail: Dispatch board › CRF-10492 › Tracking.
   */
  parent?: ReactElement | ReactElement[];
};

export function AppBreadcrumbs({ current, parent }: AppBreadcrumbsProps) {
  const matches = useMatches();

  const crumbs = matches.filter((match) => match.staticData.crumb);

  if (crumbs.length === 0 || (crumbs.length === 1 && !parent && !current)) {
    return null;
  }

  return (
    // A phone keeps only the current page; the sidebar and Back go up.
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="max-md:flex-nowrap">
        {crumbs.map((match, index) => {
          const isCurrentPage = index === crumbs.length - 1;

          return (
            <Fragment key={match.id}>
              {isCurrentPage && parent
                ? [parent].flat().map((link, linkIndex) => (
                    // oxlint-disable-next-line react/no-array-index-key -- the trail is fixed per page
                    <Fragment key={linkIndex}>
                      <BreadcrumbItem className="max-md:hidden">
                        <BreadcrumbLink render={link} />
                      </BreadcrumbItem>
                      <BreadcrumbSeparator className="max-md:hidden" />
                    </Fragment>
                  ))
                : null}
              <BreadcrumbItem
                className={isCurrentPage ? "min-w-0" : "max-md:hidden"}
              >
                {isCurrentPage ? (
                  <BreadcrumbPage className="block truncate">
                    {current ?? match.staticData.crumb}
                  </BreadcrumbPage>
                ) : (
                  <BreadcrumbLink
                    render={
                      <Link to={match.pathname}>{match.staticData.crumb}</Link>
                    }
                  />
                )}
              </BreadcrumbItem>

              {isCurrentPage ? null : (
                <BreadcrumbSeparator className="max-md:hidden" />
              )}
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
