import { expoClient } from "@better-auth/expo/client";
import { emailOTPClient, phoneNumberClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import * as SecureStore from "expo-secure-store";

import packageJson from "../../app.json";
import { apiUrl } from "./env";

export const authClient = createAuthClient({
  baseURL: apiUrl,
  plugins: [
    expoClient({
      disableCache: true,
      scheme: packageJson.expo.scheme,
      storage: SecureStore,
      storagePrefix: packageJson.expo.scheme,
    }),
    emailOTPClient(),
    phoneNumberClient(),
  ],
});
