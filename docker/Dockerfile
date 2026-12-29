# The output is the same on every CPU, so build it natively; the final stage runs nothing, so arm64 needs no emulation.
FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build && mkdir -p /out/data && chmod 777 /out/data

# dist/ is self-contained: no node_modules in the final image.
FROM node:24-alpine
WORKDIR /app
COPY package.json ./
COPY --from=build /app/dist ./dist
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 XDG_CONFIG_HOME=/data
# Writable by any UID, so a new named volume works with whatever user the container runs as.
COPY --from=build /out/ /
VOLUME /data
USER 1000:1000
EXPOSE 3000
CMD ["node", "dist/server/node.js"]
