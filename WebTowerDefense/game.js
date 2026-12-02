'use strict';

/* =========================================================
 *  랜덤 타워 디펜스 - 2D Canvas
 * ========================================================= */

// ---------- 기본 설정 ----------
const CELL = 48;
const COLS = 16;
const ROWS = 10;
const W = COLS * CELL;
const H = ROWS * CELL;

const MAX_TOWERS = 16;
const MAX_TIER = 4;
const SUMMON_COST = 50;
const START_GOLD = 150;
const START_LIVES = 20;
const BREAK_TIME = 6;            // 라운드 사이 대기 시간(초)
const BOSS_EVERY = 10;           // 보스 출현 주기
const MERGE_REQUIRE_SAME_TYPE = true; // true: 같은 종류+같은 등급 3개 / false: 같은 등급이면 종류 무관

// ---------- 이미지 (나중에 경로만 채우면 자동 적용, 비어 있으면 도형으로 그림) ----------
const SPRITE_PATHS = {
  tower: {
    archer: [null, null, null, null], // 등급 1~4 이미지 경로, 예: 'assets/archer1.png'
    mage:   [null, null, null, null],
    frost:  [null, null, null, null],
    cannon: [null, null, null, null],
  },
  enemy: { normal: null, fast: null, boss: null },
  tile:  { grass: null, path: null },
};

// ---------- 맵 (격자 좌표 웨이포인트, 직선 구간만) ----------
const MAPS = {
  rieul:  { name: 'ㄹ자',    points: [[0, 1], [14, 1], [14, 4], [1, 4], [1, 8], [15, 8]] },
  zigzag: { name: '지그재그', points: [[0, 1], [3, 1], [3, 8], [7, 8], [7, 1], [11, 1], [11, 8], [15, 8]] },
  spiral: { name: '나선형',   points: [[0, 1], [14, 1], [14, 8], [1, 8], [1, 3], [12, 3], [12, 6], [4, 6]] },
  digeut: { name: 'ㄷ자',    points: [[15, 1], [1, 1], [1, 8], [15, 8]] },
  zz:     { name: 'Z자',     points: [[0, 1], [14, 1], [1, 8], [15, 8]] }, // 대각선은 아래에서 계단식으로 변환
};

// ---------- 타워 종류 ----------
const TYPES = {
  archer: { name: '궁수',   short: '궁', color: '#43a047', dmg: 8,  rate: 1.6,  range: 2.6, desc: '빠른 단일 공격' },
  mage:   { name: '마법사', short: '마', color: '#8e24aa', dmg: 6,  rate: 0.9,  range: 2.3, splash: 0.9, desc: '범위 마법 공격' },
  frost:  { name: '얼음',   short: '빙', color: '#039be5', dmg: 3,  rate: 1.0,  range: 2.3, slow: 0.4, slowDur: 1.5, desc: '적 이동속도 감소' },
  cannon: { name: '대포',   short: '포', color: '#f4511e', dmg: 30, rate: 0.45, range: 3.2, splash: 0.45, desc: '느리지만 강력한 한 방' },
};
const TYPE_KEYS = Object.keys(TYPES);
const TIER_NAMES  = ['일반', '희귀', '영웅', '전설'];
const TIER_COLORS = ['#cfd8dc', '#42a5f5', '#ce93d8', '#ffca28'];

function towerStats(type, tier) {
  const b = TYPES[type];
  const t = tier - 1;
  return {
    dmg: b.dmg * Math.pow(3.4, t),
    rate: b.rate * Math.pow(1.12, t),
    range: (b.range + 0.25 * t) * CELL,
    splash: b.splash ? (b.splash + 0.15 * t) * CELL : 0,
    slow: b.slow ? Math.min(0.7, b.slow + 0.08 * t) : 0,
    slowDur: b.slowDur || 0,
  };
}

// ---------- 라운드 구성 ----------
function waveInfo(r) {
  const boss = r % BOSS_EVERY === 0;
  const fast = !boss && r % 5 === 0;
  const baseHp = Math.round(15 * Math.pow(1.17, r - 1) + 5 * r);
  let count = Math.min(12 + Math.floor(r / 2), 30);
  let hp = baseHp;
  let speed = Math.min(55 + r * 0.8, 100);
  if (fast) { hp = Math.round(hp * 0.7); speed *= 1.6; }
  if (boss) count = Math.floor(count / 2);
  return {
    boss, fast, count, hp, speed,
    reward: 2 + Math.floor(r / 4),
    bossHp: boss ? Math.round(baseHp * 20 * (1 + r / 40)) : 0,
    bossReward: 60 + r * 6,
    clearBonus: 15 + r * 3,
  };
}

