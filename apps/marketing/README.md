# Marketing site

This static Astro site uses its own design tokens and [product screenshots](src/assets/screens). It can run independently of the API and broker workspace.

After installing dependencies at the repository root, run `pnpm --filter @roadvant/marketing dev` and open http://localhost:4321. The sign-in and onboarding links use `PUBLIC_APP_URL`, which defaults to http://localhost:5173. Set it before running `pnpm --filter @roadvant/marketing build` to target a different web origin.
