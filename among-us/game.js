/* ============================================================
   AMONG US — HTML EDITION
   Sprites originais: github.com/AlvajoyAsante/among-us-assets
   ============================================================ */
"use strict";

/* ---------------- Constantes ---------------- */
const SCALE = 3;                 // mapa 980x561 -> mundo 2940x1683
const MAP_W = 980, MAP_H = 561;
const WORLD_W = MAP_W * SCALE, WORLD_H = MAP_H * SCALE;
const ZOOM = 1.12;
const CHAR_H = 80;               // altura do personagem no mundo
const CW = 100, CH = 112;        // célula do atlas
const PLAYER_SPEED = 235, BOT_SPEED = 150;
const KILL_RANGE = 95, USE_RANGE = 115, REPORT_RANGE = 135, TABLE_RANGE = 150;
const WITNESS_RANGE = 300;
const VISION = 320;
const TOTAL_PLAYERS = 10, IMPOSTOR_COUNT = 2;
const TASKS_PER_CREW = 4;
const KILL_CD = 25, BOT_KILL_CD = 30, START_CD = 12;

const COLOR_NAMES = {
  red: "Vermelho", blue: "Azul", green: "Verde", pink: "Rosa", orange: "Laranja",
  yellow: "Amarelo", black: "Preto", white: "Branco", purple: "Roxo",
  brown: "Marrom", cyan: "Ciano", lime: "Lima",
};
const COLOR_ORDER = ["red","blue","green","pink","orange","yellow","black","white","purple","brown","cyan","lime"];
const BOT_NAMES = ["Ana","Bruno","Carla","Diego","Elisa","Felipe","Gabi","Heitor","Iara","João","Lara","Miguel"];

const ROOMS = [
  { name: "Reactor", x: 38, y: 265 },
  { name: "Upper Engine", x: 148, y: 130 },
  { name: "Lower Engine", x: 148, y: 415 },
  { name: "Security", x: 240, y: 262 },
  { name: "MedBay", x: 350, y: 220 },
  { name: "Electrical", x: 360, y: 372 },
  { name: "Cafeteria", x: 525, y: 128 },
  { name: "Weapons", x: 755, y: 112 },
  { name: "Admin", x: 675, y: 230 },
  { name: "Navigation", x: 935, y: 252 },
  { name: "Shields", x: 755, y: 432 },
  { name: "Communications", x: 630, y: 505 },
  { name: "O2", x: 642, y: 342 },
  { name: "Storage", x: 490, y: 445 },
];

const TASK_DEFS = [
  { id: "wires",     name: "Consertar Fiação",      room: "Electrical",     x: 360, y: 372 },
  { id: "card",      name: "Passar Cartão",         room: "Admin",          x: 675, y: 230 },
  { id: "upload",    name: "Enviar Dados",          room: "Communications", x: 630, y: 505 },
  { id: "asteroids", name: "Destruir Asteroides",   room: "Weapons",        x: 755, y: 112 },
  { id: "manifolds", name: "Destravar Manifold",    room: "Reactor",        x: 38,  y: 265 },
  { id: "fuel",      name: "Abastecer Motor",       room: "Storage",        x: 490, y: 445 },
];
const TABLE = { x: 525 * SCALE, y: 128 * SCALE };

/* ---------------- Estado global ---------------- */
let state = "menu";
let players = [], bodies = [], me = null;
let globalDone = 0, globalTotal = 0;
let killFlashT = 0, emergencyUses = 2;
let cam = { x: 0, y: 0 };
let keys = {}, joy = { x: 0, y: 0, active: false };
let mapOpen = false, muted = false;
let currentTask = null, taskCleanup = null;
let meeting = null, ejectAnim = null;
let lastTime = 0, running = true;

/* ---------------- Assets ---------------- */
const atlases = {}, avatars = {}, deadAvatars = {}, imgs = {};
let META = { idle: 0, walk_start: 1, walk_count: 5, ghost_idle: 6, ghost_walk_start: 7, ghost_walk_count: 8, dead: 15 };
const IMG_LIST = ["world","stars","knife","emergency_table","card_reader","card_rail","card_id",
  "screen_green","screen_red","upload_monitor","folder","prog_bar","weapons_screen","crosshair",
  "explosion","asteroid1","asteroid2","asteroid3","fuel_panel","manifold_screen","tablet","discuss","shhh","logo"];
let walkData = null, walkGrid = null;
const GCELL = 6, GW = Math.ceil(MAP_W / GCELL), GH = Math.ceil(MAP_H / GCELL);

function loadImg(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}
async function loadAssets() {
  const jobs = [];
  for (const c of COLOR_ORDER) {
    jobs.push(loadImg(`assets/crew_${c}.png`).then(i => atlases[c] = i));
    jobs.push(loadImg(`assets/avatar_${c}.png`).then(i => avatars[c] = i));
    jobs.push(loadImg(`assets/dead_${c}.png`).then(i => deadAvatars[c] = i));
  }
  for (const n of IMG_LIST) jobs.push(loadImg(`assets/${n}.png`).then(i => imgs[n] = i));
  await Promise.all(jobs);
  // máscara de colisão
  const wm = await loadImg("assets/walkmask.png");
  const oc = document.createElement("canvas"); oc.width = MAP_W; oc.height = MAP_H;
  const octx = oc.getContext("2d"); octx.drawImage(wm, 0, 0);
  walkData = octx.getImageData(0, 0, MAP_W, MAP_H).data;
  buildWalkGrid();
}
function walkAt(mx, my) {
  if (mx < 0 || my < 0 || mx >= MAP_W || my >= MAP_H) return false;
  return walkData[(my * MAP_W + mx) * 4] > 128;
}
function isWalk(wx, wy) { return walkAt(Math.floor(wx / SCALE), Math.floor(wy / SCALE)); }
function buildWalkGrid() {
  walkGrid = new Uint8Array(GW * GH);
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
    walkGrid[gy * GW + gx] = walkAt(gx * GCELL + GCELL / 2, gy * GCELL + GCELL / 2) ? 1 : 0;
  }
}
function lineClear(x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0), steps = Math.max(1, Math.floor(d / 18));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (!isWalk(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
  }
  return true;
}

/* ---------------- A* pathfinding ---------------- */
function findPath(sx, sy, tx, ty) {
  const sgx = Math.floor(sx / SCALE / GCELL), sgy = Math.floor(sy / SCALE / GCELL);
  let tgx = Math.floor(tx / SCALE / GCELL), tgy = Math.floor(ty / SCALE / GCELL);
  const idx = (x, y) => y * GW + x;
  const ok = (x, y) => x >= 0 && y >= 0 && x < GW && y < GH && walkGrid[idx(x, y)];
  if (!ok(tgx, tgy)) { // procura célula andável próxima
    let best = null, bd = 1e9;
    for (let r = 1; r <= 4 && !best; r++)
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
        if (ok(tgx + dx, tgy + dy)) { const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = [tgx + dx, tgy + dy]; } }
    if (!best) return [];
    [tgx, tgy] = best;
  }
  if (!ok(sgx, sgy)) return [[tx, ty]];
  const open = new MinHeap();
  const gScore = new Float32Array(GW * GH).fill(Infinity);
  const came = new Int32Array(GW * GH).fill(-1);
  const closed = new Uint8Array(GW * GH);
  const h = (x, y) => Math.hypot(x - tgx, y - tgy);
  gScore[idx(sgx, sgy)] = 0;
  open.push([h(sgx, sgy), sgx, sgy]);
  const DIRS = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  let found = false, guard = 0;
  while (open.size() && guard++ < 20000) {
    const [, cx, cy] = open.pop();
    const ci = idx(cx, cy);
    if (closed[ci]) continue;
    closed[ci] = 1;
    if (cx === tgx && cy === tgy) { found = true; break; }
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (!ok(nx, ny)) continue;
      if (dx && dy && (!ok(cx + dx, cy) || !ok(cx, cy + dy))) continue;
      const ni = idx(nx, ny);
      if (closed[ni]) continue;
      const ng = gScore[ci] + (dx && dy ? 1.414 : 1);
      if (ng < gScore[ni]) {
        gScore[ni] = ng; came[ni] = ci;
        open.push([ng + h(nx, ny), nx, ny]);
      }
    }
  }
  if (!found) return [[tx, ty]];
  const path = [];
  let cur = idx(tgx, tgy);
  while (cur !== -1) {
    const gx = cur % GW, gy = Math.floor(cur / GW);
    path.push([(gx * GCELL + GCELL / 2) * SCALE, (gy * GCELL + GCELL / 2) * SCALE]);
    cur = came[cur];
  }
  path.reverse();
  path.push([tx, ty]);
  return path;
}
class MinHeap {
  constructor() { this.a = []; }
  size() { return this.a.length; }
  push(v) { const a = this.a; a.push(v); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a; const top = a[0]; const last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, s = i; if (l < a.length && a[l][0] < a[s][0]) s = l; if (r < a.length && a[r][0] < a[s][0]) s = r; if (s === i) break; [a[s], a[i]] = [a[i], a[s]]; i = s; } } return top; }
}