// =========================================================
//  상태
// =========================================================
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const dpr = Math.min(window.devicePixelRatio || 1, 2);
canvas.width = W * dpr;
canvas.height = H * dpr;
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

let mapKey = 'rieul';
let pathCells, waypoints;
let towers, enemies, projectiles, effects;
let gold, lives, round, state, breakTimer;
let spawnQueue, spawnTimer, wave;
let selected = null, hover = null, drag = null;
let speed = 1, paused = false, seq = 0, time = 0;
let bestRound = 0;
try { bestRound = parseInt(localStorage.getItem('rtd_best') || '0', 10) || 0; } catch (e) { /* ignore */ }

// ---------- 스프라이트 로드 ----------
const sprites = { tower: {}, enemy: {}, tile: {} };
function loadImg(src) {
  if (!src) return null;
  const img = new Image();
  img.src = src;
  return img;
}
for (const k of TYPE_KEYS) sprites.tower[k] = SPRITE_PATHS.tower[k].map(loadImg);
for (const k in SPRITE_PATHS.enemy) sprites.enemy[k] = loadImg(SPRITE_PATHS.enemy[k]);
for (const k in SPRITE_PATHS.tile) sprites.tile[k] = loadImg(SPRITE_PATHS.tile[k]);
const ready = img => img && img.complete && img.naturalWidth > 0;

// =========================================================
//  맵 생성
// =========================================================
function buildMap(key) {
  // 대각선 구간은 가로→세로 계단으로 풀어서 직선만 남긴다
  const raw = MAPS[key].points;
  const pts = [raw[0]];
  for (let i = 1; i < raw.length; i++) {
    const [px, py] = pts[pts.length - 1];
    const [x, y] = raw[i];
    if (px !== x && py !== y) {
      // 계단: 한 칸씩 내려가며 가로로 이동
      const steps = Math.abs(y - py);
      const dx = (x - px) / steps;
      let cx = px, cy = py;
      for (let s = 0; s < steps; s++) {
        cx = Math.round(px + dx * (s + 1));
        pts.push([cx, cy]);
        cy += Math.sign(y - py);
        pts.push([cx, cy]);
      }
      if (cx !== x) pts.push([x, y]);
    } else {
      pts.push([x, y]);
    }
  }
  // 중복/일직선 점 정리
  const clean = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i], q = clean[clean.length - 1];
    if (p[0] === q[0] && p[1] === q[1]) continue;
    clean.push(p);
  }

  pathCells = new Set();
  for (let i = 0; i < clean.length - 1; i++) {
    const [x1, y1] = clean[i], [x2, y2] = clean[i + 1];
    const dx = Math.sign(x2 - x1), dy = Math.sign(y2 - y1);
    let x = x1, y = y1;
    pathCells.add(x + ',' + y);
    while (x !== x2 || y !== y2) { x += dx; y += dy; pathCells.add(x + ',' + y); }
  }

  waypoints = clean.map(p => ({ x: (p[0] + 0.5) * CELL, y: (p[1] + 0.5) * CELL }));
  // 화면 밖에서 등장하도록 시작점을 한 칸 뒤로
  const d0x = Math.sign(clean[1][0] - clean[0][0]);
  const d0y = Math.sign(clean[1][1] - clean[0][1]);
  waypoints.unshift({ x: waypoints[0].x - d0x * CELL, y: waypoints[0].y - d0y * CELL });
}

const isPath = (c, r) => pathCells.has(c + ',' + r);
const inGrid = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS;
const towerAt = (c, r) => towers.find(t => t.col === c && t.row === r) || null;

// =========================================================
//  게임 흐름
// =========================================================
function resetGame() {
  buildMap(mapKey);
  towers = []; enemies = []; projectiles = []; effects = [];
  gold = START_GOLD; lives = START_LIVES; round = 1;
  state = 'ready'; breakTimer = 0;
  spawnQueue = []; spawnTimer = 0; wave = null;
  selected = null; drag = null; paused = false; seq = 0;
  updatePauseBtn();
  renderSelInfo();
}

function startRound() {
  wave = waveInfo(round);
  spawnQueue = [];
  for (let i = 0; i < wave.count; i++) spawnQueue.push(wave.fast ? 'fast' : 'normal');
  if (wave.boss) spawnQueue.push('boss');
  spawnTimer = 0;
  state = 'wave';
  floatText(W / 2, H / 2, wave.boss ? `ROUND ${round} - 보스 출현!` : `ROUND ${round}`, wave.boss ? '#ff5252' : '#fff', 26, 1.6);
}

