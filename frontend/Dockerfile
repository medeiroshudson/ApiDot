# syntax=docker/dockerfile:1
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS dev
WORKDIR /app
COPY . ./
ENV NODE_ENV=development \
    PORT=3000 \
    HOSTNAME="0.0.0.0" \
    WATCHPACK_POLLING=true
EXPOSE 3000
CMD ["npm", "run", "dev", "--", "-H", "0.0.0.0"]

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . ./
ARG NEXT_PUBLIC_APP_VERSION=dev
ENV NEXT_PUBLIC_APP_VERSION=$NEXT_PUBLIC_APP_VERSION
ENV NEXT_TELEMETRY_DISABLED=1 \
    API_BASE_URL="http://server:5000"
RUN npm run build

RUN if [ -f /app/.next/standalone/server.js ]; then \
      mkdir -p /app/standalone-out && cp -a /app/.next/standalone/. /app/standalone-out/; \
    elif [ -f /app/.next/standalone/app/server.js ]; then \
      mkdir -p /app/standalone-out && \
      cp -a /app/.next/standalone/. /app/standalone-out/ && \
      cp -a /app/.next/standalone/app/. /app/standalone-out/; \
    else \
      echo "ERROR: server.js not found in .next/standalone" >&2; \
      find /app/.next/standalone -maxdepth 3 >&2; \
      exit 1; \
    fi

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME="0.0.0.0"

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# Copy standalone build assets
COPY --from=build --chown=nextjs:nodejs /app/standalone-out ./
COPY --from=build --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
