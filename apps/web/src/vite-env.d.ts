// oxlint-disable typescript/consistent-type-definitions typescript/no-empty-interface

interface ViteTypeOptions {
  // By adding this line, you can make the type of ImportMetaEnv strict
  // to disallow unknown keys.
  strictImportMetaEnv: unknown;
}

interface ImportMetaEnv {
  readonly VITE_API_URL: string;
  /** "true" shows phone verification; keep in step with the API's SMS_PROVIDER. */
  readonly VITE_PHONE_VERIFICATION_ENABLED?: string;
  /** "true" shows "Continue with Microsoft"; keep in step with the API's MICROSOFT_CLIENT_ID. */
  readonly VITE_MICROSOFT_SIGN_IN_ENABLED?: string;
  // more env variables...
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