function roundClear() {
  gold += wave.clearBonus;
  floatText(W / 2, H / 2, `라운드 클리어! +${wave.clearBonus}G`, '#ffd54f', 22, 1.6);
  if (round > bestRound) {
    bestRound = round;
    try { localStorage.setItem('rtd_best', String(bestRound)); } catch (e) { /* ignore */ }
  }
  round++;
  state = 'break';
  breakTimer = BREAK_TIME;
}

function gameOver() {
  state = 'over';
  selected = null;
  renderSelInfo();
  document.getElementById('overText').innerHTML =
    `라운드 <b>${round}</b>에서 패배했습니다.<br />최고 기록: 라운드 ${bestRound} 클리어`;
  document.getElementById('startPanel').classList.add('hidden');
  document.getElementById('overPanel').classList.remove('hidden');
  document.getElementById('overlay').classList.remove('hidden');
}

function spawnEnemy(kind) {
  const s = waypoints[0];
  const e = {
    x: s.x, y: s.y, wp: 1, dist: 0, slowT: 0, slowF: 0, dead: false, kind,
    hp: wave.hp, maxHp: wave.hp, speed: wave.speed, reward: wave.reward, radius: 12, leak: 1, hitFlash: 0,
  };
  if (kind === 'fast') e.radius = 10;
  if (kind === 'boss') {
    e.hp = e.maxHp = wave.bossHp;
    e.speed = wave.speed * 0.55;
    e.reward = wave.bossReward;
    e.radius = 22;
    e.leak = 10;
  }
  enemies.push(e);
}

// =========================================================
//  타워 소환 / 합성 / 판매
// =========================================================
function canBuild(c, r) {
  return inGrid(c, r) && !isPath(c, r) && !towerAt(c, r);
}

function summonAt(c, r) {
  if (state === 'over') return;
  if (!canBuild(c, r)) return;
  if (towers.length >= MAX_TOWERS) { floatText((c + .5) * CELL, (r + .5) * CELL, '타워 최대 16개!', '#ff8a80'); return; }
  if (gold < SUMMON_COST) { floatText((c + .5) * CELL, (r + .5) * CELL, '골드 부족', '#ff8a80'); return; }
  gold -= SUMMON_COST;
  const type = TYPE_KEYS[Math.floor(Math.random() * TYPE_KEYS.length)];
  const t = makeTower(c, r, type, 1);
  towers.push(t);
  ring(t.x, t.y, TYPES[type].color, 26);
  floatText(t.x, t.y - 20, `${TYPES[type].name}`, TYPES[type].color, 13);
  checkMerge(t);
  renderSelInfo();
}

function makeTower(c, r, type, tier) {
  return {
    id: ++seq, seq: seq, col: c, row: r, x: (c + .5) * CELL, y: (r + .5) * CELL,
    type, tier, st: towerStats(type, tier), cd: 0, angle: -Math.PI / 2, pulse: 0,
  };
}

function checkMerge(t) {
  if (t.tier >= MAX_TIER) return;
  const same = towers.filter(o => o !== t && o.tier === t.tier &&
    (!MERGE_REQUIRE_SAME_TYPE || o.type === t.type));
  if (same.length < 2) return;
  same.sort((a, b) => a.seq - b.seq);
  const used = same.slice(0, 2);
  for (const o of used) {
    effects.push({ kind: 'line', x1: o.x, y1: o.y, x2: t.x, y2: t.y, color: TIER_COLORS[t.tier], life: .5, max: .5 });
  }
  towers = towers.filter(o => !used.includes(o));
  if (used.includes(selected)) selected = t;
  t.tier++;
  t.type = TYPE_KEYS[Math.floor(Math.random() * TYPE_KEYS.length)]; // 상위 등급 종류는 랜덤
  t.st = towerStats(t.type, t.tier);
  t.seq = ++seq;
  t.cd = 0;
  t.pulse = 1;
  ring(t.x, t.y, TIER_COLORS[t.tier - 1], 46);
  floatText(t.x, t.y - 24, `합성! ${TIER_NAMES[t.tier - 1]} ${TYPES[t.type].name}`, TIER_COLORS[t.tier - 1], 15, 1.3);
  checkMerge(t); // 연쇄 합성
}

function sellValue(t) { return Math.floor(SUMMON_COST * Math.pow(3, t.tier - 1) * 0.5); }

