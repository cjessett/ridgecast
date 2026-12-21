FROM node:22-alpine
WORKDIR /app/automation/soaring
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY weather.js /app/src/weather.js
COPY derived.js server.js ./
USER node
CMD ["node","server.js"]
