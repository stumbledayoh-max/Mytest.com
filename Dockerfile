FROM node:20-slim

# curl/unzip: baixar e extrair o zip do MediaFire
# python3: rodar apps Python ou servir arquivos estáticos
RUN apt-get update && apt-get install -y --no-install-recommends \
      curl unzip python3 python3-pip ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

ENV PORT=3000
EXPOSE 3000
ENTRYPOINT ["/app/entrypoint.sh"]