function sellSelected() {
  if (!selected || state === 'over') return;
  const v = sellValue(selected);
  gold += v;
  floatText(selected.x, selected.y, `+${v}G`, '#ffd54f');
  towers = towers.filter(t => t !== selected);
  selected = null;
  renderSelInfo();
}

// =========================================================
//  업데이트
// =========================================================
function update(dt) {
  time += dt;

  if (state === 'break') {
    breakTimer -= dt;
    if (breakTimer <= 0) startRound();
  }

  if (state === 'wave' && spawnQueue.length) {
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      const kind = spawnQueue.shift();
      spawnEnemy(kind);
      spawnTimer = kind === 'fast' ? 0.45 : 0.7;
      if (spawnQueue[0] === 'boss') spawnTimer = 1.5;
    }
  }

  // 적 이동
  for (const e of enemies) {
    if (e.dead) continue;
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    let mul = 1;
    if (e.slowT > 0) { mul = 1 - e.slowF; e.slowT -= dt; }
    let step = e.speed * mul * dt;
    while (step > 0 && e.wp < waypoints.length) {
      const tp = waypoints[e.wp];
      const dx = tp.x - e.x, dy = tp.y - e.y;
      const d = Math.hypot(dx, dy);
      if (d <= step) { e.x = tp.x; e.y = tp.y; step -= d; e.dist += d; e.wp++; }
      else { e.x += dx / d * step; e.y += dy / d * step; e.dist += step; step = 0; }
    }
    if (e.wp >= waypoints.length) {
      e.dead = true;
      lives -= e.leak;
      floatText(e.x, e.y, `-${e.leak} 생명`, '#ff5252', 14);
      if (lives <= 0) { lives = 0; gameOver(); }
    }
  }

  // 타워 공격
  for (const t of towers) {
    t.pulse = Math.max(0, t.pulse - dt * 1.5);
    t.cd -= dt;
    if (t.cd > 0) continue;
    let best = null;
    for (const e of enemies) {
      if (e.dead) continue;
      if (Math.hypot(e.x - t.x, e.y - t.y) > t.st.range + e.radius) continue;
      if (!best || e.dist > best.dist) best = e;
    }
    if (!best) continue;
    t.angle = Math.atan2(best.y - t.y, best.x - t.x);
    t.cd = 1 / t.st.rate;
    projectiles.push({
      x: t.x, y: t.y, target: best, tx: best.x, ty: best.y,
      dmg: t.st.dmg, splash: t.st.splash, slow: t.st.slow, slowDur: t.st.slowDur,
      speed: t.type === 'cannon' ? 340 : 460, color: TYPES[t.type].color, tier: t.tier, type: t.type,
    });
  }

  // 투사체
  for (const p of projectiles) {
    if (p.target && !p.target.dead) { p.tx = p.target.x; p.ty = p.target.y; }
    const dx = p.tx - p.x, dy = p.ty - p.y;
    const d = Math.hypot(dx, dy);
    const step = p.speed * dt;
    if (d <= step) { p.x = p.tx; p.y = p.ty; impact(p); p.done = true; }
    else { p.x += dx / d * step; p.y += dy / d * step; }
  }

  // 이펙트
  for (const f of effects) {
    f.life -= dt;
    if (f.kind === 'text') f.y -= 28 * dt;
  }

  enemies = enemies.filter(e => !e.dead);
  projectiles = projectiles.filter(p => !p.done);
  effects = effects.filter(f => f.life > 0);

  if (state === 'wave' && spawnQueue.length === 0 && enemies.length === 0) roundClear();
}

function impact(p) {
  if (p.splash > 0) {
    for (const e of enemies) {
      if (!e.dead && Math.hypot(e.x - p.x, e.y - p.y) <= p.splash + e.radius) damage(e, p);
    }
    ring(p.x, p.y, p.color, p.splash, .3);
  } else if (p.target && !p.target.dead) {
    damage(p.target, p);
  }
}

function damage(e, p) {
  e.hp -= p.dmg;
  e.hitFlash = 0.08;
  if (p.slow > 0) {
    const f = e.kind === 'boss' ? p.slow * 0.5 : p.slow;
    if (f >= e.slowF || e.slowT <= 0) e.slowF = f;
    e.slowT = Math.max(e.slowT, p.slowDur);
  }
  if (e.hp <= 0 && !e.dead) {
    e.dead = true;
    gold += e.reward;
    floatText(e.x, e.y - 10, `+${e.reward}`, '#ffd54f', e.kind === 'boss' ? 20 : 12);
    if (e.kind === 'boss') {
      ring(e.x, e.y, '#ff5252', 80, .6);
      floatText(W / 2, H / 2 + 34, `보스 처치! +${e.reward}G`, '#ffd54f', 22, 1.6);
    }
  }
}

