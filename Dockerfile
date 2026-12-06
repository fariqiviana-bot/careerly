# Stage 1: Install dependencies & build Next.js
FROM mcr.microsoft.com/playwright:v1.58.2-noble AS builder
WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ARG DB_PROVIDER=postgresql
RUN node scripts/use-db-provider.js "$DB_PROVIDER" && npx prisma generate
RUN npm run build

# Stage 2: Production runtime with preinstalled Chromium for Vector PDF rendering
FROM mcr.microsoft.com/playwright:v1.58.2-noble AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
ENV LOCAL_STORAGE_DIR="/app/.farnavi-storage"

COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/next.config.ts ./next.config.ts

RUN mkdir -p /app/.farnavi-storage && chown -R pwuser:pwuser /app
USER pwuser

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Run Next.js directly via Node (PID 1) so SIGTERM triggers clean shutdown of server & Chromium
CMD ["node", "node_modules/next/dist/bin/next", "start", "-H", "0.0.0.0", "-p", "3000"]
