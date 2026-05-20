# Pinned base - degismez tag (latest yasak).
FROM node:24.14.1-bookworm-slim

# Kafesin komut katmani git'e shell-siz execFile ile gider; slim imajda git yoktur.
RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Bagimliliklar kaynaktan once kopyalanir: katman cache'i korunur.
COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src

# Ajan sureci asla root degil.
USER node

# Asama 0: kafes testleri container icinde kosar.
CMD ["node", "--test"]
