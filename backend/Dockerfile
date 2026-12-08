FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY drizzle ./drizzle
COPY scripts/start-with-worker.sh ./scripts/start-with-worker.sh
ENV NODE_ENV=production
ENV RUN_WORKER=true
EXPOSE 8080
CMD ["node", "dist/index.js"]
