# vreng-engine — rodando via túnel Cloudflare grátis

O app **vreng-engine** (zip no Gofile) roda automaticamente e fica
acessível na internet através de um **túnel Cloudflare gratuito**
(quick tunnel, sem conta, sem domínio).

## Opção 1 — GitHub Actions (recomendado)

1. Vá em **Actions → vreng-engine → Run workflow**
2. (Opcional) ajuste `zip_url` e `app_port`
3. Acompanhe o log da etapa **"Abrir túnel Cloudflare"** — a URL pública
   aparece como `https://xxxx.trycloudflare.com`
4. A sessão fica ativa por até ~5h50

O que o workflow faz:
- Baixa o zip do app e extrai em `/tmp/vreng/app`
  (links do Gofile são resolvidos por `gofile_fetch.py`; links diretos
  de outros hosts também funcionam)
- Detecta o tipo do app (**Node.js** → `npm start`/`server.js`,
  **Python** → `app.py`/`main.py`, **estático** → `index.html`) e roda na porta configurada
- Instala o `cloudflared` e abre o túnel: `cloudflared tunnel --url http://localhost:<porta>`
- Imprime a URL pública no log

## Opção 2 — Local com Docker Compose

```bash
docker compose up --build
docker compose logs -f tunnel   # pega a URL https://xxx.trycloudflare.com
```

Serviços:
| Serviço  | O que faz |
|----------|-----------|
| `app`    | Baixa o zip do app, extrai e roda o app (porta 3000) |
| `tunnel` | `cloudflare/cloudflared` com quick tunnel → `http://app:3000` |

## Arquivos

- `.github/workflows/vreng.yml` — workflow: download → app → túnel
- `docker-compose.yml` — app + túnel Cloudflare (local)
- `Dockerfile` / `entrypoint.sh` — download do zip + detecção/execução do app
- `gofile_fetch.py` — resolvedor de links públicos do Gofile (sem conta premium)

## Notas

- O túnel quick é **grátis e sem conta**, mas a URL muda a cada execução
  e o túnel pode cair — basta reexecutar o workflow.
- Para URL fixa, use um **named tunnel** com conta Cloudflare e domínio próprio
  (troque o `command` do serviço `tunnel` por `tunnel --hostname <seu-dominio>`).
