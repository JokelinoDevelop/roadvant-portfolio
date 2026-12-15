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

export type DriverRequestEmailProps = {
  organizationName: string;
  loadNumber: string;
  requestUrl: string;
  /** The driver was put on the load directly; there is nothing to accept. */
  assigned?: boolean;
};

export default function DriverRequestEmail({
  organizationName,
  loadNumber,
  requestUrl,
  assigned = false,
  logoUrl,
}: DriverRequestEmailProps & EmailHeaderProps) {
  return (
    <Html>
      <Head />
      <Preview>{driverRequestSubject(loadNumber, assigned)}</Preview>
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
              {assigned ? "New load assigned" : "Delivery tracking request"}
            </Heading>
            <Text
              style={{ color: "#525252", fontSize: "15px", lineHeight: "1.6" }}
            >
              {assigned
                ? `${organizationName} assigned you load ${loadNumber}.`
                : `${organizationName} requested tracking updates for load ${loadNumber}.`}
            </Text>
            <Button
              href={requestUrl}
              style={{
                backgroundColor: "#171717",
                borderRadius: "8px",
                color: "#ffffff",
                display: "inline-block",
                padding: "12px 20px",
                textDecoration: "none",
              }}
            >
              {assigned ? "Open load" : "Review request"}
            </Button>
            <Text
              style={{ color: "#737373", fontSize: "12px", marginTop: "24px" }}
            >
              Or open this link:
            </Text>
            <Link href={requestUrl}>{requestUrl}</Link>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

DriverRequestEmail.PreviewProps = {
  organizationName: "Northstar Logistics",
  loadNumber: "LOAD-1042",
  requestUrl: "http://localhost:5173/driver/requests/preview",
  logoUrl: PREVIEW_LOGO_URL,
} satisfies DriverRequestEmailProps & EmailHeaderProps;

/** The email's subject, also its inbox preview. */
export function driverRequestSubject(loadNumber: string, assigned = false) {
  return assigned
    ? `You were assigned load ${loadNumber}`
    : `Tracking request for load ${loadNumber}`;
}
