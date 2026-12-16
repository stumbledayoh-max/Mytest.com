FROM node:20-slim

# curl/unzip: baixar e extrair o zip do app
# python3: rodar apps Python ou servir arquivos estáticos
# clang/lld: compilar o motor nativo C do APK (etapa 6/8)
RUN apt-get update && apt-get install -y --no-install-recommends \
      curl unzip python3 python3-pip ca-certificates clang lld \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY entrypoint.sh /app/entrypoint.sh
COPY gofile_fetch.py /app/gofile_fetch.py
RUN chmod +x /app/entrypoint.sh

ENV PORT=3000
EXPOSE 3000
ENTRYPOINT ["/app/entrypoint.sh"]