// ---------- 이펙트 헬퍼 ----------
function floatText(x, y, text, color = '#fff', size = 13, life = 0.9) {
  effects.push({ kind: 'text', x, y, text, color, size, life, max: life });
}
function ring(x, y, color, r, life = 0.4) {
  effects.push({ kind: 'ring', x, y, color, r, life, max: life });
}

// =========================================================
//  그리기
// =========================================================
function draw() {
  ctx.clearRect(0, 0, W, H);
  drawMap();
  drawHover();

  // 선택 타워 사거리
  const showRange = drag && drag.moved ? drag.tower : selected;
  if (showRange) {
    ctx.beginPath();
    ctx.arc(showRange.x, showRange.y, showRange.st.range, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.setLineDash([6, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  for (const t of towers) {
    if (drag && drag.moved && drag.tower === t) continue;
    drawTower(t, t.x, t.y, 1);
  }
  for (const e of enemies) drawEnemy(e);
  for (const p of projectiles) drawProjectile(p);
  drawEffects();

  if (drag && drag.moved) drawTower(drag.tower, drag.px, drag.py, 0.75);

  drawBossBar();
  if (paused && state !== 'over') {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, W, H);
    text('일시정지', W / 2, H / 2, '#fff', 30, 'center');
  }
}

function drawMap() {
  // 잔디
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const x = c * CELL, y = r * CELL;
      if (isPath(c, r)) {
        if (ready(sprites.tile.path)) ctx.drawImage(sprites.tile.path, x, y, CELL, CELL);
        else { ctx.fillStyle = (c + r) % 2 ? '#c9a66b' : '#d1af74'; ctx.fillRect(x, y, CELL, CELL); }
      } else {
        if (ready(sprites.tile.grass)) ctx.drawImage(sprites.tile.grass, x, y, CELL, CELL);
        else { ctx.fillStyle = (c + r) % 2 ? '#3d6b38' : '#437540'; ctx.fillRect(x, y, CELL, CELL); }
      }
    }
  }
  // 격자선
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let c = 1; c < COLS; c++) { ctx.moveTo(c * CELL + .5, 0); ctx.lineTo(c * CELL + .5, H); }
  for (let r = 1; r < ROWS; r++) { ctx.moveTo(0, r * CELL + .5); ctx.lineTo(W, r * CELL + .5); }
  ctx.stroke();

  // 진행 방향 화살표 (점선)
  ctx.strokeStyle = 'rgba(120,80,30,0.35)';
  ctx.lineWidth = 3;
  ctx.setLineDash([4, 10]);
  ctx.lineDashOffset = -time * 20;
  ctx.beginPath();
  waypoints.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
  ctx.lineWidth = 1;

  // 시작/도착 표시
  const s = waypoints[1], g = waypoints[waypoints.length - 1];
  badge(s.x, s.y, 'START', '#2e7d32');
  badge(g.x, g.y, 'GOAL', '#c62828');
}

function badge(x, y, label, color) {
  ctx.fillStyle = color;
  roundRect(x - 22, y - 9, 44, 18, 5);
  ctx.fill();
  text(label, x, y + 1, '#fff', 10, 'center', 'bold');
}

function drawHover() {
  if (!hover || state === 'over' || (drag && drag.moved)) return;
  const { c, r } = hover;
  if (!inGrid(c, r) || isPath(c, r)) return;
  const x = c * CELL, y = r * CELL;
  if (towerAt(c, r)) {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 2, y + 2, CELL - 4, CELL - 4);
    ctx.lineWidth = 1;
    return;
  }
  const ok = gold >= SUMMON_COST && towers.length < MAX_TOWERS;
  ctx.fillStyle = ok ? 'rgba(129,199,132,0.35)' : 'rgba(239,83,80,0.35)';
  ctx.fillRect(x, y, CELL, CELL);
  text(towers.length >= MAX_TOWERS ? 'MAX' : `${SUMMON_COST}G`, x + CELL / 2, y + CELL / 2 + 1, '#fff', 12, 'center', 'bold');
}

