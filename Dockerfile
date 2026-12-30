# ---------- build the web app ----------
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/engine/package.json packages/engine/
COPY apps/web/package.json apps/web/
COPY apps/server/package.json apps/server/
RUN npm ci --no-audit --no-fund
COPY packages packages
COPY apps apps
RUN npm run build -w @drawmind/web

# ---------- runtime ----------
FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates openssh-client \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/engine/package.json packages/engine/
COPY apps/web/package.json apps/web/
COPY apps/server/package.json apps/server/
RUN npm ci --omit=dev --no-audit --no-fund -w @drawmind/server -w @drawmind/core --include-workspace-root \
  && npm cache clean --force
COPY LICENSE NOTICE README.md ./
COPY packages/engine/LICENSE packages/engine/UPSTREAM.md packages/engine/
COPY packages/core packages/core
COPY apps/server apps/server
COPY --from=build /app/apps/web/dist apps/web/dist
ENV NODE_ENV=production \
    PORT=3210 \
    DATA_DIR=/data \
    WEB_DIST=/app/apps/web/dist \
    PUBLIC_URL=http://localhost:3210
RUN git config --system --add safe.directory '*'
VOLUME ["/data"]
EXPOSE 3210
WORKDIR /app/apps/server
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://localhost:3210/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["npx", "tsx", "src/index.ts"]
