// oxlint-disable no-use-before-define
import * as React from "react";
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

export type OrganizationInvitationEmailProps = {
  invitationUrl: string;
  inviterName: string;
  organizationName: string;
};

export default function OrganizationInvitationEmail({
  invitationUrl,
  inviterName,
  organizationName,
  logoUrl,
}: OrganizationInvitationEmailProps & EmailHeaderProps) {
  return (
    <Html>
      <Head />
      <Preview>{`Join ${organizationName} on Roadvant`}</Preview>
      <Body style={body}>
        <Container style={container}>
          <Section style={main}>
            <EmailHeader logoUrl={logoUrl} />
            <Heading style={heading}>You have been invited</Heading>
            <Text style={copy}>
              {inviterName} invited you to join {organizationName} as a member.
            </Text>
            <Button href={invitationUrl} style={button}>
              Review invitation
            </Button>
            <Text style={fallback}>Or copy this link:</Text>
            <Link href={invitationUrl}>{invitationUrl}</Link>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

OrganizationInvitationEmail.PreviewProps = {
  invitationUrl: "http://localhost:5173/accept-invitation?invitationId=preview",
  inviterName: "Olivia Bennett",
  organizationName: "Northstar Logistics",
  logoUrl: PREVIEW_LOGO_URL,
} satisfies OrganizationInvitationEmailProps & EmailHeaderProps;

const body: React.CSSProperties = {
  backgroundColor: "#f5f5f5",
  fontFamily: "Outfit, 'Helvetica Neue', Arial, sans-serif",
  margin: 0,
  padding: "48px 16px",
};

const container: React.CSSProperties = {
  backgroundColor: "#ffffff",
  borderRadius: "20px",
  boxShadow: "0 2px 12px rgba(0, 0, 0, 0.08)",
  margin: "0 auto",
  maxWidth: "560px",
  overflow: "hidden",
};

const main: React.CSSProperties = {
  padding: "36px",
};

const heading: React.CSSProperties = {
  color: "#0a0a0a",
  fontSize: "24px",
  fontWeight: 700,
  letterSpacing: "-0.5px",
  lineHeight: "1.2",
  margin: "0 0 12px",
};

const copy: React.CSSProperties = {
  color: "#525252",
  fontSize: "15px",
  lineHeight: "1.6",
  margin: "0 0 28px",
};

const button: React.CSSProperties = {
  background: "linear-gradient(135deg, #171717 0%, #404040 100%)",
  borderRadius: "12px",
  color: "#ffffff",
  display: "inline-block",
  fontSize: "15px",
  fontWeight: 600,
  letterSpacing: "0.1px",
  padding: "14px 28px",
  textDecoration: "none",
};

const fallback: React.CSSProperties = {
  color: "#a3a3a3",
  fontSize: "12px",
  margin: "28px 0 8px",
};
