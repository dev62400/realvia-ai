# Une seule image : site et worker ensemble par défaut (`npm run solo`), ou séparés (`npm run start` et `npm run worker:prod`).
FROM node:22-bookworm-slim AS node

FROM ubuntu:24.04
COPY --from=node /usr/local /usr/local
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-inter ca-certificates && rm -rf /var/lib/apt/lists/*
RUN useradd -m app
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Valeurs publiques, intégrées au site à la compilation. Les clés secrètes se passent au lancement, jamais ici.
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY NEXT_TELEMETRY_DISABLED=1
RUN node scripts/voices.mjs && npm run build && npm run build:worker && npm prune --omit=dev && chown -R app:app /app/.next
ENV NODE_ENV=production
USER app
EXPOSE 3000
CMD ["node", "scripts/solo.mjs"]
