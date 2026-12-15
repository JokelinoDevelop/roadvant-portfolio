import { z } from "zod";

/** E.164, matching the API's validator: "+" then 8–15 digits, no leading 0. */
export const phoneNumberSchema = z
  .string()
  .trim()
  .regex(
    /^\+[1-9]\d{7,14}$/u,
    "Enter the number with its country code, e.g. +14155550123."
  );

export const verificationCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/u, "Enter the 6-digit code.");
