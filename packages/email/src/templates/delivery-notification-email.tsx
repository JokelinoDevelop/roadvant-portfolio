import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from "react-email";

import { EmailHeader, PREVIEW_LOGO_URL } from "../components/email-header";
import type { EmailHeaderProps } from "../components/email-header";

export type DeliveryNotificationEmailProps = {
  /** A short headline, such as "Request declined". */
  title: string;
  /** The notification's sentence, the same one the web inbox shows. */
  sentence: string;
  loadNumber: string;
  deliveryUrl: string;
  /** Where the recipient changes which notifications they get by email. */
  settingsUrl: string;
};

/** One notification about a delivery, for a member of the broker's team. */
export default function DeliveryNotificationEmail({
  title,
  sentence,
  loadNumber,
  deliveryUrl,
  settingsUrl,
  logoUrl,
}: DeliveryNotificationEmailProps & EmailHeaderProps) {
  return (
    <Html>
      <Head />
      <Preview>{sentence}</Preview>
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
            <Text
              style={{ color: "#737373", fontSize: "13px", margin: "0 0 4px" }}
            >
              Load {loadNumber}
            </Text>
            <Heading style={{ color: "#171717", fontSize: "24px", margin: 0 }}>
              {title}
            </Heading>
            <Text
              style={{ color: "#525252", fontSize: "15px", lineHeight: "1.6" }}
            >
              {sentence}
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
              Open delivery
            </Button>
            <Hr style={{ borderColor: "#e5e5e5", margin: "32px 0 16px" }} />
            <Text style={{ color: "#737373", fontSize: "12px", margin: 0 }}>
              You get this because email is on for this notification.{" "}
              <Link href={settingsUrl} style={{ color: "#525252" }}>
                Change notification settings
              </Link>
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

DeliveryNotificationEmail.PreviewProps = {
  title: "Request declined",
  sentence: "Marcus Reed declined the request for load LOAD-1042.",
  loadNumber: "LOAD-1042",
  deliveryUrl: "http://localhost:5173/deliveries/preview",
  settingsUrl: "http://localhost:5173/settings/notifications",
  logoUrl: PREVIEW_LOGO_URL,
} satisfies DeliveryNotificationEmailProps & EmailHeaderProps;
