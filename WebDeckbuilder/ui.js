'use strict';
// ─────────────────────────────────────────────
// 화면 그리기 + 입력 처리 (상태 G를 그대로 그린다)
// ─────────────────────────────────────────────
const $app = document.getElementById('app');
let modal = null; // { kind, title, cards }

const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const UNIT_LABEL = { attack: '피해', defense: '방어도' };

// ── 카드 ─────────────────────────────────────
function cardHTML(card, opts = {}) {
  const d = def(card);
  const ink = card.ink ?? CONFIG.START_INK;
  const cls = ['card', d.type];
  if (card.up) cls.push('up');
  if (opts.disabled) cls.push('disabled');
  if (opts.targetable) cls.push('targetable');
  if (opts.selected) cls.push('selected');
  const action = opts.action ? `data-action="${opts.action}" data-uid="${card.uid}"` : '';
  const style = opts.style ? `style="${opts.style}"` : '';

  const corner = d.base != null
    ? `<span class="drops" title="잉크 ${ink}">${[0, 1, 2].map(i => `<span class="${i < ink ? 'on' : ''}">${DROP}</span>`).join('')}</span>`
    : '<span class="pill">소멸</span>';

  let value = '';
  let desc;
  if (d.base != null) {
    const v = valueAt(card, ink);
    const next = valueAt(card, Math.max(0, ink - 1));
    value = `
      <div class="cval"><b>${v}</b><span class="u">${UNIT_LABEL[d.type]}<small>${ink > 0 ? `다음 ${next}` : '하한'}</small></span></div>`;
    desc = d.desc(v);
  } else {
    desc = d.desc();
  }
  return `
    <div class="${cls.join(' ')}" ${action} ${style}>
      <div class="chead"><span class="cname">${esc(cardName(card))}</span>${corner}</div>
      <div class="cart">${icon(d.art || 'sword')}</div>
      ${value}
      <div class="cdesc">${esc(desc)}</div>
      <span class="ctype">${TYPE_LABEL[d.type]}</span>
    </div>`;
}

// ── 상단 바 ──────────────────────────────────
function topbarHTML() {
  const r = G.run;
  const nodes = CONFIG.STAGES.map((t, i) => {
    const st = i < r.stage ? 'done' : i === r.stage ? 'now' : '';
    const line = i > 0 ? `<i class="ln ${i <= r.stage ? 'done' : ''}"></i>` : '';
    return `${line}<span class="node ${t} ${st}" title="${i + 1}. ${STAGE_LABEL[t]}">${i + 1}</span>`;
  }).join('');
  const cur = Math.min(r.stage, CONFIG.STAGES.length - 1);
  return `
    <header class="topbar">
      <div class="tb-left"><b class="pname">${esc(PLAYER.name)}</b><span class="hp">${icon('heart')}${r.hp}/${r.maxHp}</span></div>
      <div class="tb-mid"><div class="nodes">${nodes}</div><span class="stage-label">스테이지 ${cur + 1} / ${CONFIG.STAGES.length} · ${STAGE_LABEL[CONFIG.STAGES[cur]]}</span></div>
      <div class="tb-right">
        <button class="tbtn" data-action="viewMap">${icon('map')}<span class="lbl">지도</span></button>
        <button class="tbtn" data-action="viewDeck" title="덱 보기">${icon('deck')}${r.deck.length}</button>
        <button class="tbtn" data-action="settings" title="설정">${icon('gear')}</button>
      </div>
    </header>`;
}

// ── 전투 ─────────────────────────────────────
function hpBar(hp, max) {
  return `<div class="hpbar"><i style="width:${Math.max(0, hp / max) * 100}%"></i><span>${hp} / ${max}</span></div>`;
}

function intentHTML(e) {
  const it = intentInfo(e);
  if (!it.kind) return '<div class="intent"></div>';
  const isDef = it.kind === 'def';
  const n = isDef ? e.intent.n : it.total;
  return `
    <div class="intent">
      ${it.kind === 'heavy' ? '<div class="ilabel">강공격</div>' : ''}
      <div class="ibadge ${isDef ? 'def' : 'atk'} ${it.kind === 'heavy' ? 'heavy' : ''}" title="${esc(it.text)}">${icon(isDef ? 'shield' : 'sword')}<b>${n}</b></div>
    </div>`;
}

function enemyChips(e) {
  const chips = [];
  if (e.block) chips.push(`<span class="chip block">${icon('shield')}${e.block}</span>`);
  if (e.weak) chips.push(`<span class="chip warn">약화 ${e.weak}턴</span>`);
  if (e.vuln) chips.push(`<span class="chip warn">취약 ${e.vuln}턴</span>`);
  if (e.tag) chips.push(`<span class="chip grow">${esc(e.tag)}</span>`);
  return chips.join('');
}

