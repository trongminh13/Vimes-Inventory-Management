FROM node:22-alpine AS build
WORKDIR /app
RUN apk add --no-cache python3 make g++ postgresql-dev
COPY package*.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/package.json
RUN npm install -w @vimes/api
COPY apps/api apps/api
RUN npm run build -w @vimes/api
FROM node:22-alpine
WORKDIR /app
RUN apk add --no-cache libpq
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/apps/api/package.json apps/api/package.json
COPY --from=build /app/apps/api/dist apps/api/dist
COPY apps/api/sql apps/api/sql
USER node
CMD ["node","apps/api/dist/server.js"]
