# Image de production du front : build Angular CLI statique servi par nginx.
# Contexte de build : le dossier web-angular/.
FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# La configuration de production est lue depuis src/environments/environment.production.ts.
# Si VITE_MAPBOX_TOKEN (ou MAPBOX_TOKEN) est fourni au build Docker, on l'injecte avant `pnpm build`.
ARG VITE_MAPBOX_TOKEN=""
ARG MAPBOX_TOKEN=""
RUN TOKEN="${VITE_MAPBOX_TOKEN:-$MAPBOX_TOKEN}"; \
  if [ -n "$TOKEN" ]; then \
    TOKEN="$TOKEN" node -e 'const fs=require("fs");const p="src/environments/environment.production.ts";const s=fs.readFileSync(p,"utf8");fs.writeFileSync(p,s.replace(/mapboxToken:\s*null/,"mapboxToken: "+JSON.stringify(process.env.TOKEN)));'; \
  fi && \
  pnpm build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/client /usr/share/nginx/html
COPY docker-env.sh /docker-entrypoint.d/99-mapbox-env.sh
RUN chmod +x /docker-entrypoint.d/99-mapbox-env.sh
EXPOSE 80
