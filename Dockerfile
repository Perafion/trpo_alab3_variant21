FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY server.js matrix.js init-db.js ./
COPY clinic ./clinic
COPY sql ./sql
ENV HOST=0.0.0.0 PORT=3333
USER node
EXPOSE 3333
CMD ["sh", "-c", "node init-db.js && exec node server.js"]
