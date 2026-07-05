FROM node:22-alpine
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/frontend ./apps/frontend
RUN pnpm install --frozen-lockfile=false
RUN chown -R node:node /app
USER node
WORKDIR /app/apps/frontend
RUN pnpm build
EXPOSE 3000
CMD ["pnpm", "start"]