/* ---------------- Áudio (WebAudio sintetizado) ---------------- */
let AC = null;
function audio() { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); return AC; }
function tone(freq, dur, type = "sine", vol = 0.15, delay = 0) {
  if (muted) return;
  try {
    const ac = audio(), o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = freq;
    const t = ac.currentTime + delay;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + 0.05);
  } catch (e) {}
}
function noise(dur, vol = 0.2) {
  if (muted) return;
  try {
    const ac = audio(), n = ac.sampleRate * dur, buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ac.createBufferSource(), g = ac.createGain(); g.gain.value = vol;
    s.buffer = buf; s.connect(g); g.connect(ac.destination); s.start();
  } catch (e) {}
}
const SFX = {
  ding() { tone(880, .12, "sine", .18); tone(1320, .2, "sine", .16, .1); },
  kill() { noise(.25, .3); tone(110, .3, "sawtooth", .2); },
  alarm() { for (let i = 0; i < 3; i++) { tone(660, .18, "square", .12, i * .36); tone(880, .18, "square", .12, i * .36 + .18); } },
  click() { tone(520, .06, "square", .1); },
  vote() { tone(700, .08, "triangle", .14); tone(1000, .1, "triangle", .12, .06); },
  whoosh() { noise(.6, .12); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .25, "triangle", .16, i * .14)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, .3, "sawtooth", .14, i * .16)); },
  task() { tone(600, .07, "square", .08); },
};

/* ---------------- Utilidades ---------------- */
const $ = s => document.querySelector(s);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function showScreen(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  $("#" + id).classList.add("active");
}
let toastTimer = null;
function toast(msg, ms = 2200) {
  const t = $("#toast"); t.innerHTML = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), ms);
}

/* ---------------- Menu ---------------- */
let selColor = "red", selRole = "crew";
function buildMenu() {
  const grid = $("#color-grid");
  grid.innerHTML = "";
  const meta = window.SPRITE_COLORS;
  COLOR_ORDER.forEach(c => {
    const b = document.createElement("button");
    b.className = "swatch" + (c === selColor ? " sel" : "");
    const rgb = meta[c]; b.style.background = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
    b.title = COLOR_NAMES[c];
    b.onclick = () => { selColor = c; grid.querySelectorAll(".swatch").forEach(s => s.classList.remove("sel")); b.classList.add("sel"); drawPreview(); SFX.click(); };
    grid.appendChild(b);
  });
  $("#role-select").querySelectorAll(".seg-btn").forEach(b => {
    b.onclick = () => { selRole = b.dataset.role; $("#role-select").querySelectorAll(".seg-btn").forEach(x => x.classList.remove("active")); b.classList.add("active"); SFX.click(); };
  });
  $("#start-btn").onclick = startGame;
  drawPreview();
}
let previewT = 0;
function drawPreview() {
  const cv = $("#preview-canvas"), ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, cv.width, cv.height);
  const img = atlases[selColor]; if (!img) return;
  const f = 1 + Math.floor(previewT * 8) % 10;
  const h = 150, w = h * CW / CH;
  ctx.drawImage(img, f * CW, 0, CW, CH, (cv.width - w) / 2, cv.height - h - 8, w, h);
}

/* ---------------- Início de jogo ---------------- */
function startGame() {
  audio();
  const name = ($("#name-input").value.trim() || "Você").slice(0, 12);
  let role = selRole;
  if (role === "random") role = Math.random() < 0.35 ? "impostor" : "crew";

  players = []; bodies = []; globalDone = 0; emergencyUses = 2;
  const colors = shuffle(COLOR_ORDER);
  const names = shuffle(BOT_NAMES);
  // define impostores (respeita a função escolhida: índice 0 = jogador)
  const impSet = new Set();
  if (role === "impostor") impSet.add(0);
  while (impSet.size < IMPOSTOR_COUNT) impSet.add(1 + Math.floor(Math.random() * (TOTAL_PLAYERS - 1)));

  const crewCount = TOTAL_PLAYERS - IMPOSTOR_COUNT;
  globalTotal = crewCount * TASKS_PER_CREW;

  for (let i = 0; i < TOTAL_PLAYERS; i++) {
    const ang = (i / TOTAL_PLAYERS) * Math.PI * 2;
    const sx = TABLE.x + Math.cos(ang) * 150, sy = TABLE.y + 60 + Math.sin(ang) * 110;
    const isImp = impSet.has(i);
    const p = {
      id: i, name: i === 0 ? name : names[i - 1], color: colors[i],
      x: sx, y: sy, dir: 1, moving: false, animT: Math.random() * 10,
      isImpostor: isImp, isPlayer: i === 0, alive: true,
      tasks: [], killCd: START_CD, speed: i === 0 ? PLAYER_SPEED : BOT_SPEED * rand(.9, 1.1),
      // IA
      path: [], pathI: 0, target: null, mode: "wander", taskTimer: 0,
      suspicion: {}, thinkT: rand(0, 1), reportT: 0, sawBody: null,
      mem: [], fakeTasks: shuffle(TASK_DEFS).slice(0, TASKS_PER_CREW),
    };
    if (!isImp) {
      p.tasks = shuffle(TASK_DEFS).slice(0, TASKS_PER_CREW).map(t => ({ ...t, done: false }));
    }
    players.push(p);
  }
  me = players[0];
  cam.x = me.x; cam.y = me.y;
  state = "playing";
  showScreen("game");
  $("#kill-flash").classList.remove("show");
  buildTaskList();
  updateTaskbar();
  showRoleBanner();
  $("#kill-btn").classList.toggle("hidden", !me.isImpostor);
  $("#joystick").classList.toggle("hidden", !isTouch());
  toast(me.isImpostor ? "Você é o <b style='color:#ff5252'>IMPOSTOR</b>. Elimine a tripulação!" : "Você é <b style='color:#6ec6ff'>TRIPULANTE</b>. Complete suas tarefas!", 3200);
}
function isTouch() { return matchMedia("(pointer: coarse)").matches; }
function showRoleBanner() {
  const b = $("#role-banner");
  b.innerHTML = me.isImpostor
    ? `<span style="color:#ff5252">IMPOSTOR</span><span class="sub">Elimine a tripulação sem ser descoberto</span>`
    : `<span style="color:#6ec6ff">TRIPULANTE</span><span class="sub">Complete todas as tarefas</span>`;
  b.classList.add("show");
  setTimeout(() => b.classList.remove("show"), 2600);
}
function buildTaskList() {
  const ul = $("#task-list"); ul.innerHTML = "";
  if (me.isImpostor) {
    ["Elimine os tripulantes", "Finja fazer tarefas", "Use o botão de emergência para confundir"].forEach(t => {
      const li = document.createElement("li"); li.className = "impostor-tip"; li.textContent = t; ul.appendChild(li);
    });
    return;
  }
  me.tasks.forEach(t => {
    const li = document.createElement("li");
    li.textContent = `${t.name} — ${t.room}`;
    if (t.done) li.classList.add("done");
    t._li = li; ul.appendChild(li);
  });
}
function updateTaskbar() {
  const pct = globalTotal ? Math.min(100, globalDone / globalTotal * 100) : 0;
  $("#taskbar-fill").style.width = pct + "%";
  $("#taskbar-label").textContent = `TAREFAS ${Math.floor(pct)}%`;
}

