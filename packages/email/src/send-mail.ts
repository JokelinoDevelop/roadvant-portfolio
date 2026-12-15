import { EMAIL_LOGO_PATH } from "./components/email-header";
import {
  ApproachingStopMailNotAcceptedError,
  CustomerDelayMailNotAcceptedError,
  CancellationMailNotAcceptedError,
  NotificationMailNotAcceptedError,
  TrackingLinkMailNotAcceptedError,
} from "./email.exceptions";
import { readMailEnv } from "./env";
import { getMailTransporter } from "./nodemailer";
import {
  renderApproachingStopEmail,
  renderCustomerDelayEmail,
  renderDeliveryNotificationEmail,
  renderDriverCancellationEmail,
  renderOrganizationInvitationEmail,
  renderDriverRequestEmail,
  renderOtpEmail,
  renderResetPasswordEmail,
  renderTrackingLinkEmail,
  renderOrganizationNoticeEmail,
} from "./render";
import type { ApproachingStopEmailProps } from "./templates/approaching-stop-email";
import type { CustomerDelayEmailProps } from "./templates/customer-delay-email";
import type { DeliveryNotificationEmailProps } from "./templates/delivery-notification-email";
import type { DriverCancellationEmailProps } from "./templates/driver-cancellation-email";
import { driverRequestSubject } from "./templates/driver-request-email";
import type { DriverRequestEmailProps } from "./templates/driver-request-email";
import type { OrganizationInvitationEmailProps } from "./templates/organization-invitation-email";
import type { OrganizationNoticeEmailProps } from "./templates/organization-notice-email";
import type { TrackingLinkEmailProps } from "./templates/tracking-link-email";

/** Absolute URL of the header's lockup, served by the web app. */
function emailLogoUrl(): string {
  return new URL(EMAIL_LOGO_PATH, readMailEnv().WEB_APP_URL).href;
}

export async function sendMail(to: string, subject: string, html: string) {
  const info = await getMailTransporter().sendMail({
    html,
    subject,
    to,
  });

  return info;
}

export async function sendResetPasswordMail(to: string, resetUrl: string) {
  const html = await renderResetPasswordEmail(resetUrl, emailLogoUrl());

  return sendMail(to, "Reset your password", html);
}

export async function sendOrganizationInvitationMail(
  to: string,
  props: OrganizationInvitationEmailProps
) {
  const html = await renderOrganizationInvitationEmail(props, emailLogoUrl());

  return sendMail(to, `Join ${props.organizationName} on Roadvant`, html);
}

export async function sendDriverRequestMail(
  to: string,
  props: DriverRequestEmailProps
) {
  const html = await renderDriverRequestEmail(props, emailLogoUrl());

  return sendMail(
    to,
    driverRequestSubject(props.loadNumber, props.assigned),
    html
  );
}

export type OtpPurpose =
  | "forget-password"
  | "sign-in"
  | "email-verification"
  | "account-deletion"
  | "organization-deletion";

const otpSubjects: Record<OtpPurpose, string> = {
  "email-verification": "Verify your email",
  "forget-password": "Your password reset code",
  "sign-in": "Your sign-in code",
  "account-deletion": "Confirm deleting your Roadvant account",
  "organization-deletion": "Confirm deleting your organization",
};

export async function sendOtpMail(
  to: string,
  otp: string,
  purpose: OtpPurpose
) {
  const html = await renderOtpEmail(otp, purpose, emailLogoUrl());

  return sendMail(to, otpSubjects[purpose], html);
}

export async function sendDriverCancellationMail(
  to: string,
  props: DriverCancellationEmailProps
) {
  const html = await renderDriverCancellationEmail(props, emailLogoUrl());

  const info = await sendMail(
    to,
    `Driver cancelled load ${props.loadNumber}`,
    html
  );

  if (!info.accepted?.includes(to)) {
    throw new CancellationMailNotAcceptedError();
  }

  return info;
}

export async function sendTrackingLinkMail(
  to: string,
  props: TrackingLinkEmailProps
) {
  const html = await renderTrackingLinkEmail(props, emailLogoUrl());

  const info = await sendMail(
    to,
    `Track your shipment from ${props.organizationName}`,
    html
  );

  if (!info.accepted?.includes(to)) {
    throw new TrackingLinkMailNotAcceptedError();
  }

  return info;
}

/** "Arriving in about 30 minutes" to a tracking link's recipient. */
export async function sendApproachingStopMail(
  to: string,
  props: ApproachingStopEmailProps
) {
  const html = await renderApproachingStopEmail(props, emailLogoUrl());

  const info = await sendMail(
    to,
    `${props.reference ? `Shipment ${props.reference}` : "Your shipment"} is about 30 minutes away`,
    html
  );

  if (!info.accepted?.includes(to)) {
    throw new ApproachingStopMailNotAcceptedError();
  }

  return info;
}

/** A notification about a delivery; the subject leads with the load number. */
export async function sendDeliveryNotificationMail(
  to: string,
  props: DeliveryNotificationEmailProps
) {
  const html = await renderDeliveryNotificationEmail(props, emailLogoUrl());

  const info = await sendMail(to, `${props.loadNumber}: ${props.title}`, html);

  if (!info.accepted?.includes(to)) {
    throw new NotificationMailNotAcceptedError();
  }

  return info;
}

export async function sendOrganizationNoticeMail(
  to: string,
  subject: string,
  props: OrganizationNoticeEmailProps
) {
  const html = await renderOrganizationNoticeEmail(props, emailLogoUrl());

  return sendMail(to, subject, html);
}

/** A dispatcher's delay notice to a customer contact, with the new estimate. */
export async function sendCustomerDelayMail(
  to: string,
  props: CustomerDelayEmailProps
) {
  const html = await renderCustomerDelayEmail(props, emailLogoUrl());

  const info = await sendMail(
    to,
    `${props.reference ? `Shipment ${props.reference}` : "Your shipment"} is running late`,
    html
  );

  if (!info.accepted?.includes(to)) {
    throw new CustomerDelayMailNotAcceptedError();
  }

  return info;
}
