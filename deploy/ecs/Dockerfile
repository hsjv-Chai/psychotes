FROM node:24-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
ARG NEXT_PUBLIC_SURVEY_BASE_PATH=""
RUN SURVEY_ECS_BUILD=1 NEXT_PUBLIC_SURVEY_BASE_PATH="$NEXT_PUBLIC_SURVEY_BASE_PATH" ./node_modules/.bin/next build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3180 SURVEY_DB_PATH=/data/survey.sqlite
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/drizzle/*.sql ./drizzle/
COPY --chown=node:node deploy/ecs/start.mjs ./start.mjs
USER node
EXPOSE 3180
CMD ["node", "start.mjs"]
