import { pretty, render } from "react-email";

import type { OtpPurpose } from "./send-mail";
import ApproachingStopEmail from "./templates/approaching-stop-email";
import type { ApproachingStopEmailProps } from "./templates/approaching-stop-email";
import CustomerDelayEmail from "./templates/customer-delay-email";
import type { CustomerDelayEmailProps } from "./templates/customer-delay-email";
import DeliveryNotificationEmail from "./templates/delivery-notification-email";
import type { DeliveryNotificationEmailProps } from "./templates/delivery-notification-email";
import DriverCancellationEmail from "./templates/driver-cancellation-email";
import type { DriverCancellationEmailProps } from "./templates/driver-cancellation-email";
import DriverRequestEmail from "./templates/driver-request-email";
import type { DriverRequestEmailProps } from "./templates/driver-request-email";
import OrganizationInvitationEmail from "./templates/organization-invitation-email";
import type { OrganizationInvitationEmailProps } from "./templates/organization-invitation-email";
import OrganizationNoticeEmail from "./templates/organization-notice-email";
import type { OrganizationNoticeEmailProps } from "./templates/organization-notice-email";
import OtpEmail from "./templates/otp-email";
import ResetPasswordEmail from "./templates/reset-password-email";
import TrackingLinkEmail from "./templates/tracking-link-email";
import type { TrackingLinkEmailProps } from "./templates/tracking-link-email";

export async function renderResetPasswordEmail(
  resetUrl: string,
  logoUrl: string
) {
  return await pretty(
    await render(<ResetPasswordEmail logoUrl={logoUrl} resetUrl={resetUrl} />)
  );
}

export async function renderOtpEmail(
  otp: string,
  purpose: OtpPurpose,
  logoUrl: string
) {
  return await pretty(
    await render(<OtpEmail logoUrl={logoUrl} otp={otp} purpose={purpose} />)
  );
}

export async function renderOrganizationInvitationEmail(
  props: OrganizationInvitationEmailProps,
  logoUrl: string
) {
  return await pretty(
    await render(<OrganizationInvitationEmail {...props} logoUrl={logoUrl} />)
  );
}

export async function renderDriverRequestEmail(
  props: DriverRequestEmailProps,
  logoUrl: string
) {
  return await pretty(
    await render(<DriverRequestEmail {...props} logoUrl={logoUrl} />)
  );
}

export async function renderDriverCancellationEmail(
  props: DriverCancellationEmailProps,
  logoUrl: string
) {
  return await pretty(
    await render(<DriverCancellationEmail {...props} logoUrl={logoUrl} />)
  );
}

export async function renderOrganizationNoticeEmail(
  props: OrganizationNoticeEmailProps,
  logoUrl: string
) {
  return await pretty(
    await render(<OrganizationNoticeEmail {...props} logoUrl={logoUrl} />)
  );
}

export async function renderApproachingStopEmail(
  props: ApproachingStopEmailProps,
  logoUrl: string
) {
  return await pretty(
    await render(<ApproachingStopEmail {...props} logoUrl={logoUrl} />)
  );
}

export async function renderTrackingLinkEmail(
  props: TrackingLinkEmailProps,
  logoUrl: string
) {
  return await pretty(
    await render(<TrackingLinkEmail {...props} logoUrl={logoUrl} />)
  );
}

export async function renderDeliveryNotificationEmail(
  props: DeliveryNotificationEmailProps,
  logoUrl: string
) {
  return await pretty(
    await render(<DeliveryNotificationEmail {...props} logoUrl={logoUrl} />)
  );
}

export async function renderCustomerDelayEmail(
  props: CustomerDelayEmailProps,
  logoUrl: string
) {
  return await pretty(
    await render(<CustomerDelayEmail {...props} logoUrl={logoUrl} />)
  );
}
