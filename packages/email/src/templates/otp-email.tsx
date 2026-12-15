// oxlint-disable no-use-before-define
import * as React from "react";
import {
  Html,
  Head,
  Body,
  Container,
  Heading,
  Text,
  Hr,
  Preview,
  Section,
} from "react-email";

import { EmailHeader, PREVIEW_LOGO_URL } from "../components/email-header";
import type { EmailHeaderProps } from "../components/email-header";
import type { OtpPurpose } from "../send-mail";

type Props = {
  otp: string;
  purpose: OtpPurpose;
};

const purposeCopy: Record<
  Props["purpose"],
  { heading: string; preview: string; subtext: string }
> = {
  "email-verification": {
    heading: "Verify your email",
    preview: "Your verification code — expires in 5 minutes",
    subtext: "Use the code below to verify your email address.",
  },
  "forget-password": {
    heading: "Reset your password",
    preview: "Your password reset code — expires in 5 minutes",
    subtext:
      "Use the code below to reset your password. If you didn't request this, you can safely ignore this email.",
  },
  "sign-in": {
    heading: "Sign in to Roadvant",
    preview: "Your sign-in code — expires in 5 minutes",
    subtext: "Use the code below to sign in to your account.",
  },
  "account-deletion": {
    heading: "Confirm deleting your account",
    preview: "Your account deletion code — expires in 5 minutes",
    subtext:
      "Use the code below to confirm that you want to delete your Roadvant account. If you didn't ask for this, ignore this email and change your password.",
  },
  "organization-deletion": {
    heading: "Confirm deleting your organization",
    preview: "Your organization deletion code — expires in 5 minutes",
    subtext:
      "Use the code below to confirm scheduling your organization for deletion. If you didn't ask for this, ignore this email and change your password.",
  },
};

export default function OtpEmail({
  otp,
  purpose,
  logoUrl,
}: Props & EmailHeaderProps) {
  const copy = purposeCopy[purpose];

  return (
    <Html>
      <Head />
      <Preview>{copy.preview}</Preview>

      <Body style={body}>
        <Container style={container}>
          <div style={accentBar} />

          <Section style={main}>
            <EmailHeader logoUrl={logoUrl} />
            <Heading style={heading}>{copy.heading}</Heading>
            <Text style={subtext}>{copy.subtext}</Text>

            <div style={otpBox}>
              <Text style={otpCode}>{otp}</Text>
            </div>

            <Text style={expiry}>
              This code expires in <strong>5 minutes</strong>.
            </Text>

            <Hr style={hr} />

            <Text style={footerNote}>
              Didn’t request this? You can safely ignore this email.
            </Text>
          </Section>

          <div style={footerDivider} />

          <Section style={footer}>
            <Text style={footerMeta}>
              © {new Date().getFullYear()} Roadvant
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

OtpEmail.PreviewProps = {
  otp: "482913",
  purpose: "sign-in",
  logoUrl: PREVIEW_LOGO_URL,
} satisfies Props & EmailHeaderProps;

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

const accentBar: React.CSSProperties = {
  background: "linear-gradient(90deg, #171717 0%, #404040 100%)",
  height: "5px",
};

const main: React.CSSProperties = {
  padding: "24px 36px 32px",
};

const heading: React.CSSProperties = {
  color: "#0a0a0a",
  fontSize: "24px",
  fontWeight: 700,
  letterSpacing: "-0.5px",
  lineHeight: "1.2",
  margin: "0 0 12px",
};

const subtext: React.CSSProperties = {
  color: "#525252",
  fontSize: "15px",
  lineHeight: "1.6",
  margin: "0 0 28px",
};

const otpBox: React.CSSProperties = {
  backgroundColor: "#f5f5f5",
  border: "1px solid #e5e5e5",
  borderRadius: "12px",
  margin: "0 0 20px",
  padding: "20px",
  textAlign: "center",
};

const otpCode: React.CSSProperties = {
  color: "#0a0a0a",
  fontFamily: "monospace",
  fontSize: "36px",
  fontWeight: 700,
  letterSpacing: "8px",
  margin: 0,
};

const expiry: React.CSSProperties = {
  color: "#737373",
  fontSize: "13px",
  lineHeight: "1.5",
  margin: "0 0 28px",
};

const hr: React.CSSProperties = {
  border: "none",
  borderTop: "1px solid #e5e5e5",
  margin: "0 0 20px",
};

const footerNote: React.CSSProperties = {
  color: "#a3a3a3",
  fontSize: "12px",
  lineHeight: "1.6",
  margin: 0,
};

const footerDivider: React.CSSProperties = {
  borderTop: "1px solid #e5e5e5",
};

const footer: React.CSSProperties = {
  backgroundColor: "#fafafa",
  padding: "20px 36px 28px",
};

const footerMeta: React.CSSProperties = {
  color: "#d4d4d4",
  fontSize: "11px",
  margin: 0,
};
