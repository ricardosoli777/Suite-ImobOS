# Build a partir da raiz do monorepo — ver docker-compose.yml (context: .)
# e docs/08-reprodutibilidade-docker-github.md
FROM node:22-alpine AS build
RUN apk add --no-cache openssl ffmpeg
WORKDIR /repo
COPY package.json package-lock.json ./
COPY packages/db/package.json packages/db/package.json
COPY packages/flow-core/package.json packages/flow-core/package.json
COPY packages/media/package.json packages/media/package.json
COPY backend/package.json backend/package.json
COPY worker/package.json worker/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci
COPY packages/db packages/db
COPY packages/flow-core packages/flow-core
COPY packages/media packages/media
RUN npm run build --workspace=@dmflow/flow-core
RUN npm run build --workspace=@dmflow/media
COPY backend backend
RUN npm run generate --workspace=@dmflow/db
RUN npm run build --workspace=@dmflow/db
RUN npm run build --workspace=@dmflow/backend

RUN npm prune --omit=dev --ignore-scripts

FROM node:22-alpine AS runtime
RUN apk add --no-cache openssl ffmpeg
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /repo/node_modules ./node_modules
COPY --from=build /repo/packages/db ./packages/db
COPY --from=build /repo/packages/media ./packages/media
COPY --from=build /repo/packages/flow-core ./packages/flow-core
COPY --from=build /repo/backend/dist ./backend/dist
COPY --from=build /repo/backend/package.json ./backend/package.json
WORKDIR /app/backend
USER node
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:4000/health || exit 1
CMD ["node", "dist/index.js"]
