import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Text,
} from "react-email";

import { EmailHeader, PREVIEW_LOGO_URL } from "../components/email-header";
import type { EmailHeaderProps } from "../components/email-header";

export type ApproachingStopEmailProps = {
  organizationName: string;
  /** The shipper's own reference for the load; null when none was recorded. */
  reference: string | null;
  /** City and region only, as the public tracking page shows the stop. */
  stopPlace: string;
};

/**
 * Sent to a tracking link's recipient when the truck is about 30 minutes
 * from a stop. The link itself is never stored, so the email points to the
 * one sent earlier instead of repeating it.
 */
export default function ApproachingStopEmail({
  organizationName,
  reference,
  stopPlace,
  logoUrl,
}: ApproachingStopEmailProps & EmailHeaderProps) {
  const shipment = reference ? `Shipment ${reference}` : "Your shipment";

  return (
    <Html>
      <Head />
      <Preview>{`${shipment} is about 30 minutes from ${stopPlace}`}</Preview>
      <Body
        style={{
          backgroundColor: "#f5f5f5",
          fontFamily: "Arial, sans-serif",
          margin: 0,
          padding: "40px 16px",
        }}
      >
        <Container
          style={{
            backgroundColor: "#ffffff",
            borderRadius: "12px",
            margin: "0 auto",
            maxWidth: "560px",
            padding: "32px",
          }}
        >
          <Section>
            <EmailHeader logoUrl={logoUrl} />
            <Heading style={{ color: "#171717", fontSize: "24px" }}>
              Arriving in about 30 minutes
            </Heading>
            <Text
              style={{ color: "#525252", fontSize: "15px", lineHeight: "1.6" }}
            >
              {shipment} is about 30 minutes from {stopPlace}, based on the
              truck&apos;s current location and route. Traffic and stops on the
              way can change this.
            </Text>
            <Text
              style={{ color: "#525252", fontSize: "15px", lineHeight: "1.6" }}
            >
              Follow it live on the tracking page {organizationName} shared with
              you earlier: open the link in that email.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

ApproachingStopEmail.PreviewProps = {
  organizationName: "Northstar Logistics",
  reference: "PO-88412",
  stopPlace: "Denver, CO",
  logoUrl: PREVIEW_LOGO_URL,
} satisfies ApproachingStopEmailProps & EmailHeaderProps;