/* ---------------- Input ---------------- */
addEventListener("keydown", e => {
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (state === "playing") {
    if (k === "e") tryUse();
    if (k === "r") tryReport();
    if (k === "q" || k === " ") { tryKill(); e.preventDefault(); }
    if (k === "m") toggleMap();
    if (k === "escape") closeTask();
  } else if (state === "task" && k === "escape") closeTask();
  if (["arrowup","arrowdown","arrowleft","arrowright"," "].includes(k)) e.preventDefault();
});
addEventListener("keyup", e => keys[e.key.toLowerCase()] = false);

function setupJoystick() {
  const j = $("#joystick"), stick = $("#stick");
  let base = null;
  const move = (cx, cy) => {
    const r = j.getBoundingClientRect();
    const dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2);
    const max = r.width / 2 - 20, d = Math.hypot(dx, dy) || 1;
    const cl = Math.min(d, max);
    joy.x = dx / d * (cl / max); joy.y = dy / d * (cl / max); joy.active = true;
    stick.style.transform = `translate(${dx / d * cl}px, ${dy / d * cl}px)`;
  };
  const end = () => { joy.x = joy.y = 0; joy.active = false; stick.style.transform = ""; base = null; };
  j.addEventListener("pointerdown", e => { base = e.pointerId; j.setPointerCapture(e.pointerId); move(e.clientX, e.clientY); });
  j.addEventListener("pointermove", e => { if (base === e.pointerId) move(e.clientX, e.clientY); });
  j.addEventListener("pointerup", end); j.addEventListener("pointercancel", end);
}
function toggleMap() { mapOpen = !mapOpen; $("#minimap").classList.toggle("show", mapOpen); }

