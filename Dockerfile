FROM node:24-bookworm-slim AS build
RUN npm i -g pnpm@12.15.0 --registry=https://registry.npmmirror.com --no-audit --no-fund
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages ./packages
COPY apps ./apps
RUN pnpm install --frozen-lockfile
RUN pnpm build

FROM node:24-bookworm-slim AS runtime
RUN npm i -g pnpm@12.15.0 --registry=https://registry.npmmirror.com --no-audit --no-fund
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app /app
RUN pnpm prune --prod
RUN mkdir -p /data
COPY data/catalog.json /data/catalog.json
COPY data/media /data/media
ENV DATA_DIR=/data
EXPOSE 8787
CMD ["node", "apps/server/dist/index.js"]
