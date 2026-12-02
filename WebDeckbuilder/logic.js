'use strict';
// ─────────────────────────────────────────────
// 게임 로직 (DOM을 건드리지 않음 — 상태 G만 바꾼다)
// ─────────────────────────────────────────────

// 시드 난수: 같은 시드면 같은 런이 재현된다
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rng = Math.random;
const randInt = n => Math.floor(rng() * n);
const pick = arr => arr[randInt(arr.length)];
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const G = {
  screen: 'title',   // title | combat | reward | rest | pickCard | gameover | victory
  seed: 0,
  run: null,         // { stage, hp, maxHp, deck }
  combat: null,
  rewards: null,
  pickMode: null,    // 'remove' | 'upgrade'
  log: [],
  fx: [],            // UI 연출 신호 (ui.js가 소비)
};
let uidSeq = 1;

function log(msg) {
  G.log.push(msg);
  if (G.log.length > 40) G.log.shift();
}

// ── 카드 ─────────────────────────────────────
const def = card => CARDS[card.id];
function makeCard(id) { return { uid: uidSeq++, id, up: 0 }; }
function cardName(card) { return def(card).name + (card.up ? '+' : ''); }

// 1회차 수치(강화 시 +25%)에서 쓸 때마다 직전 수치의 decay만큼 감소, 반올림.
// 잉크 3 → 1회차, 잉크 0 → 4회차 이후(하한)
function valueAt(card, ink) {
  const d = def(card);
  if (d.base == null) return null;
  const uses = CONFIG.START_INK - ink;
  const start = d.base * (card.up ? CONFIG.UPGRADE_MULT : 1);
  return Math.round(start * Math.pow(1 - (d.decay ?? CONFIG.DECAY), uses));
}
const cardValue = card => valueAt(card, card.ink ?? CONFIG.START_INK);
const ladder = card => [3, 2, 1, 0].map(ink => valueAt(card, ink));
const limited = card => def(card).type !== 'skill';

// ── 런 ───────────────────────────────────────
function newRun(seed) {
  G.seed = seed >>> 0;
  rng = mulberry32(G.seed);
  uidSeq = 1;
  G.run = {
    stage: 0,
    hp: CONFIG.START_HP,
    maxHp: CONFIG.START_HP,
    deck: STARTER_DECK.map(makeCard),
  };
  G.log = [];
  enterStage();
}

const stageType = () => CONFIG.STAGES[G.run.stage];

function enterStage() {
  const type = stageType();
  if (type === 'rest') { G.screen = 'rest'; return; }
  startCombat(type);
}

function nextStage() {
  G.run.stage++;
  if (G.run.stage >= CONFIG.STAGES.length) { G.screen = 'victory'; return; }
  enterStage();
}

// ── 적 생성 ──────────────────────────────────
// 일반 전투: 1~3마리 랜덤, 유형도 랜덤. 보스: 1마리.
let enemySeq = 1;
function makeEnemy(key, d, hp, A) {
  return {
    id: enemySeq++, key, name: d.name, art: d.art, fly: !!d.fly, label: d.label, tag: d.tag || '',
    hp, maxHp: hp, A, block: 0, weak: 0, vuln: 0, turn: 0, intent: null,
  };
}

function makeEncounter(type) {
  if (type === 'miniboss' || type === 'boss') {
    const d = BOSSES[type];
    return [makeEnemy(type, d, d.hp, 0)];
  }
  const stage = G.run.stage + 1;
  const count = 1 + randInt(3);
  const [baseHp, A] = CONFIG.ENEMY_BASE[stage][count];
  const keys = Object.keys(ENEMY_TYPES);
  return Array.from({ length: count }, () => {
    const key = pick(keys);
    const d = ENEMY_TYPES[key];
    return makeEnemy(key, d, Math.max(1, Math.round(baseHp * d.hp)), A);
  });
}

const enemyDef = e => ENEMY_TYPES[e.key] || BOSSES[e.key];

// ── 전투 ─────────────────────────────────────
const alive = () => G.combat.enemies.filter(e => e.hp > 0);
const targetEnemy = () => {
  const c = G.combat;
  const t = c.enemies.find(e => e.id === c.target && e.hp > 0);
  return t || alive()[0] || null;
};