/* ---------------- Ações do jogador ---------------- */
function nearestTask() {
  if (me.isImpostor) return null;
  let best = null, bd = USE_RANGE;
  for (const t of me.tasks) {
    if (t.done) continue;
    const d = Math.hypot(me.x - t.x * SCALE, me.y - t.y * SCALE);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}
function nearTable() { return me.alive && Math.hypot(me.x - TABLE.x, me.y - TABLE.y) < TABLE_RANGE; }
function nearestBody() {
  if (!me.alive) return null;
  let best = null, bd = REPORT_RANGE;
  for (const b of bodies) { const d = Math.hypot(me.x - b.x, me.y - b.y); if (d < bd) { bd = d; best = b; } }
  return best;
}
function killTarget() {
  if (!me.isImpostor || !me.alive || me.killCd > 0) return null;
  let best = null, bd = KILL_RANGE;
  for (const p of players) {
    if (p === me || !p.alive || p.isImpostor) continue;
    const d = dist(me, p); if (d < bd) { bd = d; best = p; }
  }
  return best;
}
function tryUse() {
  if (state !== "playing") return;
  const t = nearestTask();
  if (t) { openTask(t); return; }
  if (nearTable()) {
    if (emergencyUses <= 0) { toast("Sem usos de emergência restantes!"); return; }
    emergencyUses--; startMeeting(me, null); return;
  }
}
function tryReport() {
  if (state !== "playing") return;
  const b = nearestBody();
  if (b) startMeeting(me, b);
}
function tryKill() {
  if (state !== "playing") return;
  const v = killTarget();
  if (v) doKill(me, v);
}

/* ---------------- Matar ---------------- */
function doKill(killer, victim) {
  victim.alive = false;
  killer.killCd = killer.isPlayer ? KILL_CD : BOT_KILL_CD;
  killer.x = victim.x; killer.y = victim.y;
  bodies.push({ x: victim.x, y: victim.y, color: victim.color, id: victim.id, t: 0 });
  SFX.kill();
  // testemunhas
  for (const p of players) {
    if (!p.alive || p === killer || p === victim || p.isPlayer) continue;
    if (dist(p, victim) < WITNESS_RANGE && lineClear(p.x, p.y, victim.x, victim.y)) {
      p.suspicion[killer.id] = (p.suspicion[killer.id] || 0) + 100;
      p.mem.push({ id: killer.id, x: killer.x, y: killer.y, t: 0, kind: "kill" });
    }
  }
  if (victim.isPlayer) {
    $("#kill-flash").classList.add("show");
    setTimeout(() => $("#kill-flash").classList.remove("show"), 950);
    setTimeout(() => { if (state === "playing") toast("Você morreu! Como fantasma, termine suas tarefas.", 3000); }, 1000);
    closeTask();
  } else if (killer.isPlayer) {
    killFlashT = 0.25;
  }
  checkWin();
}

/* ---------------- Update mundo ---------------- */
function updateWorld(dt) {
  // jogador (fantasmas também se movem)
  {
    let dx = 0, dy = 0;
    if (keys["w"] || keys["arrowup"]) dy -= 1;
    if (keys["s"] || keys["arrowdown"]) dy += 1;
    if (keys["a"] || keys["arrowleft"]) dx -= 1;
    if (keys["d"] || keys["arrowright"]) dx += 1;
    if (joy.active) { dx = joy.x; dy = joy.y; }
    const len = Math.hypot(dx, dy);
    me.moving = len > 0.1 && state === "playing";
    if (me.moving) {
      dx /= len || 1; dy /= len || 1;
      const sp = me.speed * (me.alive ? 1 : 1.25);
      moveEntity(me, dx * sp * dt, dy * sp * dt, !me.alive);
      if (Math.abs(dx) > 0.05) me.dir = dx > 0 ? 1 : -1;
      me.animT += dt * 1.3;
    }
  }
  if (me.killCd > 0) me.killCd = Math.max(0, me.killCd - dt);
  if (killFlashT > 0) killFlashT -= dt;

  // bots
  for (const p of players) if (!p.isPlayer) updateBot(p, dt);

  // corpos
  for (const b of bodies) b.t += dt;

  // câmera
  cam.x += (me.x - cam.x) * Math.min(1, dt * 6);
  cam.y += (me.y - cam.y) * Math.min(1, dt * 6);

  updateButtons();
}
function moveEntity(p, dx, dy, ghost) {
  if (ghost) { p.x += dx; p.y += dy; p.x = Math.max(20, Math.min(WORLD_W - 20, p.x)); p.y = Math.max(20, Math.min(WORLD_H - 20, p.y)); return; }
  if (isWalk(p.x + dx, p.y)) p.x += dx;
  if (isWalk(p.x, p.y + dy)) p.y += dy;
}

/* ---------------- IA dos bots ---------------- */
function updateBot(p, dt) {
  if (p.killCd > 0) p.killCd = Math.max(0, p.killCd - dt);
  // memoria decai
  for (const m of p.mem) m.t += dt;
  p.mem = p.mem.filter(m => m.t < 6);

  // tripulante morto continua tarefas como fantasma
  if (!p.alive) {
    if (!p.isImpostor) ghostWork(p, dt);
    return;
  }

  p.thinkT -= dt;
  if (p.isImpostor) impAI(p, dt); else crewAI(p, dt);

  // movimento ao longo do path
  if (p.path && p.pathI < p.path.length) {
    const [tx, ty] = p.path[p.pathI];
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (d < 8) { p.pathI++; }
    else {
      const sp = p.speed;
      moveEntity(p, dx / d * sp * dt, dy / d * sp * dt, false);
      if (Math.abs(dx) > 1) p.dir = dx > 0 ? 1 : -1;
      p.moving = true; p.animT += dt * 1.2;
    }
  } else {
    p.moving = false;
  }
}
function setTarget(p, tx, ty) {
  p.target = { x: tx, y: ty };
  p.path = findPath(p.x, p.y, tx, ty);
  p.pathI = 0;
}
function ghostWork(p, dt) {
  const remaining = p.tasks.filter(t => !t.done);
  if (!remaining.length) return;
  p.taskTimer += dt;
  if (p.taskTimer > 9) {
    p.taskTimer = 0;
    remaining[0].done = true;
    globalDone++; updateTaskbar(); checkWin();
  }
}
function crewAI(p, dt) {
  // reportar corpo visto
  if (p.reportT > 0) {
    p.reportT -= dt;
    if (p.reportT <= 0 && state === "playing") { startMeeting(p, p.sawBody); return; }
  }
  for (const b of bodies) {
    if (p.sawBody) break;
    if (dist(p, b) < 230 && lineClear(p.x, p.y, b.x, b.y)) {
      // suspeita de quem estava perto
      for (const m of p.mem) if (m.kind === "near") {
        const dd = Math.hypot(m.x - b.x, m.y - b.y);
        if (dd < 260) p.suspicion[m.id] = (p.suspicion[m.id] || 0) + 30;
      }
      p.sawBody = b; p.reportT = rand(0.8, 1.8);
      break;
    }
  }
  // registra quem está perto (memória)
  if (p.thinkT <= 0) {
    p.thinkT = rand(0.6, 1.2);
    for (const o of players) if (o !== p && o.alive && dist(p, o) < 240 && lineClear(p.x, p.y, o.x, o.y))
      p.mem.push({ id: o.id, x: o.x, y: o.y, t: 0, kind: "near" });
  }
  // tarefas
  const remaining = p.tasks.filter(t => !t.done);
  if (p.mode === "task") {
    p.taskTimer -= dt;
    if (p.taskTimer <= 0) {
      p.curTask.done = true; globalDone++; updateTaskbar();
      p.mode = "wander"; p.thinkT = rand(0.5, 1.5); checkWin();
    }
    return;
  }
  if (p.mode === "goto" && p.curTask && Math.hypot(p.x - p.curTask.x * SCALE, p.y - p.curTask.y * SCALE) < 60) {
    p.mode = "task"; p.taskTimer = rand(3, 5.5); p.moving = false; p.path = []; p.pathI = 0;
    return;
  }
  if (!p.target || p.pathI >= p.path.length) {
    if (remaining.length && Math.random() < 0.85) {
      const t = pick(remaining);
      p.curTask = t; p.mode = "goto";
      setTarget(p, t.x * SCALE + rand(-30, 30), t.y * SCALE + rand(-30, 30));
    } else {
      const r = pick(ROOMS);
      p.mode = "wander"; p.curTask = null;
      setTarget(p, r.x * SCALE + rand(-50, 50), r.y * SCALE + rand(-50, 50));
    }
  }
}
function impAI(p, dt) {
  if (p.thinkT <= 0) {
    p.thinkT = rand(0.5, 1.0);
    // procura vítima isolada
    if (p.killCd <= 0) {
      let best = null, bd = 1e9;
      for (const v of players) {
        if (!v.alive || v.isImpostor) continue;
        const d = dist(p, v);
        if (d > 600) continue;
        // testemunhas?
        let witness = false;
        for (const o of players) {
          if (!o.alive || o === p || o === v || o.isImpostor) continue;
          if (dist(o, v) < WITNESS_RANGE && lineClear(o.x, o.y, v.x, v.y)) { witness = true; break; }
        }
        if (!witness && d < bd) { bd = d; best = v; }
      }
      if (best) {
        p.mode = "hunt"; p.huntTarget = best;
        setTarget(p, best.x, best.y);
      }
    }
    if (p.mode !== "hunt" && (!p.target || p.pathI >= p.path.length)) {
      const r = pick(ROOMS);
      p.mode = "wander";
      setTarget(p, r.x * SCALE + rand(-60, 60), r.y * SCALE + rand(-60, 60));
    }
  }
  if (p.mode === "hunt" && p.huntTarget) {
    const v = p.huntTarget;
    if (!v.alive) { p.mode = "wander"; p.huntTarget = null; return; }
    if (dist(p, v) < KILL_RANGE * 0.9 && p.killCd <= 0) {
      // recheck witness
      let witness = false;
      for (const o of players) {
        if (!o.alive || o === p || o === v || o.isImpostor) continue;
        if (dist(o, v) < WITNESS_RANGE && lineClear(o.x, o.y, v.x, v.y)) { witness = true; break; }
      }
      if (!witness) { doKill(p, v); p.mode = "wander"; p.huntTarget = null; const r = pick(ROOMS); setTarget(p, r.x * SCALE, r.y * SCALE); }
      else { p.mode = "wander"; p.huntTarget = null; }
    } else if (p.thinkT <= 0.05) {
      setTarget(p, v.x, v.y);
    }
  }
}

/* ---------------- Botões HUD ---------------- */
function updateButtons() {
  const use = $("#use-btn"), rep = $("#report-btn"), kill = $("#kill-btn");
  const t = nearestTask(), table = nearTable(), body = nearestBody();
  use.classList.toggle("hidden", !(t || table));
  rep.classList.toggle("hidden", !body);
  if (me.isImpostor && me.alive) {
    kill.classList.remove("hidden");
    const v = killTarget();
    kill.classList.toggle("ready", me.killCd <= 0 && !!v);
    kill.disabled = me.killCd > 0 || !v;
    kill.querySelector(".cd").textContent = me.killCd > 0 ? Math.ceil(me.killCd) : "";
  } else kill.classList.add("hidden");
}

/* ---------------- Render ---------------- */
const canvas = $("#game-canvas"), ctx = canvas.getContext("2d");
let VW = 0, VH = 0, DPR = 1;
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  VW = innerWidth; VH = innerHeight;
  canvas.width = VW * DPR; canvas.height = VH * DPR;
  canvas.style.width = VW + "px"; canvas.style.height = VH + "px";
}
addEventListener("resize", resize);

