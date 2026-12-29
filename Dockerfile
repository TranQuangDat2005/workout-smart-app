FROM node:26-bookworm-slim AS build
WORKDIR /src/web
COPY web/package*.json ./
RUN npm ci
COPY web/ ./
COPY backend/web/ ../backend/web/
RUN npm run build

FROM node:26-bookworm-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
WORKDIR /app/backend/web
COPY backend/web/package*.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY backend/web/*.mjs ./
COPY backend/web/postgres ./postgres
COPY web/src/domain/profileRules.ts /app/web/src/domain/profileRules.ts
COPY --from=build /src/web/dist /app/web/dist
COPY deploy/health.mjs ./health.mjs
USER node
EXPOSE 8080
CMD ["node","start.mjs"]
