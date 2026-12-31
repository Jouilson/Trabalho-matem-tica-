# Build a partir da raiz do projeto (pasta que contém package.json):
#   docker build -f deploy/Dockerfile -t jornada-tc .
FROM node:22-alpine

WORKDIR /app

# Dependências primeiro (cache de camadas)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Código da aplicação
COPY server.js ./
COPY lib ./lib
COPY public ./public
COPY db ./db
COPY scripts ./scripts

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["node", "server.js"]
