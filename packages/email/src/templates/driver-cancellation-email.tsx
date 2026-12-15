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

export type DriverCancellationEmailProps = {
  driverName: string;
  driverEmail: string;
  cancelledAt: string;
  loadNumber: string;
  deliveryUrl: string;
};

export default function DriverCancellationEmail({
  driverName,
  driverEmail,
  cancelledAt,
  loadNumber,
  deliveryUrl,
  logoUrl,
}: DriverCancellationEmailProps & EmailHeaderProps) {
  return (
    <Html>
      <Head />
      <Preview>{`Driver cancellation for load ${loadNumber}`}</Preview>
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
              Driver assignment cancelled
            </Heading>
            <Text
              style={{ color: "#525252", fontSize: "15px", lineHeight: "1.6" }}
            >
              {driverName} ({driverEmail}) cancelled their assignment for load{" "}
              {loadNumber} at {cancelledAt} (UTC).
            </Text>
            <Text
              style={{ color: "#525252", fontSize: "15px", lineHeight: "1.6" }}
            >
              This delivery is awaiting a driver. Please assign another driver.
              Sign in to Roadvant to review the delivery. This informational
              email may be repeated if delivery could not be confirmed.
            </Text>
            <Button
              href={deliveryUrl}
              style={{
                backgroundColor: "#171717",
                borderRadius: "8px",
                color: "#ffffff",
                display: "inline-block",
                padding: "12px 20px",
                textDecoration: "none",
              }}
            >
              Review delivery
            </Button>
            <Text
              style={{ color: "#737373", fontSize: "12px", marginTop: "24px" }}
            >
              Or open this link:
            </Text>
            <Link href={deliveryUrl}>{deliveryUrl}</Link>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

DriverCancellationEmail.PreviewProps = {
  driverName: "Marcus Reed",
  driverEmail: "marcus.reed@example.com",
  cancelledAt: "2026-11-25T14:30:00.000Z",
  loadNumber: "LOAD-1042",
  deliveryUrl: "http://localhost:5173/deliveries/preview",
  logoUrl: PREVIEW_LOGO_URL,
} satisfies DriverCancellationEmailProps & EmailHeaderProps;
