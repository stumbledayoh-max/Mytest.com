#!/bin/sh
# ─────────────────────────────────────────────────────────────
# Baixa o vreng-engine, extrai e roda o app.
# Detecta automaticamente: Node.js / Python / PHP / estático.
# ─────────────────────────────────────────────────────────────
set -e

ZIP_URL="${ZIP_URL:-https://gofile.io/d/I0UdfCIs}"
APP_DIR="${APP_DIR:-/app/vreng-engine}"
PORT="${PORT:-3000}"

# 1. Baixar e extrair o zip (se ainda não foi feito)
if [ ! -d "$APP_DIR" ] || [ -z "$(ls -A "$APP_DIR" 2>/dev/null)" ]; then
  UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
  ZIP=/app/dl/app.zip
  mkdir -p /app/dl "$APP_DIR"
  rm -f "$ZIP"

  is_zip() { [ -f "$ZIP" ] && unzip -t "$ZIP" > /dev/null 2>&1; }

  # Gofile: resolve a página e baixa os arquivos
  if echo "$ZIP_URL" | grep -qE 'gofile\.io/d/'; then
    echo "==> Link do Gofile detectado — resolvendo via API..."
    python3 /app/gofile_fetch.py "$ZIP_URL" /app/dl/gofile || true
    GOFILE_ZIP=$(find /app/dl/gofile -iname "*.zip" | head -1 || true)
    if [ -n "$GOFILE_ZIP" ]; then cp "$GOFILE_ZIP" "$ZIP"; fi
    if is_zip; then echo "✅ ZIP válido obtido (Gofile)"; fi
  fi

  # Tentativa 1: endpoint /download/ direto
  if ! is_zip; then
    echo "==> Tentativa 1: download direto"
    curl -fL --retry 3 -A "$UA" -e "https://www.mediafire.com/" -o "$ZIP" "$ZIP_URL" || true
    if is_zip; then echo "✅ ZIP válido obtido (direto)"; fi
  fi

  # Tentativa 2: extrair o link direto da página do arquivo
  if ! is_zip; then
    echo "==> Tentativa 2: extrair link direto da página do arquivo"
    KEY=$(echo "$ZIP_URL" | sed -E 's|.*/download/([^/]+)/.*|\1|')
    FNAME=$(echo "$ZIP_URL" | sed -E 's|.*/download/[^/]+/(.*)|\1|')
    if [ -n "$KEY" ] && [ "$KEY" != "$ZIP_URL" ]; then
      PAGE_URL="https://www.mediafire.com/file/$KEY/$FNAME/file"
      curl -sL -A "$UA" -o /app/dl/page.html "$PAGE_URL" || true
      DIRECT=$(grep -oE 'https://download[0-9]+\.mediafire\.com[^" ]+' /app/dl/page.html | head -1 || true)
      if [ -n "$DIRECT" ]; then
        echo "==> Link direto encontrado, baixando..."
        curl -fL --retry 3 -A "$UA" -o "$ZIP" "$DIRECT" || true
      fi
    fi
    if is_zip; then echo "✅ ZIP válido obtido (link direto)"; fi
  fi

  # Tentativa 3: nome do arquivo com %20 em vez de +
  if ! is_zip; then
    echo "==> Tentativa 3: variação do nome do arquivo (%20)"
    ALT_URL=$(echo "$ZIP_URL" | sed 's/+/%20/g')
    curl -fL --retry 3 -A "$UA" -e "https://www.mediafire.com/" -o "$ZIP" "$ALT_URL" || true
    if is_zip; then echo "✅ ZIP válido obtido (variação %20)"; fi
  fi

  if ! is_zip; then
    echo "❌ ERRO: não foi possível baixar um ZIP válido."
    file "$ZIP" 2>/dev/null || true
    head -c 500 "$ZIP" 2>/dev/null || true
    echo ""
    exit 1
  fi
  echo "==> Extraindo..."
  unzip -o "$ZIP" -d "$APP_DIR"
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

# Dependências Python dos scripts auxiliares do app
# (ex: compilador de APK usa Pillow/PIL para gerar ícones)
echo "==> Instalando dependências Python (se houver)..."
find "$APP_DIR" -name "requirements.txt" 2>/dev/null | while read -r req; do
  echo "    - $req"
  pip install --break-system-packages -r "$req" 2>/dev/null || pip install -r "$req" || true
done
pip install --break-system-packages Pillow 2>/dev/null || pip install Pillow || true

# Android NDK sysroot (compilador de APK precisa p/ o motor nativo em C)
SYSROOT_DIR="$APP_DIR/android-toolchain/ndk-sysroot"
if [ -d "$SYSROOT_DIR/usr/include" ] && [ -f "$SYSROOT_DIR/clang_rt/libclang_rt.builtins-aarch64-android.a" ]; then
  echo "✅ NDK sysroot + clang_rt já instalados em $SYSROOT_DIR"
else
  echo "==> Baixando Android NDK (sysroot p/ compilar o motor nativo do APK)..."
  NDK_VER="r26d"
  NDK_ZIP="/tmp/android-ndk-${NDK_VER}-linux.zip"
  NDK_BASE="/tmp/ndk-extract/android-ndk-${NDK_VER}/toolchains/llvm/prebuilt/linux-x86_64"
  curl -fL --retry 3 -o "$NDK_ZIP" "https://dl.google.com/android/repository/android-ndk-${NDK_VER}-linux.zip"
  echo "==> Extraindo sysroot + compiler-rt..."
  mkdir -p "$APP_DIR/android-toolchain" /tmp/ndk-extract
  unzip -q -o "$NDK_ZIP" \
    "android-ndk-${NDK_VER}/toolchains/llvm/prebuilt/linux-x86_64/sysroot/*" \
    "android-ndk-${NDK_VER}/toolchains/llvm/prebuilt/linux-x86_64/lib/clang/*" \
    -d /tmp/ndk-extract
  if [ ! -d "$SYSROOT_DIR/usr/include" ]; then
    cp -r "$NDK_BASE/sysroot" "$SYSROOT_DIR"
  fi
  # O compilador do app procura os builtins em ndk-sysroot/clang_rt/
  CLANG_RT_DIR="$SYSROOT_DIR/clang_rt"
  mkdir -p "$CLANG_RT_DIR"
  find "$NDK_BASE/lib/clang" -name "libclang_rt*.a" -exec cp {} "$CLANG_RT_DIR/" \; 2>/dev/null || true
  if [ -f "$CLANG_RT_DIR/libclang_rt.builtins-arm-android.a" ]; then
    cp "$CLANG_RT_DIR/libclang_rt.builtins-arm-android.a" "$CLANG_RT_DIR/libclang_rt.builtins-armv7-android.a"
  fi
  rm -rf /tmp/ndk-extract "$NDK_ZIP"
  echo "✅ NDK sysroot instalado em $SYSROOT_DIR"
  echo "==> Compiler-RT (clang_rt):"
  ls "$CLANG_RT_DIR"
fi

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