function combatHTML() {
  const c = G.combat, r = G.run;
  const incoming = incomingTotal();
  const tgt = targetEnemy();
  const multi = alive().length > 1;

  let note = '';
  if (incoming > 0) {
    if (c.block === incoming) note = '<span class="chip ok">딱 맞게 막음!</span>';
    else if (c.block > incoming) note = `<span class="chip over">방어 ${c.block - incoming} 남음</span>`;
    else note = `<span class="chip bad">받을 피해 ${incoming - c.block}</span>`;
  }

  const player = `
    <div class="unit player" id="playerBox">
      <div class="stagebox"><div class="figure"><div class="art">${art(PLAYER.art)}</div></div></div>
      <div class="info">
        ${hpBar(r.hp, r.maxHp)}
        <div class="chips">${c.block ? `<span class="chip block">${icon('shield')}${c.block}</span>` : ''}${note}</div>
        <div class="uname">${esc(PLAYER.name)}</div>
      </div>
    </div>`;

  const enemies = c.enemies.map(e => {
    const dead = e.hp <= 0;
    const sel = !dead && multi && tgt && tgt.id === e.id;
    const boss = e.key === 'miniboss' || e.key === 'boss';
    return `
      <div class="unit enemy ${e.fly ? 'fly' : ''} ${boss ? 'boss' : ''} ${dead ? 'dead' : ''} ${sel ? 'targeted' : ''}" id="enemy-${e.id}"
        ${dead ? '' : `data-action="target" data-id="${e.id}" title="클릭해서 대상으로 선택"`}>
        <div class="stagebox"><div class="figure">
          ${dead ? '' : intentHTML(e)}
          <div class="art">${art(e.art)}</div>
          <div class="ring"></div>
        </div></div>
        <div class="info">
          ${hpBar(e.hp, e.maxHp)}
          <div class="chips">${dead ? '<span class="chip">쓰러짐</span>' : enemyChips(e)}</div>
          <div class="uname">${esc(e.name)} <em>${esc(e.label || '')}</em></div>
        </div>
      </div>`;
  }).join('');

  const targeting = c.targeting && c.hand.find(h => h.uid === c.targeting);
  const targets = targeting ? validTargets(targeting).map(t => t.uid) : [];
  const n = c.hand.length;
  const spread = n <= 5 ? 118 : Math.round(590 / n);
  const hand = c.hand.map((card, i) => {
    const isTarget = targets.includes(card.uid);
    return cardHTML(card, {
      action: 'play',
      disabled: targeting ? !isTarget && card.uid !== c.targeting : !canPlay(card),
      targetable: isTarget,
      selected: card.uid === c.targeting,
      style: `--i:${i - (n - 1) / 2};z-index:${i + 1}`,
    });
  }).join('');

  const pips = Array.from({ length: Math.max(CONFIG.PLAYS_PER_TURN, c.playsLeft) },
    (_, i) => `<i class="${i < c.playsLeft ? 'on' : ''}"></i>`).join('');

  return `
    <div class="game">
      ${topbarHTML()}
      <div class="arena">
        <div class="turn-label">턴 ${c.turn}</div>
        <div class="floor"></div>
        <div class="field">
          <div class="side left">${player}</div>
          <div class="side right n${c.enemies.length}">${enemies}</div>
        </div>
      </div>

      ${targeting ? `<div class="hint">재충전할 공격 카드를 고르세요 <button class="link" data-action="cancel">취소</button></div>` : ''}

      <div class="hand" style="--spread:${spread}px">${hand}</div>

      <aside class="panel-left">
        <div class="plays-box" title="이번 턴에 낼 수 있는 공격·방어 카드 수">
          <div class="pb-title">공격 · 방어 카드</div>
          <div class="pb-pips">${pips}</div>
          <div class="pb-count"><b>${c.playsLeft} / ${CONFIG.PLAYS_PER_TURN}</b> 남음</div>
          <div class="pb-note">스킬 카드는 제한 없음</div>
        </div>
        <button class="pile draw" data-action="viewPile" data-pile="draw"><span class="pc">${c.draw.length}</span>뽑을 카드</button>
      </aside>

      <aside class="panel-right">
        <button class="end-turn" data-action="endTurn">턴 종료</button>
        <div class="piles">
          <button class="pile exhaust" data-action="viewPile" data-pile="exhausted"><span class="pc">${c.exhausted.length}</span>소멸</button>
          <button class="pile discard" data-action="viewPile" data-pile="discard"><span class="pc">${c.discard.length}</span>버린 카드</button>
        </div>
      </aside>
    </div>`;
}

// ── 다른 화면 ─────────────────────────────────
function pageHTML(inner) {
  return `<div class="game page">${topbarHTML()}<main class="page-body">${inner}</main></div>`;
}

