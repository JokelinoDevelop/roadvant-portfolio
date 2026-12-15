# Broker web app

This TanStack Start app renders the brokerage workspace and public tracking pages. Follow the [local setup guide](../../CONTRIBUTING.md) to start the API and web app together. With the API already running, use `pnpm --filter @roadvant/web dev` from the repository root and open http://localhost:5173.

## Find a feature

- [Router setup](src/router.tsx) connects server rendering, TanStack Query and the API client. [File routes](src/routes) own navigation and loaders. Regenerate the route tree with `pnpm --filter @roadvant/web generate-routes`.
- [Delivery features](src/features/deliveries) contain the board and dispatch workflows. [Shared components](src/components) cover controls used across features.
- [API setup](src/lib/api-client.ts) forwards the current request's cookie during server rendering. Public calls omit credentials. Keep per-user state out of module globals.

Run `pnpm --filter @roadvant/web test` for workflow tests. See the [architecture guide](../../docs/engineering/architecture.md) for the API and worker side of dispatch.
