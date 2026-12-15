# API image, built from the repository root:
#
#   docker build -f apps/api/Dockerfile -t roadvant-api .
#
# Stages:
#   prune    keeps only the workspace packages the API depends on (turbo prune)
#   build    installs every dependency and builds @roadvant/email, then the API
#   migrate  the build stage plus drizzle-kit, for the pre-deploy `db:migrate`
#   runtime  production dependencies and the built output only (default)
#
# Run the API:        docker run --env-file apps/api/.env -e PROCESS_ROLE=api roadvant-api
# Run the worker:     docker run --env-file apps/api/.env -e PROCESS_ROLE=worker \
#                       roadvant-api node dist/worker.js
#                     (PROCESS_ROLE=all, the default, serves HTTP and runs the
#                     workers in one process)
# Run migrations:     docker build --target migrate -t roadvant-api-migrate .
#                     docker run --env-file apps/api/.env roadvant-api-migrate

ARG NODE_VERSION=24.12.0

FROM node:${NODE_VERSION}-bookworm-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
# The version comes from the root package.json `packageManager` field.
RUN corepack enable
WORKDIR /repo

FROM base AS prune
COPY . .
RUN pnpm dlx turbo@2.10.0 prune @roadvant/api --docker

FROM base AS build
# Lockfile and manifests first, so source edits keep the install layer cached.
COPY --from=prune /repo/out/json/ .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
  pnpm install --frozen-lockfile --ignore-scripts
COPY --from=prune /repo/out/full/ .
# `build` runs the `prebuild` script, which builds @roadvant/email first.
RUN pnpm --filter @roadvant/api build

FROM build AS migrate
ENV NODE_ENV=production
WORKDIR /repo/apps/api
CMD ["pnpm", "db:migrate"]

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=prune /repo/out/json/ .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
  pnpm install --frozen-lockfile --prod --ignore-scripts
# Workspace packages stay symlinked into node_modules, as in development:
# @roadvant/shared is consumed as TypeScript source, which Node only strips
# outside node_modules, so it must resolve to packages/shared itself.
COPY --from=build /repo/packages/shared/ packages/shared/
COPY --from=build /repo/packages/email/dist/ packages/email/dist/
COPY --from=build /repo/apps/api/dist/ apps/api/dist/
COPY --from=build /repo/apps/api/drizzle/ apps/api/drizzle/
USER node
WORKDIR /repo/apps/api
EXPOSE 3000
CMD ["node", "dist/main.js"]
