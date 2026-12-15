import {
  Body,
  Button,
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

export type OrganizationNoticeEmailProps = {
  heading: string;
  /** Plain paragraphs, shown in order. */
  paragraphs: string[];
  /** An optional button into the web app. */
  action?: { label: string; url: string };
};

/**
 * A short account notice about an organization: its data export is ready,
 * or its deletion was scheduled, is coming up, or was cancelled.
 */
export default function OrganizationNoticeEmail({
  heading,
  paragraphs,
  action,
  logoUrl,
}: OrganizationNoticeEmailProps & EmailHeaderProps) {
  return (
    <Html>
      <Head />
      <Preview>{heading}</Preview>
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
              {heading}
            </Heading>
            {paragraphs.map((paragraph) => (
              <Text
                key={paragraph}
                style={{
                  color: "#525252",
                  fontSize: "15px",
                  lineHeight: "1.6",
                }}
              >
                {paragraph}
              </Text>
            ))}
            {action ? (
              <Button
                href={action.url}
                style={{
                  backgroundColor: "#171717",
                  borderRadius: "8px",
                  color: "#ffffff",
                  display: "inline-block",
                  padding: "12px 20px",
                  textDecoration: "none",
                }}
              >
                {action.label}
              </Button>
            ) : null}
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

OrganizationNoticeEmail.PreviewProps = {
  heading: "Your organization is scheduled for deletion",
  paragraphs: [
    "Olivia Bennett scheduled Northstar Logistics for deletion. Its deliveries, customers and documents will be erased in 30 days.",
    "An owner can cancel the deletion from the organization settings until then.",
  ],
  action: {
    label: "Open organization settings",
    url: "http://localhost:5173/settings/organization",
  },
  logoUrl: PREVIEW_LOGO_URL,
} satisfies OrganizationNoticeEmailProps & EmailHeaderProps;
