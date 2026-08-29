# --- Build React client ---
FROM node:22-bookworm-slim AS client
WORKDIR /app/client
COPY client/package*.json ./
RUN npm install
COPY client/ ./
RUN CI=false npm run build

# --- Server image ---
FROM node:22-bookworm-slim
WORKDIR /app
# Atlas TLS handshakes fail with "SSL alert number 80" without an up-to-date CA bundle.
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && \
    update-ca-certificates && rm -rf /var/lib/apt/lists/*
# Uses Node's built-in node:sqlite — no native build tools required.
COPY server/package*.json ./server/
RUN npm install --prefix server
COPY server/ ./server/
COPY --from=client /app/client/build ./client/build
ENV PORT=4000
EXPOSE 4000
# Seed once if DB missing, then start
CMD ["sh", "-c", "node server/seed.js || true; node server/index.js"]