function startCombat(type) {
  const enemies = makeEncounter(type);
  // 같은 적이 여럿이면 A, B, C를 붙인다
  const counts = {};
  enemies.forEach(e => { counts[e.key] = (counts[e.key] || 0) + 1; });
  const seen = {};
  enemies.forEach(e => {
    if (counts[e.key] > 1) { seen[e.key] = (seen[e.key] || 0) + 1; e.name += ' ' + 'ABC'[seen[e.key] - 1]; }
  });

  G.combat = {
    type, enemies, target: enemies[0].id,
    // 전투 시작 시 모든 카드 잉크 최대치로 복구 (소멸 카드도 덱으로 돌아옴)
    draw: shuffle(G.run.deck.map(c => ({ ...c, ink: CONFIG.START_INK }))),
    hand: [], discard: [], exhausted: [],
    block: 0, playsLeft: 0, turn: 0, targeting: null,
  };
  G.screen = 'combat';
  G.log = [];
  log(`${enemies.map(e => e.name).join(', ')} 등장!`);
  startPlayerTurn();
}

function startPlayerTurn() {
  const c = G.combat;
  c.turn++;
  c.block = 0;
  c.playsLeft = CONFIG.PLAYS_PER_TURN;
  // 손패가 5장이 될 때까지 뽑는다 (안 낸 카드는 남아 있음)
  drawCards(CONFIG.HAND_SIZE - c.hand.length);
  alive().forEach(e => { e.intent = enemyDef(e).intent(e.turn + 1, e.A); });
  log(`— ${c.turn}턴 —`);
}

function drawCards(n) {
  const c = G.combat;
  for (let i = 0; i < n; i++) {
    if (c.draw.length === 0) {
      if (c.discard.length === 0) break;
      c.draw = shuffle(c.discard);
      c.discard = [];
      log('버린 카드를 섞어 뽑을 덱으로 옮겼다.');
    }
    c.hand.push(c.draw.pop());
  }
}

function setTarget(id) {
  const e = G.combat && G.combat.enemies.find(x => x.id === id && x.hp > 0);
  if (e) G.combat.target = id;
}

function validTargets(card) {
  const d = def(card);
  if (!d.target) return [];
  return G.combat.hand.filter(h => h.uid !== card.uid && def(h).type === d.target);
}

function canPlay(card) {
  const c = G.combat;
  if (!c || G.screen !== 'combat') return false;
  if (limited(card) && c.playsLeft <= 0) return false;
  if (def(card).target && validTargets(card).length === 0) return false;
  return true;
}

function hitEnemy(e, n) {
  let dmg = e.vuln > 0 ? Math.floor(n * CONFIG.VULN_MULT) : n;
  const absorbed = Math.min(e.block, dmg);
  e.block -= absorbed; dmg -= absorbed;
  e.hp = Math.max(0, e.hp - dmg);
  log(`${e.name}에게 ${dmg} 피해${absorbed ? ` (방어 ${absorbed} 막힘)` : ''}`);
  G.fx.push({ who: `enemy-${e.id}`, kind: 'hit', amount: dmg });
  if (e.hp <= 0) log(`${e.name} 쓰러짐!`);
}

// 효과 함수 모음 (data.js의 play에서 사용)
function effects() {
  const c = G.combat, run = G.run;
  return {
    damage(n) { const e = targetEnemy(); if (e) hitEnemy(e, n); },
    damageAll(n) { alive().forEach(e => hitEnemy(e, n)); },
    block(n) {
      c.block += n;
      log(`방어 +${n}`);
      G.fx.push({ who: 'player', kind: 'block', amount: n });
    },
    heal(n) {
      const before = run.hp;
      run.hp = Math.min(run.maxHp, run.hp + n);
      log(`체력 ${run.hp - before} 회복`);
    },
    enemyStatus(k, n) {
      const e = targetEnemy(); if (!e) return;
      e[k] += n;
      log(`${e.name}에게 ${k === 'vuln' ? '취약' : '약화'} ${n}턴`);
    },
    draw(n) { drawCards(n); },
    refill(t) {
      t.ink = CONFIG.START_INK;
      log(`${cardName(t)}의 잉크를 ${CONFIG.START_INK}으로 채웠다.`);
    },
  };
}

// 카드 사용. 대상 카드가 필요한 스킬은 먼저 targeting 상태가 된다.
function playCard(uid, targetUid) {
  const c = G.combat;
  const idx = c.hand.findIndex(h => h.uid === uid);
  if (idx < 0) return;
  const card = c.hand[idx];
  const d = def(card);
  if (!canPlay(card)) return;

  let target = null;
  if (d.target) {
    target = c.hand.find(h => h.uid === targetUid && validTargets(card).includes(h));
    if (!target) { c.targeting = uid; return; }
  }
  c.targeting = null;

  const v = cardValue(card);
  c.hand.splice(idx, 1);
  log(`▶ ${cardName(card)}${v != null ? ` (${v})` : ''}`);
  d.play(effects(), v, target);
  if (limited(card)) c.playsLeft--;
  card.ink = Math.max(0, card.ink - 1);
  // 공격·방어는 버린 카드로, 스킬은 소멸
  (d.type === 'skill' ? c.exhausted : c.discard).push(card);

  if (alive().length === 0) winCombat();
  else if (!targetEnemy() || targetEnemy().id !== c.target) c.target = alive()[0].id;
}

