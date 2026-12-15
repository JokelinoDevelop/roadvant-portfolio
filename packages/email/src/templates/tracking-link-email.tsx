import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from "react-email";

import { EmailHeader, PREVIEW_LOGO_URL } from "../components/email-header";
import type { EmailHeaderProps } from "../components/email-header";

export type TrackingLinkEmailProps = {
  organizationName: string;
  /** The shipper's own reference for the load; null when none was recorded. */
  reference: string | null;
  trackingUrl: string;
};

export default function TrackingLinkEmail({
  organizationName,
  reference,
  trackingUrl,
  logoUrl,
}: TrackingLinkEmailProps & EmailHeaderProps) {
  const shipment = reference ? `shipment ${reference}` : "your shipment";

  return (
    <Html>
      <Head />
      <Preview>{`Track ${shipment} live`}</Preview>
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
              Track {shipment}
            </Heading>
            <Text
              style={{ color: "#525252", fontSize: "15px", lineHeight: "1.6" }}
            >
              {organizationName} shared a live tracking page with you. Open it
              any time to see where the shipment is and when each stop was
              reached. No account is needed.
            </Text>
            <Button
              href={trackingUrl}
              style={{
                backgroundColor: "#171717",
                borderRadius: "8px",
                color: "#ffffff",
                display: "inline-block",
                padding: "12px 20px",
                textDecoration: "none",
              }}
            >
              Track shipment
            </Button>
            <Text
              style={{ color: "#737373", fontSize: "12px", marginTop: "24px" }}
            >
              Anyone with this link can view the shipment, so only forward it to
              people who need it. Or open this link:
            </Text>
            <Link href={trackingUrl}>{trackingUrl}</Link>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

TrackingLinkEmail.PreviewProps = {
  organizationName: "Northstar Logistics",
  reference: "PO-88412",
  trackingUrl: "http://localhost:5173/t/preview-token",
  logoUrl: PREVIEW_LOGO_URL,
} satisfies TrackingLinkEmailProps & EmailHeaderProps;
