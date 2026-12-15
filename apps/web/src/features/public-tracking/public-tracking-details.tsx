import { Mail, Phone } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import type { PublicTracking } from "./public-tracking-progress";

type PublicTrackingDetailsProps = {
  organizationName: string;
  reference: string | null;
  contact: PublicTracking["contact"];
};

/** The shipper's own reference and who to ask about the shipment. */
export function PublicTrackingDetails({
  organizationName,
  reference,
  contact,
}: PublicTrackingDetailsProps) {
  return (
    <Card variant="panel">
      <div className="divide-border divide-y">
        {reference ? (
          <DetailsSection title="Shipment">
            <dl className="grid grid-cols-2 gap-x-3 text-sm">
              <dt className="text-muted-foreground">Your reference</dt>
              <dd className="font-mono break-all">{reference}</dd>
            </dl>
          </DetailsSection>
        ) : null}
        <DetailsSection title="Questions">
          <p className="text-muted-foreground text-sm">
            {organizationName} runs this shipment
            {reference ? (
              <>
                . Quote{" "}
                <span className="text-foreground font-mono">
                  {reference}
                </span>{" "}
                when you get in touch
              </>
            ) : null}
            .
          </p>
          {contact.phone || contact.email ? (
            <div className="flex flex-col gap-2">
              {contact.phone ? (
                <Button
                  nativeButton={false}
                  render={
                    <a
                      aria-label={`Call ${contact.phone}`}
                      href={`tel:${contact.phone}`}
                    />
                  }
                  variant="outline"
                >
                  <Phone aria-hidden="true" />
                  Call {contact.phone}
                </Button>
              ) : null}
              {contact.email ? (
                <Button
                  nativeButton={false}
                  render={
                    <a
                      aria-label={`Email ${contact.email}`}
                      href={`mailto:${contact.email}`}
                    />
                  }
                  variant="outline"
                >
                  <Mail aria-hidden="true" />
                  <span className="truncate">{contact.email}</span>
                </Button>
              ) : null}
            </div>
          ) : null}
        </DetailsSection>
      </div>
    </Card>
  );
}

type DetailsSectionProps = { title: string; children: ReactNode };

function DetailsSection({ title, children }: DetailsSectionProps) {
  return (
    <section className="flex flex-col gap-3 px-5.5 py-4.5">
      <h2 className="text-muted-foreground text-caps font-medium uppercase">
        {title}
      </h2>
      {children}
    </section>
  );
}
