FROM node:22-alpine AS deps
WORKDIR /app
COPY package*.json ./
COPY client/package*.json ./client/
COPY server/package*.json ./server/
RUN npm ci
RUN npm ci --prefix client
RUN npm ci --prefix server

FROM deps AS build
WORKDIR /app
COPY . .
RUN npm run build --prefix client

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package*.json ./
COPY --from=build /app/server ./server
COPY --from=build /app/client/dist ./client/dist
RUN npm ci --omit=dev --prefix server
EXPOSE 5000
CMD ["npm", "run", "start", "--prefix", "server"]