function worldToScreen(wx, wy) {
  return [(wx - cam.x) * ZOOM + VW / 2, (wy - cam.y) * ZOOM + VH / 2];
}
function renderWorld() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, VW, VH);
  // estrelas (parallax)
  const st = imgs.stars;
  if (st) {
    const px = (-cam.x * 0.15) % st.width, py = (-cam.y * 0.15) % st.height;
    for (let x = px - st.width; x < VW + st.width; x += st.width)
      for (let y = py - st.height; y < VH + st.height; y += st.height)
        ctx.drawImage(st, x, y);
  }
  // mundo
  const [ox, oy] = worldToScreen(0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(imgs.world, ox, oy, WORLD_W * ZOOM, WORLD_H * ZOOM);
  ctx.imageSmoothingEnabled = true;

  // nomes das salas
  ctx.textAlign = "center"; ctx.font = "bold 15px Trebuchet MS";
  for (const r of ROOMS) {
    const [sx, sy] = worldToScreen(r.x * SCALE, r.y * SCALE);
    if (sx < -100 || sx > VW + 100 || sy < -50 || sy > VH + 50) continue;
    ctx.fillStyle = "rgba(200,215,240,.28)";
    ctx.fillText(r.name.toUpperCase(), sx, sy + 4);
  }

  // mesa de emergência já faz parte do mapa — destaque quando o jogador está perto
  if (me.alive && Math.hypot(me.x - TABLE.x, me.y - TABLE.y) < TABLE_RANGE) {
    const [sx, sy] = worldToScreen(TABLE.x, TABLE.y);
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 200);
    ctx.save();
    ctx.strokeStyle = `rgba(255,70,70,${0.5 + pulse * 0.4})`; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(sx, sy, (38 + pulse * 4) * ZOOM, 0, 7); ctx.stroke();
    ctx.restore();
  }

  // marcadores de tarefa
  if (!me.isImpostor) {
    const bob = Math.sin(performance.now() / 250) * 6;
    for (const t of me.tasks) {
      if (t.done) continue;
      const [sx, sy] = worldToScreen(t.x * SCALE, t.y * SCALE);
      ctx.save();
      ctx.fillStyle = "rgba(255,217,77,.18)";
      ctx.beginPath(); ctx.arc(sx, sy, 34 * ZOOM, 0, 7); ctx.fill();
      ctx.fillStyle = "#ffd94d"; ctx.strokeStyle = "#7a5b00"; ctx.lineWidth = 3;
      ctx.font = "bold 34px Trebuchet MS";
      ctx.strokeText("!", sx, sy - 30 * ZOOM + bob); ctx.fillText("!", sx, sy - 30 * ZOOM + bob);
      ctx.restore();
    }
  }

  // corpos
  for (const b of bodies) {
    const [sx, sy] = worldToScreen(b.x, b.y);
    const img = atlases[b.color], h = CHAR_H * 0.8 * ZOOM, w = h * CW / CH;
    ctx.drawImage(img, META.dead * CW, 0, CW, CH, sx - w / 2, sy - h, w, h);
  }

  // personagens (ordenados por y)
  const sorted = players.filter(p => p.alive || p.isPlayer).sort((a, b) => a.y - b.y);
  for (const p of sorted) drawCrew(p);

  // flash de kill (borda vermelha)
  if (killFlashT > 0) {
    ctx.fillStyle = `rgba(180,0,0,${killFlashT * 1.2})`;
    ctx.fillRect(0, 0, VW, VH);
  }

  if (mapOpen) renderMinimap();
}
function drawCrew(p) {
  const [sx, sy] = worldToScreen(p.x, p.y);
  if (sx < -120 || sx > VW + 120 || sy < -150 || sy > VH + 150) return;
  const img = atlases[p.color];
  const ghost = !p.alive;
  const M = META;
  let cell;
  if (ghost) cell = p.moving ? M.ghost_walk_start + Math.floor(p.animT * 6) % M.ghost_walk_count : M.ghost_idle;
  else cell = p.moving ? M.walk_start + Math.floor(p.animT * 6) % M.walk_count : M.idle;
  const h = CHAR_H * ZOOM, w = h * CW / CH;
  const bob = (p.moving && !ghost) ? Math.abs(Math.sin(p.animT * 9)) * 3.5 * ZOOM : 0;
  ctx.save();
  if (ghost) ctx.globalAlpha = 0.55;
  ctx.translate(sx, sy - bob);
  ctx.scale(p.dir, 1);
  ctx.drawImage(img, cell * CW, 0, CW, CH, -w / 2, -h, w, h);
  ctx.restore();
  // nome
  ctx.textAlign = "center"; ctx.font = "bold 13px Trebuchet MS";
  let col = "#fff";
  if (p.isPlayer) col = "#ffd94d";
  else if (me.isImpostor && p.isImpostor) col = "#ff5252";
  ctx.lineWidth = 3; ctx.strokeStyle = "rgba(0,0,0,.8)";
  ctx.strokeText(p.name, sx, sy - h - 6);
  ctx.fillStyle = col; ctx.fillText(p.name, sx, sy - h - 6);
}
function renderMinimap() {
  const mc = $("#minimap"), mctx = mc.getContext("2d");
  const sw = mc.width, sh = mc.height, s = sw / MAP_W;
  mctx.clearRect(0, 0, sw, sh);
  mctx.drawImage(imgs.world, 0, 0, sw, MAP_H * s);
  // tarefas
  if (!me.isImpostor) for (const t of me.tasks) {
    if (t.done) continue;
    mctx.fillStyle = "#ffd94d";
    mctx.beginPath(); mctx.arc(t.x * s, t.y * s, 4, 0, 7); mctx.fill();
  }
  // jogador
  const rgb = window.SPRITE_COLORS[me.color];
  mctx.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  mctx.strokeStyle = "#fff"; mctx.lineWidth = 1.5;
  mctx.beginPath(); mctx.arc(me.x / SCALE * s, me.y / SCALE * s, 5, 0, 7); mctx.fill(); mctx.stroke();
}

/* ---------------- Tarefas (minigames) ---------------- */
function openTask(t) {
  currentTask = t; state = "task"; me.moving = false;
  $("#task-overlay").classList.remove("hidden");
  const c = $("#task-content"); c.innerHTML = "";
  SFX.task();
  BUILDERS[t.id](c, t);
}
function closeTask() {
  if (state !== "task") return;
  if (taskCleanup) { taskCleanup(); taskCleanup = null; }
  $("#task-overlay").classList.add("hidden");
  $("#task-content").innerHTML = "";
  currentTask = null; state = "playing";
}
function completeTask(t) {
  if (t.done) return;
  t.done = true; globalDone++;
  if (t._li) t._li.classList.add("done");
  updateTaskbar(); SFX.ding();
  const c = $("#task-content");
  c.innerHTML = `<div class="task-done-msg">✓ TAREFA CONCLUÍDA</div>`;
  setTimeout(() => { closeTask(); checkWin(); }, 900);
}
$("#task-close").onclick = closeTask;