function rewardHTML() {
  return pageHTML(`
    <h2>전투 승리</h2>
    <p class="sub">덱에 추가할 카드를 1장 고르세요.</p>
    <div class="card-row">${G.rewards.map(c => cardHTML(c, { action: 'reward' })).join('')}</div>
    <button class="ghost" data-action="skipReward">건너뛰기</button>`);
}

function restHTML() {
  const amt = restHealAmount();
  const canUp = G.run.deck.some(upgradable);
  return pageHTML(`
    <h2>회복</h2>
    <p class="sub">보스 전에 정비합니다. 하나를 고르세요.</p>
    <div class="options">
      <button class="option heal" data-action="restHeal">${icon('heart')}<b>체력 회복</b><span>최대 체력의 ${Math.round(CONFIG.REST_HEAL_RATIO * 100)}% 회복 (+${amt})</span></button>
      <button class="option remove" data-action="restPick" data-mode="remove" ${removable() ? '' : 'disabled'}>${icon('cards')}<b>카드 제거</b><span>덱에서 카드 1장을 없앱니다</span></button>
      <button class="option upgrade" data-action="restPick" data-mode="upgrade" ${canUp ? '' : 'disabled'}>${icon('up')}<b>카드 강화</b><span>카드 1장의 수치를 ${Math.round((CONFIG.UPGRADE_MULT - 1) * 100)}% 올립니다</span></button>
    </div>`);
}

function pickCardHTML() {
  const mode = G.pickMode;
  const cards = G.run.deck.map(c => cardHTML(c, {
    action: 'pickDeck',
    disabled: mode === 'upgrade' && !upgradable(c),
  })).join('');
  return pageHTML(`
    <h2>${mode === 'remove' ? '제거할 카드' : '강화할 카드'}를 고르세요</h2>
    <div class="card-row wrap">${cards}</div>
    <button class="ghost" data-action="backRest">뒤로</button>`);
}

function titleHTML() {
  return `
    <div class="game page title">
      <main class="page-body">
        <div class="title-art">${art('knight')}</div>
        <h1>잉크 덱빌더</h1>
        <p class="sub">카드는 처음에 가장 강하고, 쓸수록 약해진다.</p>
        <ul class="rules">
          <li>코스트 없음. 카드마다 <b>잉크 3</b>으로 전투를 시작하고, 쓸 때마다 수치가 30%씩 약해집니다.</li>
          <li>매 턴 손패를 <b>5장</b>으로 채우고, 공격·방어 카드는 <b>3장까지</b> 낼 수 있습니다. 스킬은 제한 없음.</li>
          <li>안 낸 카드는 손에 남습니다. 전투가 끝나면 잉크는 모두 회복됩니다.</li>
          <li>적의 공격을 보고 <b>딱 맞게</b> 막으세요. 강한 카드는 큰 공격 턴을 위해 아끼세요.</li>
        </ul>
        <label class="seedin">시드 <input id="seedInput" placeholder="비우면 무작위" inputmode="numeric" /></label>
        <button class="end-turn" data-action="start">게임 시작</button>
      </main>
    </div>`;
}

function endHTML(win) {
  const reached = Math.min(G.run.stage + 1, CONFIG.STAGES.length);
  return `
    <div class="game page title">
      <main class="page-body">
        <h1>${win ? '승리!' : '패배'}</h1>
        <p class="sub">${win ? '잉크 마녀를 쓰러뜨렸습니다.' : `${reached}스테이지에서 쓰러졌습니다.`}</p>
        <p class="muted">시드 ${G.seed} · 최종 덱 ${G.run.deck.length}장</p>
        <button class="end-turn" data-action="restart">다시 하기</button>
        <button class="ghost" data-action="retrySeed">같은 시드로 다시</button>
      </main>
    </div>`;
}

const STAGE_DESC = {
  battle: '적 1~3마리. 이기면 카드 보상', elite: '적 1~3마리 (더 강함). 이기면 카드 보상',
  rest: '체력 회복 / 카드 제거 / 카드 강화 중 선택', miniboss: '오우거 족장', boss: '잉크 마녀',
};

function modalHTML() {
  if (!modal) return '';
  let body = '';
  if (modal.kind === 'cards') {
    body = `<div class="card-row wrap">${modal.cards.map(c => cardHTML(c)).join('') || '<p class="muted">비어 있음</p>'}</div>`;
  } else if (modal.kind === 'map') {
    body = `<ol class="maplist">${CONFIG.STAGES.map((t, i) =>
      `<li class="${i < G.run.stage ? 'done' : i === G.run.stage ? 'now' : ''}"><span class="node ${t}">${i + 1}</span><b>${STAGE_LABEL[t]}</b><span>${STAGE_DESC[t]}</span></li>`).join('')}</ol>`;
  } else if (modal.kind === 'settings') {
    body = `<div class="options col">
      <button class="ghost" data-action="retrySeed">같은 시드로 처음부터</button>
      <button class="ghost" data-action="restart">시작 화면으로</button>
      <p class="muted">시드 ${G.seed}</p></div>`;
  }
  return `
    <div class="modal" data-action="closeModal">
      <div class="modal-box">
        <h3>${esc(modal.title)}${modal.kind === 'cards' ? ` (${modal.cards.length})` : ''}</h3>
        ${body}
        <button class="ghost" data-action="closeModal">닫기</button>
      </div>
    </div>`;
}

