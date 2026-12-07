# Among Us — HTML Edition 🚀

Um clone jogável de **Among Us** feito em HTML5 Canvas + JavaScript puro (sem
dependências), usando os **sprites originais** do jogo extraídos de
[`AlvajoyAsante/among-us-assets`](https://github.com/AlvajoyAsante/among-us-assets).

## Como rodar

É um site estático. Sirva a pasta com qualquer servidor HTTP:

```bash
cd among-us
python3 -m http.server 8080
# abra http://localhost:8080
```

## Deploy grátis (GitHub Actions + túnel Cloudflare)

O workflow **`.github/workflows/among-us.yml`** serve o jogo e abre um
**túnel Cloudflare grátis** (quick tunnel, sem conta), gerando um link público
`https://xxxx.trycloudflare.com`.

- Roda **automaticamente** no push que altera `among-us/` ou o workflow.
- Depois que o workflow estiver na branch padrão (`main`), também dá pra rodar
  manualmente em **Actions → "Among Us — Túnel Cloudflare grátis" → Run workflow**.
- O link aparece no **log da etapa "Abrir túnel Cloudflare"** e no **Summary** do run.
- Fica no ar por até ~5h50 (limite do runner). Para derrubar, cancele o run.

## Como jogar

| Ação | Tecla |
|------|-------|
| Mover | `WASD` / setas / joystick (toque) |
| Usar tarefa / botão de emergência | `E` |
| Reportar corpo | `R` |
| Matar (impostor) | `Q` ou `Espaço` |
| Mapa | `M` |
| Fechar tarefa | `Esc` |

- **Tripulante:** complete suas 4 tarefas (fiação, cartão, upload, asteroides,
  manifold, combustível) ou ejete todos os impostores nas reuniões.
- **Impostor:** elimine a tripulação sem ser visto. Se um bot testemunhar um
  assassinato, ele vai te acusar e votar em você na reunião!
- Morreu? Vira **fantasma** — atravessa paredes e (se tripulante) ainda pode
  terminar as tarefas.

## Recursos

- Mapa **The Skeld** real com colisão por pixel e pathfinding A* para os bots.
- 10 jogadores (você + 9 bots), 2 impostores.
- IA de tripulantes (fazem tarefas, reportam corpos) e de impostores (caçam
  vítimas isoladas, evitam testemunhas).
- 6 minigames de tarefa com os sprites originais.
- Reuniões com chat dos bots, votação, ejeção animada e revelação de função.
- Sistema de suspeita/testemunhas e duas condições de vitória.
- Efeitos sonoros sintetizados (WebAudio), joystick para celular.

## Sprites

Os assets originais usam vermelho/azul como **máscaras de cor** (o jogo aplica a
cor de cada jogador via shader). O script `tools/extract_assets.py` extrai os
frames do spritesheet, recoloriza para as 12 cores oficiais e recorta os
elementos de UI/tarefas:

```bash
pip install pillow numpy scipy
python3 tools/extract_assets.py /caminho/among-us-assets-main assets
```

Créditos dos sprites: Innersloth / Among Us, disponibilizados no repositório
`AlvajoyAsante/among-us-assets`. Projeto feito para fins educacionais/demonstração.
