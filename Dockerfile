FROM node:26.12.1-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:26.12.1-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:26.12.1-alpine AS run
RUN apk add --no-cache libc6-compat
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/package.json ./package.json
# 기동 시 drizzle-kit migrate + tsx seed 실행에 필요한 파일
COPY --from=build --chown=node:node /app/drizzle ./drizzle
COPY --from=build --chown=node:node /app/drizzle.config.ts ./drizzle.config.ts
COPY --from=build --chown=node:node /app/tsconfig.json ./tsconfig.json
COPY --from=build --chown=node:node /app/db ./db
COPY --from=build --chown=node:node /app/lib ./lib
COPY --from=build --chown=node:node /app/scripts ./scripts
# 업로드 볼륨(/app/data)이 node 소유로 초기화되도록 이미지에 디렉터리 생성
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
EXPOSE 3000
# restart: "no" 환경이므로 migrate·seed 실패 시 Exited로 남지 않게 묶어서 재시도 후 기동
CMD ["sh", "-c", "i=0; until ./node_modules/.bin/drizzle-kit migrate && ./node_modules/.bin/tsx scripts/seed.ts; do i=$((i+1)); [ $i -ge 10 ] && exit 1; sleep 3; done; exec ./node_modules/.bin/next start"]
