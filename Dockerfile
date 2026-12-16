# Build context must be the repo root.
#
# Builds the frontend and lays out /app like the repository root:
# server source at the root, the built frontend in web/, and data/ as a volume.
# Bun runs the server TypeScript sources directly, so the server is not compiled.

FROM oven/bun:1.4.5-alpine AS build

WORKDIR /repo

COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile

COPY . .
RUN bun run build

FROM oven/bun:1.4.5-alpine AS runtime-deps

WORKDIR /tmp/runtime

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

FROM oven/bun:1.4.5-alpine AS runtime

WORKDIR /app

ENV NODE_ENV=production

COPY --from=runtime-deps /tmp/runtime/node_modules ./node_modules
COPY --from=build /repo/package.json ./package.json
COPY --from=build /repo/tsconfig.json ./tsconfig.json
COPY --from=build /repo/src ./src
COPY --from=build /repo/shared ./shared
COPY --from=build /repo/drizzle ./drizzle
COPY --from=build /repo/web/dist ./web

RUN mkdir -p /app/data/uploads \
  && chmod 700 /app/data /app/data/uploads

VOLUME ["/app/data"]

EXPOSE 3000

CMD ["bun", "--no-env-file", "src/bootstrap.ts"]
