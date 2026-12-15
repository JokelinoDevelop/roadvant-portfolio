import { Expo } from "expo-server-sdk";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

const expoPushTokenSchema = z
  .string()
  .max(255)
  .refine((token) => Expo.isExpoPushToken(token), {
    message: "Not an Expo push token",
  });

export const registerPushTokenSchema = z.object({
  token: expoPushTokenSchema,
  platform: z.enum(["ios", "android"]),
});

export class RegisterPushTokenDto extends createZodDto(
  registerPushTokenSchema
) {}

export type RegisterPushToken = z.infer<typeof registerPushTokenSchema>;