const BUILDERS = {
  /* --- Fiação --- */
  wires(c, t) {
    c.innerHTML = `<div class="task-title">Consertar Fiação</div><div class="task-sub">Ligue os fios da mesma cor</div><canvas id="wires-canvas" width="520" height="380"></canvas>`;
    const cv = $("#wires-canvas"), g = cv.getContext("2d");
    const cols = [["#e03131","red"],["#3b5bdb","blue"],["#f5c518","yellow"],["#e64980","pink"]];
    const left = cols.map((cc, i) => ({ col: cc[0], y: 60 + i * 85 }));
    const right = shuffle(cols.map((cc, i) => ({ col: cc[0], y: 60 + i * 85 })));
    const conn = {}; let drag = null, mx = 0, my = 0;
    const LX = 40, RX = 480;
    function draw() {
      g.fillStyle = "#15181f"; g.fillRect(0, 0, 520, 380);
      g.fillStyle = "#0c0e13"; g.fillRect(0, 0, 26, 380); g.fillRect(494, 0, 26, 380);
      for (let i = 0; i < 4; i++) {
        g.fillStyle = "#2a2e38"; g.fillRect(0, left[i].y - 16, 26, 32); g.fillRect(494, right[i].y - 16, 26, 32);
      }
      // conexões feitas
      for (const li in conn) {
        const ri = conn[li];
        g.strokeStyle = left[li].col; g.lineWidth = 9; g.lineCap = "round";
        g.beginPath(); g.moveTo(LX, left[li].y); g.bezierCurveTo(200, left[li].y, 320, right[ri].y, RX, right[ri].y); g.stroke();
      }
      if (drag !== null) {
        g.strokeStyle = left[drag].col; g.lineWidth = 9; g.lineCap = "round";
        g.beginPath(); g.moveTo(LX, left[drag].y); g.bezierCurveTo(200, left[drag].y, mx - 80, my, mx, my); g.stroke();
      }
      // nós
      for (let i = 0; i < 4; i++) {
        g.fillStyle = left[i].col; g.fillRect(LX - 14, left[i].y - 13, 22, 26);
        g.fillStyle = right[i].col; g.fillRect(RX - 8, right[i].y - 13, 22, 26);
        if (conn[i] !== undefined) { g.fillStyle = "#fff"; g.font = "16px sans-serif"; g.fillText("✓", LX - 30, left[i].y + 5); }
      }
    }
    function pos(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; }
    cv.onpointerdown = e => {
      const [x, y] = pos(e);
      for (let i = 0; i < 4; i++) if (Math.abs(y - left[i].y) < 22 && x < 90 && conn[i] === undefined) { drag = i; cv.setPointerCapture(e.pointerId); }
      draw();
    };
    cv.onpointermove = e => { const [x, y] = pos(e); mx = x; my = y; if (drag !== null) draw(); };
    cv.onpointerup = e => {
      const [x, y] = pos(e);
      if (drag !== null && x > 430) {
        for (let i = 0; i < 4; i++) if (Math.abs(y - right[i].y) < 22 && right[i].col === left[drag].col && !Object.values(conn).includes(i)) {
          conn[drag] = i; SFX.click();
        }
      }
      drag = null; draw();
      if (Object.keys(conn).length === 4) setTimeout(() => completeTask(t), 350);
    };
    draw();
  },

  /* --- Cartão --- */
  card(c, t) {
    c.innerHTML = `<div class="task-title">Passar Cartão</div><div class="task-sub">Arraste o cartão na velocidade certa</div>
      <div class="card-stage">
        <img class="card-reader-img" src="assets/card_reader.png">
        <div class="card-display" id="card-display">INSIRA O CARTÃO</div>
        <div class="card-rail-wrap">
          <img class="card-rail-img" src="assets/card_rail.png">
          <img class="card-id-img" id="card-id" src="assets/card_id.png">
        </div>
      </div>`;
    const cardEl = $("#card-id"), disp = $("#card-display"), wrap = cardEl.parentElement;
    let startX = 0, startT = 0, dragging = false, done = false;
    const maxX = () => wrap.clientWidth - cardEl.clientWidth;
    function setX(x) { cardEl.style.left = Math.max(0, Math.min(maxX(), x)) + "px"; }
    setX(0);
    cardEl.onpointerdown = e => { if (done) return; dragging = true; startX = e.clientX; startT = performance.now(); cardEl.classList.add("grabbed"); cardEl.setPointerCapture(e.pointerId); disp.textContent = "LENDO..."; disp.style.color = "#baffc9"; };
    cardEl.onpointermove = e => { if (!dragging) return; setX(e.clientX - startX); };
    cardEl.onpointerup = e => {
      if (!dragging) return; dragging = false; cardEl.classList.remove("grabbed");
      const dur = (performance.now() - startT) / 1000;
      const reached = parseFloat(cardEl.style.left) >= maxX() * 0.9;
      if (!reached) { disp.textContent = "PASSE COMPLETO NECESSÁRIO"; disp.style.color = "#ffb3b3"; setX(0); return; }
      if (dur < 0.35) { disp.textContent = "RÁPIDO DEMAIS"; disp.style.color = "#ffb3b3"; SFX.click(); setX(0); }
      else if (dur > 1.4) { disp.textContent = "LENTO DEMAIS"; disp.style.color = "#ffb3b3"; SFX.click(); setX(0); }
      else { disp.textContent = "ACEITO ✓"; disp.style.color = "#baffc9"; done = true; setTimeout(() => completeTask(t), 500); }
    };
  },

  /* --- Upload --- */
  upload(c, t) {
    c.innerHTML = `<div class="task-title">Enviar Dados</div><div class="task-sub">Inicie o envio e aguarde</div>
      <div class="upload-stage">
        <img class="upload-monitor-img" src="assets/upload_monitor.png">
        <img class="upload-folder" id="up-folder" src="assets/folder.png">
        <div class="upload-bar"><div class="upload-bar-fill" id="up-fill"></div><span id="up-pct">0%</span></div>
      </div>
      <button class="task-btn" id="up-btn">ENVIAR</button>`;
    const btn = $("#up-btn"), fill = $("#up-fill"), pct = $("#up-pct"), folder = $("#up-folder");
    let iv = null;
    btn.onclick = () => {
      btn.disabled = true; folder.classList.add("go"); SFX.click();
      let p = 0;
      iv = setInterval(() => {
        p += 100 / 40;
        fill.style.width = Math.min(100, p) + "%"; pct.textContent = Math.floor(Math.min(100, p)) + "%";
        if (p >= 100) { clearInterval(iv); iv = null; setTimeout(() => completeTask(t), 300); }
      }, 100);
    };
    taskCleanup = () => { if (iv) clearInterval(iv); };
  },

  /* --- Asteroides --- */
  asteroids(c, t) {
    c.innerHTML = `<div class="task-title">Destruir Asteroides</div><div class="task-sub">Toque nos asteroides (0/8)</div><canvas id="asteroids-canvas" width="520" height="400"></canvas>`;
    const cv = $("#asteroids-canvas"), g = cv.getContext("2d");
    const sub = c.querySelector(".task-sub");
    let rocks = [], booms = [], killed = 0, raf = 0, mx = 260, my = 200, spawnT = 0;
    const rockImgs = [imgs.asteroid1, imgs.asteroid2, imgs.asteroid3];
    function spawn() {
      const side = Math.floor(Math.random() * 4);
      let x, y, vx, vy;
      const sp = rand(30, 70);
      if (side === 0) { x = -40; y = rand(40, 360); vx = sp; vy = rand(-20, 20); }
      else if (side === 1) { x = 560; y = rand(40, 360); vx = -sp; vy = rand(-20, 20); }
      else if (side === 2) { x = rand(40, 480); y = -40; vx = rand(-20, 20); vy = sp; }
      else { x = rand(40, 480); y = 440; vx = rand(-20, 20); vy = -sp; }
      rocks.push({ x, y, vx, vy, img: pick(rockImgs), r: rand(26, 40), rot: rand(0, 6), vr: rand(-1, 1) });
    }
    for (let i = 0; i < 4; i++) spawn();
    let last = performance.now();
    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      spawnT -= dt; if (spawnT <= 0 && rocks.length < 7) { spawn(); spawnT = rand(0.5, 1.2); }
      g.clearRect(0, 0, 520, 400);
      g.drawImage(imgs.weapons_screen, 0, 0, 520, 400);
      for (const r of rocks) {
        r.x += r.vx * dt; r.y += r.vy * dt; r.rot += r.vr * dt;
        g.save(); g.translate(r.x, r.y); g.rotate(r.rot);
        g.drawImage(r.img, -r.r, -r.r, r.r * 2, r.r * 2); g.restore();
      }
      rocks = rocks.filter(r => r.x > -80 && r.x < 600 && r.y > -80 && r.y < 480);
      for (const b of booms) { b.t += dt; const s = 1 + b.t * 2; g.globalAlpha = Math.max(0, 1 - b.t * 2.5); g.drawImage(imgs.explosion, b.x - 40 * s, b.y - 40 * s, 80 * s, 80 * s); g.globalAlpha = 1; }
      booms = booms.filter(b => b.t < 0.4);
      g.drawImage(imgs.crosshair, mx - 22, my - 22, 44, 44);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    function pos(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; }
    cv.onpointermove = e => { [mx, my] = pos(e); };
    cv.onpointerdown = e => {
      const [x, y] = pos(e); mx = x; my = y;
      for (let i = rocks.length - 1; i >= 0; i--) {
        if (Math.hypot(rocks[i].x - x, rocks[i].y - y) < rocks[i].r + 12) {
          booms.push({ x: rocks[i].x, y: rocks[i].y, t: 0 });
          rocks.splice(i, 1); killed++; SFX.click();
          sub.textContent = `Toque nos asteroides (${killed}/8)`;
          if (killed >= 8) { cancelAnimationFrame(raf); setTimeout(() => completeTask(t), 300); }
          break;
        }
      }
    };
    taskCleanup = () => cancelAnimationFrame(raf);
  },

  /* --- Manifold --- */
  manifolds(c, t) {
    c.innerHTML = `<div class="task-title">Destravar Manifold</div><div class="task-sub">Toque nos números de 1 a 10 em ordem</div>
      <div class="manifold-stage"><img class="manifold-screen-img" src="assets/manifold_screen.png"><div class="manifold-grid" id="mani-grid"></div></div>`;
    const grid = $("#mani-grid");
    const nums = shuffle([1,2,3,4,5,6,7,8,9,10]);
    let next = 1;
    nums.forEach(n => {
      const b = document.createElement("button");
      b.className = "num-tile"; b.textContent = n;
      b.onclick = () => {
        if (n === next) { b.classList.add("hit"); next++; SFX.click(); if (next > 10) setTimeout(() => completeTask(t), 300); }
        else { b.classList.add("err"); SFX.task(); setTimeout(() => { grid.querySelectorAll(".num-tile").forEach(x => x.classList.remove("hit", "err")); next = 1; }, 350); }
      };
      grid.appendChild(b);
    });
  },

  /* --- Combustível --- */
  fuel(c, t) {
    c.innerHTML = `<div class="task-title">Abastecer Motor</div><div class="task-sub">Segure o botão para encher o tanque</div>
      <div class="fuel-stage"><img class="fuel-panel-img" src="assets/fuel_panel.png"><div class="fuel-fill" id="fuel-fill"></div></div>
      <button class="fuel-btn" id="fuel-btn">SEGURAR PARA ABASTECER</button>`;
    const fill = $("#fuel-fill"), btn = $("#fuel-btn");
    let holding = false, level = 0, raf = 0, last = 0, done = false;
    function frame(now) {
      if (!last) last = now;
      const dt = (now - last) / 1000; last = now;
      if (holding && !done) { level = Math.min(1, level + dt / 3); fill.style.height = (level * 57) + "%"; if (level >= 1) { done = true; setTimeout(() => completeTask(t), 300); } }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    const down = e => { holding = true; e.preventDefault(); };
    const up = () => holding = false;
    btn.addEventListener("pointerdown", down); btn.addEventListener("pointerup", up); btn.addEventListener("pointerleave", up);
    taskCleanup = () => cancelAnimationFrame(raf);
  },
};

/* ---------------- Reunião / Votação ---------------- */
function startMeeting(reporter, body) {
  if (state === "meeting") return;
  closeTask();
  state = "meeting";
  SFX.alarm();
  bodies = [];
  showScreen("meeting");
  $("#discuss-splash").classList.remove("hidden");
  $("#vote-wrap").classList.add("hidden");
  const reason = body ? `${reporter.name} reportou o corpo de ${players.find(p => p.id === body.id).name}` : `${reporter.name} convocou uma reunião de emergência`;
  setTimeout(() => {
    $("#discuss-splash").classList.add("hidden");
    $("#vote-wrap").classList.remove("hidden");
    openVoting(reason);
  }, 1800);
}
function openVoting(reason) {
  const alive = players.filter(p => p.alive);
  meeting = { votes: {}, myVote: null, timer: 30, botTimers: [], done: false, reason };
  const grid = $("#vote-grid"); grid.innerHTML = "";
  players.forEach(p => {
    const row = document.createElement("div");
    row.className = "voter-row" + (p.alive ? "" : " dead");
    row.dataset.id = p.id;
    const av = p.alive ? avatars[p.color] : deadAvatars[p.color];
    row.innerHTML = `<img src="${av.src}"><span class="voter-name">${p.name}${p.isPlayer ? ' <span class="you">(você)</span>' : ""}</span><span class="vote-dots"></span>`;
    if (p.alive && me.alive) row.onclick = () => castVote(p.id, row);
    grid.appendChild(row);
    p._row = row;
  });
  $("#skip-vote").classList.remove("selected");
  $("#skip-vote").onclick = () => { if (me.alive) castVote("skip", null); };
  $("#vote-hint").textContent = me.alive ? "Toque em um jogador para votar" : "Você está morto — apenas observe";
  // chat
  const log = $("#chat-log"); log.innerHTML = "";
  addChat(reason, null, true);
  scheduleBotChat(alive);
  // votos dos bots
  alive.filter(p => !p.isPlayer).forEach(p => {
    const delay = rand(2500, 16000);
    meeting.botTimers.push(setTimeout(() => botVote(p), delay));
  });
  // timer
  $("#vote-timer").textContent = meeting.timer;
  meeting.tick = setInterval(() => {
    meeting.timer--; $("#vote-timer").textContent = meeting.timer;
    if (meeting.timer <= 0) endVoting();
  }, 1000);
}
function addChat(text, p, sys = false) {
  const log = $("#chat-log");
  const div = document.createElement("div");
  div.className = "chat-msg" + (sys ? " sys" : "");
  if (p) {
    const rgb = window.SPRITE_COLORS[p.color];
    div.innerHTML = `<b style="color:rgb(${rgb[0]},${rgb[1]},${rgb[2]})">${p.name}:</b> ${text}`;
  } else div.textContent = text;
  log.appendChild(div);
  $("#chat-panel").scrollTop = $("#chat-panel").scrollHeight;
}
function scheduleBotChat(alive) {
  const lines = [];
  for (const p of alive) {
    if (p.isPlayer) continue;
    const sus = Object.entries(p.suspicion).sort((a, b) => b[1] - a[1]);
    if (sus.length && sus[0][1] >= 50) {
      const target = players[+sus[0][0]];
      if (target.alive) lines.push([p, pick([`Eu vi ${target.name} perto do corpo!`, `${target.name} é muito sus!`, `Foi o ${target.name}, eu vi!`, `${target.name} estava agindo estranho...`])]);
    } else if (p.isImpostor) {
      const crew = alive.filter(o => !o.isImpostor && o !== p);
      if (crew.length) { const tgt = pick(crew); lines.push([p, pick([`Acho que foi o ${tgt.name}.`, `${tgt.name} estava sozinho na hora.`, `Não sei, mas ${tgt.name} é sus.`])]); }
    } else {
      lines.push([p, pick(["Onde foi o corpo?", "Eu estava fazendo tarefas.", "Não vi nada...", "Alguém viu algo?", "Vamos pular?", "Eu estava no Reactor.", "Sus demais isso tudo."])]);
    }
  }
  shuffle(lines).forEach((ln, i) => {
    meeting.botTimers.push(setTimeout(() => { if (!meeting.done) addChat(ln[1], ln[0]); }, 1200 + i * rand(900, 1800)));
  });
}
function castVote(target, row) {
  if (!meeting || meeting.done || !me.alive) return;
  meeting.myVote = target;
  document.querySelectorAll(".voter-row").forEach(r => r.classList.remove("selected"));
  $("#skip-vote").classList.toggle("selected", target === "skip");
  if (row) row.classList.add("selected");
  SFX.vote();
  $("#vote-hint").textContent = target === "skip" ? "Você pulou o voto" : `Voto em ${players.find(p => p.id === target).name} registrado`;
  meeting.votes[me.id] = target;
  checkAllVoted();
}
function botVote(p) {
  if (!meeting || meeting.done || !p.alive) return;
  let target = "skip";
  if (p.isImpostor) {
    const crew = players.filter(o => o.alive && !o.isImpostor && o !== p);
    if (crew.length) {
      const sorted = crew.sort((a, b) => (p.suspicion[b.id] || 0) - (p.suspicion[a.id] || 0));
      target = Math.random() < 0.6 ? sorted[0].id : pick(crew).id;
    }
  } else {
    const sus = Object.entries(p.suspicion).filter(([id]) => players[+id].alive).sort((a, b) => b[1] - a[1]);
    if (sus.length && sus[0][1] >= 50) target = +sus[0][0];
    else if (Math.random() < 0.35) { const others = players.filter(o => o.alive && o !== p); target = pick(others).id; }
  }
  meeting.votes[p.id] = target;
  const row = p._row;
  if (row && !row.querySelector(".voted-mark")) { const m = document.createElement("span"); m.className = "voted-mark"; m.textContent = "🗳️"; row.appendChild(m); }
  checkAllVoted();
}
function checkAllVoted() {
  const alive = players.filter(p => p.alive);
  if (alive.every(p => meeting.votes[p.id] !== undefined)) setTimeout(endVoting, 800);
}
function endVoting() {
  if (!meeting || meeting.done) return;
  meeting.done = true;
  clearInterval(meeting.tick);
  meeting.botTimers.forEach(clearTimeout);
  // mostra dots
  const tally = {};
  for (const voter in meeting.votes) {
    const t = meeting.votes[voter];
    const key = String(t);
    (tally[key] = tally[key] || []).push(+voter);
  }
  for (const key in tally) {
    const row = key === "skip" ? null : players[+key]._row;
    const cont = row ? row.querySelector(".vote-dots") : null;
    if (cont) for (const vid of tally[key]) {
      const d = document.createElement("span"); d.className = "vote-dot";
      const rgb = window.SPRITE_COLORS[players[vid].color];
      d.style.background = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`; cont.appendChild(d);
    }
  }
  const skipCount = (tally["skip"] || []).length;
  let max = 0, ejectId = null, tie = false;
  for (const key in tally) {
    if (key === "skip") continue;
    const n = tally[key].length;
    if (n > max) { max = n; ejectId = +key; tie = false; }
    else if (n === max) tie = true;
  }
  if (tie || ejectId === null || skipCount >= max) ejectId = null;
  addChat(ejectId === null ? "Ninguém foi ejetado." : `${players[ejectId].name} foi o mais votado.`, null, true);
  setTimeout(() => {
    if (ejectId !== null) doEjection(players[ejectId]);
    else { resumeAfterMeeting(); }
  }, 2600);
}
function resumeAfterMeeting() {
  meeting = null;
  // reset de estado dos bots e cooldown parcial
  for (const p of players) {
    p.sawBody = null; p.reportT = 0; p.path = []; p.pathI = 0; p.target = null; p.mode = "wander";
    if (p.isImpostor) p.killCd = Math.max(p.killCd, 10);
  }
  if (checkWin()) return;
  state = "playing"; showScreen("game");
}

/* ---------------- Ejeção ---------------- */
function doEjection(p) {
  p.alive = false;
  state = "ejection";
  showScreen("ejection");
  SFX.whoosh();
  const cv = $("#eject-canvas");
  cv.width = innerWidth; cv.height = innerHeight;
  const g = cv.getContext("2d");
  const txt = $("#eject-text");
  txt.classList.remove("show");
  txt.textContent = "";
  ejectAnim = { p, t: 0, x: -120, y: cv.height * 0.42, rot: 0 };
  setTimeout(() => {
    txt.textContent = `${p.name} foi ejetado.`;
    txt.classList.add("show");
  }, 1200);
  setTimeout(() => {
    txt.innerHTML = `${p.name} ${p.isImpostor ? "era <b style='color:#ff5252'>O IMPOSTOR</b>." : "<b style='color:#6ec6ff'>NÃO era o impostor</b>."}<br><span style="font-size:.6em;color:#9db1d6">${players.filter(o => o.alive && o.isImpostor).length} impostor(es) restante(s)</span>`;
  }, 3200);
  setTimeout(() => {
    ejectAnim = null;
    if (checkWin()) return;
    resumeAfterMeeting();
  }, 5600);
}
function updateEjection(dt) {
  if (!ejectAnim) return;
  const cv = $("#eject-canvas"), g = cv.getContext("2d");
  ejectAnim.t += dt;
  ejectAnim.x += dt * (cv.width + 240) / 5.2;
  ejectAnim.rot += dt * 1.2;
  g.clearRect(0, 0, cv.width, cv.height);
  const img = atlases[ejectAnim.p.color];
  const h = 110, w = h * CW / CH;
  g.save();
  g.translate(ejectAnim.x, ejectAnim.y + Math.sin(ejectAnim.t * 2) * 20);
  g.rotate(ejectAnim.rot);
  g.drawImage(img, 0, 0, CW, CH, -w / 2, -h / 2, w, h);
  g.restore();
}

/* ---------------- Vitória / Derrota ---------------- */
function checkWin() {
  if (state === "end") return true;
  const aliveImp = players.filter(p => p.alive && p.isImpostor).length;
  const aliveCrew = players.filter(p => p.alive && !p.isImpostor).length;
  let winner = null;
  if (aliveImp === 0) winner = "crew";
  else if (globalDone >= globalTotal) winner = "crew";
  else if (aliveImp >= aliveCrew) winner = "impostor";
  if (winner) { endGame(winner); return true; }
  return false;
}
function endGame(winner) {
  state = "end";
  if (meeting) { clearInterval(meeting.tick); meeting.botTimers.forEach(clearTimeout); meeting = null; }
  const playerWon = (winner === "impostor") === me.isImpostor;
  if (playerWon) SFX.win(); else SFX.lose();
  showScreen("endscreen");
  const title = $("#end-title");
  title.textContent = winner === "crew" ? "TRIPULANTES VENCEM" : "IMPOSTORES VENCEM";
  title.className = winner;
  $("#end-sub").textContent = playerWon ? "🎉 Você venceu!" : "💀 Você perdeu.";
  const roles = $("#end-roles"); roles.innerHTML = "";
  players.forEach(p => {
    const d = document.createElement("div");
    d.className = "end-role" + (p.isImpostor ? " imp" : "");
    d.innerHTML = `<img src="${avatars[p.color].src}"><span>${p.name}</span><b>${p.isImpostor ? "Impostor" : "Tripulante"}</b>`;
    roles.appendChild(d);
  });
}
$("#again-btn").onclick = () => { showScreen("menu"); state = "menu"; };

/* ---------------- Loop principal ---------------- */
function loop(t) {
  const dt = Math.min(0.05, (t - lastTime) / 1000 || 0);
  lastTime = t;
  if (state === "playing" || state === "task") {
    if (state === "playing") updateWorld(dt);
    else { // durante tarefa, mundo continua (bots), jogador parado
      for (const p of players) if (!p.isPlayer) updateBot(p, dt);
      for (const b of bodies) b.t += dt;
      if (me.killCd > 0) me.killCd = Math.max(0, me.killCd - dt);
      cam.x += (me.x - cam.x) * Math.min(1, dt * 6);
      cam.y += (me.y - cam.y) * Math.min(1, dt * 6);
    }
    renderWorld();
  } else if (state === "ejection") {
    updateEjection(dt);
  } else if (state === "menu") {
    previewT += dt; drawPreview();
  }
  requestAnimationFrame(loop);
}

/* ---------------- Botões / init ---------------- */
$("#use-btn").onclick = tryUse;
$("#report-btn").onclick = tryReport;
$("#kill-btn").onclick = tryKill;
$("#map-btn").onclick = toggleMap;
$("#mute-btn").onclick = () => { muted = !muted; $("#mute-btn").textContent = muted ? "🔇" : "🔊"; };

async function init() {
  // cores para UI
  try {
    const meta = await fetch("assets/sprites.json").then(r => r.json());
    window.SPRITE_COLORS = meta.colors;
    META = meta;
  } catch (e) {
    window.SPRITE_COLORS = { red:[197,17,17],blue:[19,46,209],green:[17,127,45],pink:[237,84,186],orange:[239,125,13],yellow:[245,245,87],black:[63,71,78],white:[214,224,240],purple:[107,47,187],brown:[113,73,30],cyan:[56,254,219],lime:[80,239,57] };
  }
  await loadAssets();
  resize();
  buildMenu();
  setupJoystick();
  requestAnimationFrame(loop);
}
init();