function drawTower(t, x, y, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const img = sprites.tower[t.type][t.tier - 1];
  const tc = TIER_COLORS[t.tier - 1];
  const size = CELL - 6 + t.pulse * 8;

  if (ready(img)) {
    ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
  } else {
    // 받침(등급 색 테두리)
    ctx.fillStyle = '#263238';
    roundRect(x - size / 2, y - size / 2, size, size, 8);
    ctx.fill();
    ctx.lineWidth = 2 + t.tier;
    ctx.strokeStyle = tc;
    ctx.stroke();
    if (t.tier === MAX_TIER) {
      ctx.shadowColor = tc;
      ctx.shadowBlur = 12 + Math.sin(time * 4) * 4;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    // 포신
    ctx.strokeStyle = '#eceff1';
    ctx.lineWidth = t.type === 'cannon' ? 7 : 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(t.angle) * 18, y + Math.sin(t.angle) * 18);
    ctx.stroke();
    // 몸체
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, Math.PI * 2);
    ctx.fillStyle = TYPES[t.type].color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.stroke();
    text(TYPES[t.type].short, x, y + 1, '#fff', 12, 'center', 'bold');
  }
  // 등급 별
  const stars = '★'.repeat(t.tier);
  text(stars, x, y + size / 2 - 5, tc, 9, 'center');
  ctx.restore();
  ctx.lineWidth = 1;
}

