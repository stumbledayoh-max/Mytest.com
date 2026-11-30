#!/bin/sh
# ─────────────────────────────────────────────────────────────
# Baixa o vreng-engine do MediaFire, extrai e roda o app.
# Detecta automaticamente: Node.js / Python / PHP / estático.
# ─────────────────────────────────────────────────────────────
set -e

ZIP_URL="${MEDIAFIRE_URL:-https://www.mediafire.com/download/2lxx57yu36nyrbt/vreng-engine-codigo+2.zip}"
APP_DIR="${APP_DIR:-/app/vreng-engine}"
PORT="${PORT:-3000}"

# 1. Baixar e extrair o zip (se ainda não foi feito)
if [ ! -d "$APP_DIR" ] || [ -z "$(ls -A "$APP_DIR" 2>/dev/null)" ]; then
  echo "==> Baixando $ZIP_URL"
  mkdir -p /app/dl "$APP_DIR"
  curl -fL -o /app/dl/app.zip "$ZIP_URL"
  echo "==> Extraindo..."
  unzip -o /app/dl/app.zip -d "$APP_DIR"
fi

# 2. Se o zip contém uma única pasta, entra nela
ONLY_ITEM="$(find "$APP_DIR" -mindepth 1 -maxdepth 1 | head -n 1)"
if [ -n "$ONLY_ITEM" ] && [ "$(find "$APP_DIR" -mindepth 1 -maxdepth 1 | wc -l)" -eq 1 ] && [ -d "$ONLY_ITEM" ]; then
  APP_DIR="$ONLY_ITEM"
fi
cd "$APP_DIR"
export PORT
echo "==> App em: $APP_DIR (porta $PORT)"
ls -la

# 3. Detectar o tipo de app e rodar
if [ -f package.json ]; then
  echo "==> App Node.js detectado"
  npm install --omit=dev || npm install
  if grep -q '"start"' package.json; then
    exec npm start
  elif [ -f server.js ]; then
    exec node server.js
  elif [ -f index.js ]; then
    exec node index.js
  elif [ -f app.js ]; then
    exec node app.js
  else
    exec node server.js
  fi
elif [ -f requirements.txt ]; then
  echo "==> App Python detectado"
  pip install -r requirements.txt
  if [ -f app.py ]; then
    exec python3 app.py
  elif [ -f main.py ]; then
    exec python3 main.py
  elif [ -f server.py ]; then
    exec python3 server.py
  else
    exec python3 app.py
  fi
elif [ -f index.html ]; then
  echo "==> Site estático detectado"
  exec python3 -m http.server "$PORT"
elif [ -f index.php ]; then
  echo "==> App PHP detectado"
  exec php -S "0.0.0.0:$PORT"
else
  echo "!! Tipo de app não reconhecido. Conteúdo:"
  ls -la
  echo "==> Fallback: servindo arquivos estáticos na porta $PORT"
  exec python3 -m http.server "$PORT"
fi
