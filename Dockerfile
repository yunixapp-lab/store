FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run lint && npm run build

ENV HOST=0.0.0.0
EXPOSE 3000

USER node
CMD ["npm", "start"]