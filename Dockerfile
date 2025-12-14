FROM node:20-slim

# Instalar dependências do Sharp
RUN apt-get update && apt-get install -y \
    libvips-dev \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copiar arquivos de dependências
COPY package*.json ./

# Instalar dependências
RUN npm install

# Copiar código
COPY . .

EXPOSE 3001

CMD ["node", "server.js"]
