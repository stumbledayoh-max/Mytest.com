#!/usr/bin/env python3
"""Baixa arquivos públicos do Gofile (https://gofile.io/d/...) sem conta premium.

O Gofile não dá mais link direto para quem não é premium: é preciso criar uma
conta guest e gerar o X-Website-Token dinâmico (SHA-256 de UA::idioma::token::
janela-de-4h::salt). Este script implementa esse fluxo e baixa os arquivos.
"""
import hashlib
import json
import os
import re
import shutil
import sys
import time
import urllib.request

UA = os.environ.get(
    "GOFILE_USER_AGENT",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
)
LANG = os.environ.get("GOFILE_LANGUAGE", "en-US")
SALTS = [
    s
    for s in (
        os.environ.get("GOFILE_WT_SALT"),
        "12af056dacea0b",  # salt atual (gofile-dl, fim de 2026)
        "9844d94d963d30",  # salts antigos, por compatibilidade
        "5d4f7g8sd45fsd",
    )
    if s
]


def req(url, headers=None, data=None, method=None, timeout=60):
    request = urllib.request.Request(
        url, data=data, method=method, headers=headers or {}
    )
    return urllib.request.urlopen(request, timeout=timeout)


def create_account():
    body = req(
        "https://api.gofile.io/accounts",
        headers={"Content-Type": "application/json", "User-Agent": UA},
        data=b"{}",
        method="POST",
    )
    return json.loads(body.read().decode())["data"]["token"]


def website_token(token, window, salt):
    raw = f"{UA}::{LANG}::{token}::{window}::{salt}"
    return hashlib.sha256(raw.encode()).hexdigest()


def api_contents(cid, token, wt):
    url = (
        f"https://api.gofile.io/contents/{cid}"
        "?contentFilter=&page=1&pageSize=1000&sortField=name&sortDirection=1"
    )
    headers = {
        "Authorization": f"Bearer {token}",
        "X-Website-Token": wt,
        "X-BL": LANG,
        "Cookie": f"accountToken={token}",
        "User-Agent": UA,
        "Origin": "https://gofile.io",
        "Referer": "https://gofile.io/",
        "Accept": "application/json",
    }
    return json.loads(req(url, headers=headers).read().decode())


def get_contents(cid, token):
    window = int(time.time() // 14400)
    for salt in SALTS:
        for w in (window, window - 1):
            try:
                data = api_contents(cid, token, website_token(token, w, salt))
            except Exception as exc:  # rede/timeout
                print(f"  [gofile] erro de rede: {exc}", file=sys.stderr)
                time.sleep(2)
                continue
            status = data.get("status")
            if status == "ok":
                return data.get("data") or {}
            if status == "error-rateLimit":
                print("  [gofile] rate limit, aguardando...", file=sys.stderr)
                time.sleep(15)
                continue
            print(
                f"  [gofile] status={status} (salt={salt}, janela={w})",
                file=sys.stderr,
            )
    return None


def collect(cid, token, seen=None):
    seen = seen or set()
    if cid in seen:
        return []
    seen.add(cid)
    data = get_contents(cid, token)
    if not data:
        return []
    if data.get("type") == "file":
        return [data]
    files = []
    children = data.get("children")
    if children is None:
        children = data.get("contents") or {}
    for item in children.values():
        if item.get("type") == "folder":
            files += collect(item.get("id"), token, seen)
        else:
            files.append(item)
    return files


def main():
    if len(sys.argv) < 3:
        print("uso: gofile_fetch.py <url-gofile> <dir-saida>", file=sys.stderr)
        return 2
    url, out_dir = sys.argv[1], sys.argv[2]
    match = re.search(r"gofile\.io/d/([A-Za-z0-9]+)", url)
    if not match:
        print("URL do Gofile inválida (esperado https://gofile.io/d/...)", file=sys.stderr)
        return 2
    os.makedirs(out_dir, exist_ok=True)
    token = create_account()
    print(f"  [gofile] conta guest criada; listando {match.group(1)}...")
    files = collect(match.group(1), token)
    if not files:
        print(
            "  [gofile] nenhum arquivo encontrado — ou a API bloqueou este IP.",
            file=sys.stderr,
        )
        return 1
    for item in files:
        name = item.get("name") or item.get("id")
        link = item.get("link") or item.get("directLink")
        if not link:
            print(f"  [gofile] sem link de download: {name}", file=sys.stderr)
            continue
        dest = os.path.join(out_dir, name)
        print(f"  [gofile] baixando {name}...")
        for attempt in range(3):
            try:
                response = req(
                    link,
                    headers={
                        "Cookie": f"accountToken={token}",
                        "Referer": "https://gofile.io/",
                        "User-Agent": UA,
                    },
                    timeout=300,
                )
                with open(dest, "wb") as handle:
                    shutil.copyfileobj(response, handle)
                print(f"  [gofile] OK {dest}")
                break
            except Exception as exc:
                print(
                    f"  [gofile] falha no download ({attempt + 1}/3): {exc}",
                    file=sys.stderr,
                )
                time.sleep(5)
    return 0


if __name__ == "__main__":
    sys.exit(main())