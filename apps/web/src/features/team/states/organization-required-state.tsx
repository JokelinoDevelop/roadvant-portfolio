import { Building2, ChevronDown, UsersRound } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useSidebar } from "@/components/ui/sidebar";

import { openOrganizationPicker } from "./open-organization-picker";

export function OrganizationRequiredState() {
  const { isMobile, open, openMobile, setOpen, setOpenMobile } = useSidebar();
  const [shouldOpenPicker, setShouldOpenPicker] = useState(false);

  useEffect(() => {
    if (!shouldOpenPicker) {
      return;
    }

    if (isMobile && !openMobile) {
      setOpenMobile(true);

      return;
    }

    if (!(isMobile || open)) {
      setOpen(true);

      return;
    }

    const animationFrame = requestAnimationFrame(() => {
      openOrganizationPicker();
      setShouldOpenPicker(false);
    });

    return () => cancelAnimationFrame(animationFrame);
  }, [isMobile, open, openMobile, setOpen, setOpenMobile, shouldOpenPicker]);

  return (
    <div className="bg-card relative isolate flex min-h-[calc(100svh-6rem)] items-center justify-center overflow-hidden rounded-xl border px-6 py-16">
      <div
        aria-hidden="true"
        className="via-border absolute inset-x-12 top-0 h-px bg-linear-to-r from-transparent to-transparent"
      />
      <div
        aria-hidden="true"
        className="bg-muted/70 absolute -top-24 left-1/2 size-80 -translate-x-1/2 rounded-full blur-3xl"
      />

      <div className="relative flex w-full max-w-lg flex-col items-center text-center">
        <div className="relative mb-10 h-24 w-32" aria-hidden="true">
          <div className="bg-background/80 text-muted-foreground absolute top-5 left-0 flex size-16 -rotate-6 items-center justify-center rounded-2xl border shadow-xs backdrop-blur-sm">
            <UsersRound className="size-7" strokeWidth={1.5} />
          </div>
          <div className="bg-foreground text-background absolute top-0 right-0 flex size-20 rotate-3 items-center justify-center rounded-2xl border shadow-lg">
            <Building2 className="size-9" strokeWidth={1.5} />
          </div>
          <div className="border-card bg-success absolute bottom-0 left-11 size-3 rounded-full border-2" />
        </div>

        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Choose an organization
        </h1>
        <p className="text-muted-foreground mt-4 max-w-md text-base leading-7 text-pretty">
          Team members are grouped by organization. Select the organization you
          want to manage to load its team.
        </p>

        <Button
          className="mt-8 min-w-48"
          onClick={() => setShouldOpenPicker(true)}
          size="lg"
        >
          <Building2 />
          Choose organization
          <ChevronDown className="ml-1" />
        </Button>

        <p className="text-muted-foreground mt-4 text-sm">
          You can switch organizations at any time.
        </p>
      </div>
    </div>
  );
}
