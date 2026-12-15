export { default as OtpEmail } from "./templates/otp-email";

export { default as OrganizationInvitationEmail } from "./templates/organization-invitation-email";

export type { OrganizationInvitationEmailProps } from "./templates/organization-invitation-email";

export { default as ResetPasswordEmail } from "./templates/reset-password-email";

export { default as DriverRequestEmail } from "./templates/driver-request-email";

export type { DriverRequestEmailProps } from "./templates/driver-request-email";

export {
  renderOrganizationInvitationEmail,
  renderOtpEmail,
  renderResetPasswordEmail,
  renderDriverRequestEmail,
} from "./render";

export {
  sendMail,
  sendOrganizationInvitationMail,
  sendOtpMail,
  sendResetPasswordMail,
  sendDriverRequestMail,
} from "./send-mail";

export { default as DriverCancellationEmail } from "./templates/driver-cancellation-email";

export type { DriverCancellationEmailProps } from "./templates/driver-cancellation-email";

export { renderDriverCancellationEmail } from "./render";

export { sendDriverCancellationMail } from "./send-mail";

export { default as ApproachingStopEmail } from "./templates/approaching-stop-email";

export type { ApproachingStopEmailProps } from "./templates/approaching-stop-email";

export { renderApproachingStopEmail } from "./render";

export { sendApproachingStopMail } from "./send-mail";

export { default as TrackingLinkEmail } from "./templates/tracking-link-email";

export type { TrackingLinkEmailProps } from "./templates/tracking-link-email";

export { renderTrackingLinkEmail } from "./render";

export { sendTrackingLinkMail } from "./send-mail";

export { default as DeliveryNotificationEmail } from "./templates/delivery-notification-email";

export type { DeliveryNotificationEmailProps } from "./templates/delivery-notification-email";

export { renderDeliveryNotificationEmail } from "./render";

export { sendDeliveryNotificationMail } from "./send-mail";

export { default as OrganizationNoticeEmail } from "./templates/organization-notice-email";

export type { OrganizationNoticeEmailProps } from "./templates/organization-notice-email";

export { renderOrganizationNoticeEmail } from "./render";

export { sendOrganizationNoticeMail } from "./send-mail";

export { default as CustomerDelayEmail } from "./templates/customer-delay-email";

export type { CustomerDelayEmailProps } from "./templates/customer-delay-email";

export { renderCustomerDelayEmail } from "./render";

export { sendCustomerDelayMail } from "./send-mail";
