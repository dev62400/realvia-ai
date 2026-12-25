# Une seule image pour les deux services : le site (commande par défaut) et le worker (`npm run worker`).
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-inter ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Valeurs publiques, intégrées au site à la compilation. Les clés secrètes se passent au lancement, jamais ici.
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY NEXT_TELEMETRY_DISABLED=1
RUN npm run build && chown -R node:node /app/.next
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["npm", "run", "start"]