function drawEnemy(e) {
  const img = sprites.enemy[e.kind];
  if (ready(img)) {
    ctx.drawImage(img, e.x - e.radius, e.y - e.radius, e.radius * 2, e.radius * 2);
  } else {
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
    ctx.fillStyle = e.hitFlash > 0 ? '#ffffff'
      : e.kind === 'boss' ? '#6a1b9a' : e.kind === 'fast' ? '#fbc02d' : '#e53935';
    ctx.fill();
    ctx.lineWidth = e.kind === 'boss' ? 3 : 2;
    ctx.strokeStyle = e.kind === 'boss' ? '#ffd54f' : 'rgba(0,0,0,0.5)';
    ctx.stroke();
    // 눈
    ctx.fillStyle = '#fff';
    const er = e.radius * 0.22;
    ctx.beginPath();
    ctx.arc(e.x - e.radius * 0.35, e.y - e.radius * 0.15, er, 0, Math.PI * 2);
    ctx.arc(e.x + e.radius * 0.35, e.y - e.radius * 0.15, er, 0, Math.PI * 2);
    ctx.fill();
    if (e.kind === 'boss') text('BOSS', e.x, e.y + e.radius * 0.45, '#ffd54f', 9, 'center', 'bold');
  }
  if (e.slowT > 0) {
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.radius + 3, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(128,216,255,0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.lineWidth = 1;
  // HP 바
  const bw = e.radius * 2 + 6, bh = e.kind === 'boss' ? 6 : 4;
  const bx = e.x - bw / 2, by = e.y - e.radius - 9;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(bx, by, bw, bh);
  const ratio = Math.max(0, e.hp / e.maxHp);
  ctx.fillStyle = ratio > 0.5 ? '#66bb6a' : ratio > 0.25 ? '#ffa726' : '#ef5350';
  ctx.fillRect(bx, by, bw * ratio, bh);
}

function drawProjectile(p) {
  ctx.beginPath();
  const r = p.type === 'cannon' ? 5 + p.tier : 3 + p.tier * 0.6;
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fillStyle = p.color;
  ctx.fill();
  ctx.strokeStyle = TIER_COLORS[p.tier - 1];
  ctx.stroke();
}

function drawEffects() {
  for (const f of effects) {
    const a = Math.max(0, f.life / f.max);
    ctx.save();
    ctx.globalAlpha = a;
    if (f.kind === 'text') {
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.font = `bold ${f.size}px "Malgun Gothic", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    } else if (f.kind === 'ring') {
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * (1.2 - a * 0.5), 0, Math.PI * 2);
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 3;
      ctx.stroke();
    } else if (f.kind === 'line') {
      ctx.beginPath();
      ctx.moveTo(f.x1, f.y1);
      ctx.lineTo(f.x2, f.y2);
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawBossBar() {
  const boss = enemies.find(e => e.kind === 'boss');
  if (!boss) return;
  const bw = 320, bx = (W - bw) / 2, by = 8;
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  roundRect(bx - 4, by - 4, bw + 8, 22, 6);
  ctx.fill();
  ctx.fillStyle = '#4a148c';
  ctx.fillRect(bx, by, bw, 14);
  ctx.fillStyle = '#e040fb';
  ctx.fillRect(bx, by, bw * Math.max(0, boss.hp / boss.maxHp), 14);
  text(`BOSS  ${Math.ceil(boss.hp).toLocaleString()} / ${boss.maxHp.toLocaleString()}`, W / 2, by + 7.5, '#fff', 11, 'center', 'bold');
}

function text(s, x, y, color, size, align = 'left', weight = '') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Malgun Gothic", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// =========================================================
//  입력
// =========================================================
function pointerCell(ev) {
  const rect = canvas.getBoundingClientRect();
  const px = (ev.clientX - rect.left) * W / rect.width;
  const py = (ev.clientY - rect.top) * H / rect.height;
  return { px, py, c: Math.floor(px / CELL), r: Math.floor(py / CELL) };
}

canvas.addEventListener('pointerdown', ev => {
  if (state === 'over') return;
  const p = pointerCell(ev);
  const t = towerAt(p.c, p.r);
  canvas.setPointerCapture(ev.pointerId);
  if (t) drag = { tower: t, moved: false, px: p.px, py: p.py, sc: p.c, sr: p.r };
  else drag = null;
  hover = p;
});

canvas.addEventListener('pointermove', ev => {
  const p = pointerCell(ev);
  hover = p;
  if (drag) {
    drag.px = p.px; drag.py = p.py;
    if (p.c !== drag.sc || p.r !== drag.sr) drag.moved = true;
  }
});

canvas.addEventListener('pointerleave', () => { if (!drag) hover = null; });

canvas.addEventListener('pointerup', ev => {
  if (state === 'over') { drag = null; return; }
  const p = pointerCell(ev);
  if (drag) {
    const t = drag.tower;
    if (drag.moved && inGrid(p.c, p.r) && !isPath(p.c, p.r)) {
      const other = towerAt(p.c, p.r);
      if (other && other !== t) { other.col = t.col; other.row = t.row; other.x = t.x; other.y = t.y; }
      t.col = p.c; t.row = p.r; t.x = (p.c + .5) * CELL; t.y = (p.r + .5) * CELL;
      selected = t;
    } else if (!drag.moved) {
      selected = selected === t ? null : t;
    }
    drag = null;
    renderSelInfo();
    return;
  }
  if (inGrid(p.c, p.r) && !isPath(p.c, p.r) && !towerAt(p.c, p.r)) {
    selected = null;
    summonAt(p.c, p.r);
  } else {
    selected = null;
  }
  renderSelInfo();
});

window.addEventListener('keydown', ev => {
  if (ev.target.tagName === 'INPUT') return;
  if (ev.code === 'Space') { ev.preventDefault(); togglePause(); }
  else if (ev.key === '1' || ev.key === '2' || ev.key === '3') setSpeed(+ev.key);
  else if (ev.key === 's' || ev.key === 'S') sellSelected();
  else if (ev.key === 'n' || ev.key === 'N') skipBreak();
  else if (ev.key === 'Escape') { selected = null; renderSelInfo(); }
});

// =========================================================
//  UI
// =========================================================
const $ = id => document.getElementById(id);

function togglePause() {
  if (state === 'ready' || state === 'over') return;
  paused = !paused;
  updatePauseBtn();
}
function updatePauseBtn() { $('btnPause').textContent = paused ? '계속' : '일시정지'; $('btnPause').classList.toggle('active', paused); }

function setSpeed(s) {
  speed = s;
  document.querySelectorAll('.spd').forEach(b => b.classList.toggle('active', +b.dataset.speed === s));
}

function skipBreak() {
  if (state === 'break') startRound();
}

$('btnPause').onclick = togglePause;
$('btnNext').onclick = skipBreak;
$('btnSell').onclick = sellSelected;
document.querySelectorAll('.spd').forEach(b => { b.onclick = () => setSpeed(+b.dataset.speed); });

$('btnStart').onclick = () => {
  $('overlay').classList.add('hidden');
  state = 'break';
  breakTimer = 3;
};
$('btnRestart').onclick = () => {
  resetGame();
  $('overPanel').classList.add('hidden');
  $('startPanel').classList.remove('hidden');
  renderStartPanel();
};

function renderStartPanel() {
  const box = $('mapPick');
  box.innerHTML = '';
  for (const k in MAPS) {
    const b = document.createElement('button');
    b.textContent = MAPS[k].name;
    b.classList.toggle('active', k === mapKey);
    b.onclick = () => { mapKey = k; resetGame(); renderStartPanel(); };
    box.appendChild(b);
  }
  $('bestText').textContent = bestRound ? `최고 기록: 라운드 ${bestRound} 클리어` : '';
}

function renderSelInfo() {
  const box = $('selInfo');
  if (!selected) {
    box.innerHTML = '타워를 클릭하면 정보가 표시됩니다.';
    $('btnSell').classList.add('hidden');
    return;
  }
  const t = selected, st = t.st, ty = TYPES[t.type], tc = TIER_COLORS[t.tier - 1];
  const extra = [];
  if (st.splash) extra.push(`범위 ${(st.splash / CELL).toFixed(2)}칸`);
  if (st.slow) extra.push(`둔화 ${Math.round(st.slow * 100)}% (${st.slowDur}초)`);
  box.innerHTML =
    `<div style="margin-bottom:4px"><span class="tierChip" style="background:${tc};color:#111">${TIER_NAMES[t.tier - 1]}</span>` +
    `<b style="color:${ty.color}">${ty.name}</b> ${'★'.repeat(t.tier)}</div>` +
    `공격력 <b>${Math.round(st.dmg).toLocaleString()}</b> · 공속 <b>${st.rate.toFixed(2)}/s</b><br />` +
    `사거리 <b>${(st.range / CELL).toFixed(2)}칸</b> · DPS <b>${Math.round(st.dmg * st.rate).toLocaleString()}</b>` +
    (extra.length ? `<br />${extra.join(' · ')}` : '') +
    `<br /><span>${ty.desc}</span>`;
  const btn = $('btnSell');
  btn.classList.remove('hidden');
  btn.textContent = `판매 (+${sellValue(t)}G)`;
}

function renderCodex() {
  $('codex').innerHTML = TYPE_KEYS.map(k => {
    const t = TYPES[k];
    return `<div class="codexItem"><div class="dot" style="background:${t.color}">${t.short}</div>` +
      `<div><b>${t.name}</b> <span class="desc">${t.desc}</span></div></div>`;
  }).join('');
  $('tierLegend').innerHTML =
    TIER_NAMES.map((n, i) => `<span class="tierChip" style="background:${TIER_COLORS[i]};color:#111">${n}</span>`).join('') +
    `<div style="margin-top:6px">${MERGE_REQUIRE_SAME_TYPE ? '같은 종류·같은 등급' : '같은 등급'} 3개 → 다음 등급 1개 (종류는 랜덤).<br />` +
    `${BOSS_EVERY}라운드마다 보스 출현, 5의 배수 라운드는 빠른 적.</div>`;
}

const hudCache = {};
function setText(id, v) {
  if (hudCache[id] === v) return;
  hudCache[id] = v;
  $(id).textContent = v;
}

function updateHUD() {
  setText('hudRound', String(round));
  setText('hudGold', String(gold));
  setText('hudLives', String(lives));
  setText('hudTowers', `${towers.length}/${MAX_TOWERS}`);
  let status = '';
  if (state === 'ready') status = '시작 대기';
  else if (state === 'break') status = `다음 라운드까지 ${Math.ceil(breakTimer)}초`;
  else if (state === 'wave') status = `진행 중 · 남은 적 ${enemies.length + spawnQueue.length}`;
  else status = '게임 오버';
  if (paused) status = '일시정지';
  setText('hudStatus', status);

  $('btnNext').disabled = state !== 'break';

  const nr = state === 'wave' ? round + 1 : round;
  const w = waveInfo(nr);
  const kind = w.boss ? '<b style="color:#ff5252">보스 라운드</b>' : w.fast ? '<b style="color:#fbc02d">빠른 적</b>' : '일반';
  const html = `라운드 <b>${nr}</b> · ${kind}<br />적 ${w.count}마리 · HP ${w.hp.toLocaleString()}` +
    (w.boss ? `<br />보스 HP ${w.bossHp.toLocaleString()} (보상 ${w.bossReward}G)` : '') +
    `<br />처치 보상 ${w.reward}G · 클리어 보너스 ${w.clearBonus}G`;
  if (hudCache.nextInfo !== html) { hudCache.nextInfo = html; $('nextInfo').innerHTML = html; }
}

// =========================================================
//  메인 루프
// =========================================================
let last = performance.now();
function loop(now) {
  let dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (!paused && state !== 'ready' && state !== 'over') {
    let total = dt * speed;
    while (total > 0) {
      const step = Math.min(total, 1 / 60);
      update(step);
      total -= step;
      if (state === 'over') break;
    }
  } else if (state === 'ready') {
    time += dt; // 대기 화면에서도 경로 애니메이션
  }
  draw();
  updateHUD();
  requestAnimationFrame(loop);
}

$('costText').textContent = SUMMON_COST;
resetGame();
renderStartPanel();
renderCodex();
requestAnimationFrame(loop);