function render() {
  const views = {
    title: titleHTML, combat: combatHTML, reward: rewardHTML, rest: restHTML,
    pickCard: pickCardHTML, gameover: () => endHTML(false), victory: () => endHTML(true),
  };
  $app.innerHTML = views[G.screen]() + modalHTML();
  playFx();
}

function playFx() {
  const fx = G.fx.splice(0);
  for (const f of fx) {
    const unit = document.getElementById(f.who === 'player' ? 'playerBox' : f.who);
    const box = unit && unit.querySelector('.figure');
    if (!box) continue;
    const pop = document.createElement('div');
    pop.className = `pop ${f.kind}`;
    pop.textContent = f.kind === 'block' ? `+${f.amount}` : `-${f.amount}`;
    pop.style.left = `${35 + Math.random() * 30}%`;
    box.appendChild(pop);
    if (f.kind === 'hit' && f.amount > 0) {
      unit.classList.remove('shake'); void unit.offsetWidth; unit.classList.add('shake');
    }
    setTimeout(() => pop.remove(), 900);
  }
}

// 같은 정렬로 보여 줘서 드로우 순서를 노출하지 않음
const sorted = cards => cards.slice().sort((a, b) => a.id.localeCompare(b.id) || a.uid - b.uid);

function handle(action, data) {
  const uid = Number(data.uid);
  switch (action) {
    case 'start': {
      const raw = document.getElementById('seedInput')?.value.trim();
      const seed = raw && /^\d+$/.test(raw) ? Number(raw) : Math.floor(Math.random() * 1e9);
      newRun(seed);
      break;
    }
    case 'restart': modal = null; G.screen = 'title'; break;
    case 'retrySeed': modal = null; newRun(G.seed); break;
    case 'play': {
      const c = G.combat;
      if (c.targeting) {
        if (uid === c.targeting) cancelTargeting();
        else {
          const src = c.hand.find(h => h.uid === c.targeting);
          if (src && validTargets(src).some(t => t.uid === uid)) playCard(c.targeting, uid);
          else cancelTargeting();
        }
      } else playCard(uid);
      break;
    }
    case 'cancel': cancelTargeting(); break;
    case 'target': setTarget(Number(data.id)); break;
    case 'endTurn': endTurn(); break;
    case 'reward': takeReward(uid); break;
    case 'skipReward': takeReward(null); break;
    case 'restHeal': restHeal(); break;
    case 'restPick': restPick(data.mode); break;
    case 'backRest': G.pickMode = null; G.screen = 'rest'; break;
    case 'pickDeck': pickDeckCard(uid); break;
    case 'viewDeck': modal = { kind: 'cards', title: '내 덱', cards: sorted(G.run.deck) }; break;
    case 'viewMap': modal = { kind: 'map', title: '지도' }; break;
    case 'settings': modal = { kind: 'settings', title: '설정' }; break;
    case 'viewPile': {
      const names = { draw: '뽑을 카드', discard: '버린 카드', exhausted: '소멸' };
      modal = { kind: 'cards', title: names[data.pile], cards: sorted(G.combat[data.pile]) };
      break;
    }
    case 'closeModal': modal = null; break;
  }
}

document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-action]');
  if (!el || el.disabled) return;
  // 모달 바깥(배경)만 닫기: 상자 안의 클릭은 무시
  if (el.dataset.action === 'closeModal' && el.classList.contains('modal') && ev.target !== el) return;
  handle(el.dataset.action, el.dataset);
  render();
});

document.addEventListener('keydown', ev => {
  if (ev.target.tagName === 'INPUT') {
    if (ev.key === 'Enter') { handle('start', {}); render(); }
    return;
  }
  if (modal && ev.key === 'Escape') { modal = null; render(); return; }
  if (G.screen !== 'combat' || modal) return;
  if (ev.key === 'e' || ev.key === 'E') { handle('endTurn', {}); render(); }
  else if (ev.key === 'Escape') { cancelTargeting(); render(); }
  else if (/^[1-9]$/.test(ev.key)) {
    const card = G.combat.hand[Number(ev.key) - 1];
    if (card) { handle('play', { uid: card.uid }); render(); }
  }
});

render();