function cancelTargeting() { if (G.combat) G.combat.targeting = null; }

// 적 공격의 실제 피해 (약화 반영) — UI 의도 표시에도 사용
function enemyHitDamage(e, n) {
  let dmg = n;
  if (e.weak > 0) dmg = Math.floor(dmg * CONFIG.WEAK_MULT);
  return Math.max(0, dmg);
}

function intentInfo(e) {
  const it = e.intent;
  if (!it || e.hp <= 0) return { text: '', total: 0 };
  if (it.t === 'atk') {
    const d = enemyHitDamage(e, it.n);
    return it.heavy
      ? { kind: 'heavy', text: `강공격 ${d}`, total: d }
      : { kind: 'atk', text: `공격 ${d}`, total: d };
  }
  if (it.t === 'def') return { kind: 'def', text: `방어 ${it.n}`, total: 0 };
  return { text: '?', total: 0 };
}
const incomingTotal = () => alive().reduce((s, e) => s + intentInfo(e).total, 0);

function hitPlayer(e, n) {
  const c = G.combat;
  let dmg = enemyHitDamage(e, n);
  const absorbed = Math.min(c.block, dmg);
  c.block -= absorbed; dmg -= absorbed;
  G.run.hp = Math.max(0, G.run.hp - dmg);
  log(`${e.name}의 ${e.intent && e.intent.heavy ? '강공격' : '공격'}: ${dmg} 피해${absorbed ? ` (방어 ${absorbed} 막음)` : ''}`);
  G.fx.push({ who: 'player', kind: 'hit', amount: dmg });
}

function enemyAct(e) {
  e.block = 0; // 적 방어는 그 적의 차례가 오면 사라짐
  const it = e.intent;
  if (it.t === 'atk') hitPlayer(e, it.n);
  else if (it.t === 'def') { e.block += it.n; log(`${e.name} 방어 +${it.n}`); }
  e.weak = Math.max(0, e.weak - 1);
  e.vuln = Math.max(0, e.vuln - 1);
  e.turn++;
}

function endTurn() {
  const c = G.combat;
  if (!c || G.screen !== 'combat') return;
  c.targeting = null;
  for (const e of alive()) {
    enemyAct(e);
    if (G.run.hp <= 0) { G.screen = 'gameover'; return; }
  }
  startPlayerTurn();
}

function winCombat() {
  const type = G.combat.type;
  log('승리!');
  if (type === 'boss') { G.screen = 'victory'; return; }
  G.rewards = genRewards();
  G.screen = 'reward';
}

// 전투 보상: 공격 1장, 방어 1장, 스킬 1장(4종 중 랜덤) 중 1장 선택
function genRewards() {
  const pool = type => Object.keys(CARDS).filter(id =>
    CARDS[id].type === type && (type === 'skill' || CARDS[id].rarity !== 'starter'));
  return ['attack', 'defense', 'skill'].map(t => makeCard(pick(pool(t))));
}

function takeReward(uid) {
  const card = G.rewards && G.rewards.find(r => r.uid === uid);
  if (card) G.run.deck.push(card);
  G.rewards = null;
  nextStage();
}

// ── 회복 스테이지 ─────────────────────────────
const restHealAmount = () => Math.round(G.run.maxHp * CONFIG.REST_HEAL_RATIO);
function restHeal() {
  G.run.hp = Math.min(G.run.maxHp, G.run.hp + restHealAmount());
  nextStage();
}
const removable = () => G.run.deck.length > 5;
const upgradable = card => def(card).base != null && !card.up;
function restPick(mode) { G.pickMode = mode; G.screen = 'pickCard'; }
function pickDeckCard(uid) {
  const card = G.run.deck.find(c => c.uid === uid);
  if (!card) return;
  if (G.pickMode === 'remove') {
    if (!removable()) return;
    G.run.deck = G.run.deck.filter(c => c.uid !== uid);
  } else if (G.pickMode === 'upgrade') {
    if (!upgradable(card)) return;
    card.up = 1;
  }
  G.pickMode = null;
  nextStage();
}
