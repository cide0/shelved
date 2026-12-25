FROM node:26-slim AS base
WORKDIR /app
ENV npm_config_update_notifier=false
COPY package.json package-lock.json ./

# Local development: the source folders are mounted by compose.yaml.
FROM base AS dev
# Vite and Vitest write temporary files into node_modules, and the container does not run as root.
RUN npm ci && chmod 777 node_modules
COPY vitest.config.ts ./

FROM dev AS build
COPY shared shared
COPY backend backend
COPY frontend frontend
RUN npm run build

FROM base AS production-packages
RUN npm ci --omit=dev

# What Railway runs: one container with the backend and the built frontend.
FROM base AS production
ENV NODE_ENV=production
COPY --from=production-packages /app/node_modules node_modules
COPY shared shared
COPY backend backend
COPY --from=build /app/frontend/dist frontend/dist
USER node
CMD ["node", "backend/src/server.ts"]
