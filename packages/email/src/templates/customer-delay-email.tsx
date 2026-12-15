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

export type CustomerDelayEmailProps = {
  organizationName: string;
  /** The shipper's own reference for the load; null when none was recorded. */
  reference: string | null;
  /** City and region only, as the public tracking page shows the stop. */
  stopPlace: string;
  /** "Pickup" or "Drop-off". */
  stopKind: string;
  /** The new arrival estimate in the stop's zone: "9:20 AM MST, Wed, Nov 25". */
  etaText: string;
  /** The appointment window in the stop's zone; null when none was set. */
  windowText: string | null;
  /** A note from the dispatcher, shown as written; null without one. */
  message: string | null;
  /** A live tracking page made for this recipient; null when not included. */
  trackingUrl: string | null;
};

/**
 * Tells a customer contact that a load will reach a stop later than planned,
 * with the new estimate. Sent by a dispatcher, never automatically.
 */
export default function CustomerDelayEmail({
  organizationName,
  reference,
  stopPlace,
  stopKind,
  etaText,
  windowText,
  message,
  trackingUrl,
  logoUrl,
}: CustomerDelayEmailProps & EmailHeaderProps) {
  const shipment = reference ? `Shipment ${reference}` : "Your shipment";

  return (
    <Html>
      <Head />
      <Preview>{`${shipment} is now expected at ${stopPlace} at ${etaText}`}</Preview>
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
              Running behind schedule
            </Heading>
            <Text
              style={{ color: "#525252", fontSize: "15px", lineHeight: "1.6" }}
            >
              {shipment} is running late. {organizationName} now expects it at
              the {stopKind.toLowerCase()} in {stopPlace} at{" "}
              <strong style={{ color: "#171717" }}>{etaText}</strong>
              {windowText ? `, after the planned window of ${windowText}` : ""}.
              The estimate comes from the truck&apos;s current location and
              route.
            </Text>
            {message ? (
              <Text
                style={{
                  backgroundColor: "#f5f5f5",
                  borderRadius: "8px",
                  color: "#171717",
                  fontSize: "15px",
                  lineHeight: "1.6",
                  padding: "12px 16px",
                  whiteSpace: "pre-wrap",
                }}
              >
                {message}
              </Text>
            ) : null}
            {trackingUrl ? (
              <>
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
                  style={{
                    color: "#737373",
                    fontSize: "12px",
                    marginTop: "24px",
                  }}
                >
                  Anyone with this link can view the shipment, so only forward
                  it to people who need it. Or open this link:
                </Text>
                <Link href={trackingUrl}>{trackingUrl}</Link>
              </>
            ) : null}
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

CustomerDelayEmail.PreviewProps = {
  organizationName: "Northstar Logistics",
  reference: "PO-88412",
  stopPlace: "Denver, CO",
  stopKind: "Drop-off",
  etaText: "9:20 AM MST, Wed, Nov 25",
  windowText: "8:00 AM – 9:00 AM MST",
  message: "Weather closed I-70 near Vail; the driver is rerouting.",
  trackingUrl: "http://localhost:5173/t/preview-token",
  logoUrl: PREVIEW_LOGO_URL,
} satisfies CustomerDelayEmailProps & EmailHeaderProps;
