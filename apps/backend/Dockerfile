FROM node:22-alpine
WORKDIR /app
RUN corepack enable
RUN apk add --no-cache ffmpeg
COPY package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/backend ./apps/backend
RUN pnpm install --frozen-lockfile=false
RUN chown -R node:node /app
USER node
WORKDIR /app/apps/backend
RUN pnpm build
EXPOSE 4000
CMD ["pnpm", "start"]