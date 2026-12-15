/**
 * Delivers one-time phone verification codes. A production provider is one
 * new implementation of this type plus a `SMS_PROVIDER` value.
 */
export type SmsSender = {
  sendVerificationCode: (phoneNumber: string, code: string) => Promise<void>;
};
