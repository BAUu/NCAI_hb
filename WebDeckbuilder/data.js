'use strict';
// ─────────────────────────────────────────────
// 밸런스 상수 (기획서 초안-4 기준)
// ─────────────────────────────────────────────
const CONFIG = {
  START_HP: 50,          // 플레이어 기본 체력
  HAND_SIZE: 5,          // 매 턴 손패를 이 장수까지 채움
  PLAYS_PER_TURN: 3,     // 공격·방어 카드 턴당 사용 한도 (스킬은 제한 없음)
  START_INK: 3,          // 전투 시작 시 카드별 잉크
  DECAY: 0.3,            // 쓸 때마다 직전 수치의 30% 감소 (소수점 반올림)
  UPGRADE_MULT: 1.25,    // 카드 강화: 시작 수치 +25%, 같은 비율로 약해짐
  REST_HEAL_RATIO: 0.2,  // 회복 스테이지: 최대 체력의 20% 회복
  VULN_MULT: 1.5,        // 취약: 받는 피해 +50%
  WEAK_MULT: 0.75,       // 약화: 공격력 -25%
  STATUS_TURNS: 2,       // 약화·취약 지속 턴
  // 8스테이지 고정 런: 전투 3, 회복, 중간보스, 전투, 회복, 최종보스
  STAGES: ['battle', 'battle', 'battle', 'rest', 'miniboss', 'elite', 'rest', 'boss'],
  // 일반 적 스테이지별 기준치 [체력, 공격] — 등장 수(1·2·3마리)별 마리당 값
  ENEMY_BASE: {
    1: { 1: [40, 10], 2: [22, 6], 3: [16, 4] },
    2: { 1: [50, 12], 2: [28, 7], 3: [20, 5] },
    3: { 1: [50, 12], 2: [28, 7], 3: [20, 5] },
    6: { 1: [65, 15], 2: [36, 9], 3: [26, 6] },
  },
  GUARD_BLOCK_MULT: 1.0, // 방어형의 자기 방어량 = 기준 공격 × 이 값 (기획서 미정 → 임시)
};

const STAGE_LABEL = {
  battle: '전투', elite: '전투', rest: '회복', miniboss: '중간보스', boss: '최종보스',
};

// 시작 덱 10장: 공격 5, 방어 4, 잉크 재충전 1
const STARTER_DECK = [
  'strike', 'strike', 'strike', 'strike', 'strike',
  'shield', 'shield', 'shield', 'shield',
  'refill',
];

// ─────────────────────────────────────────────
// 카드
// base: 1회차(잉크 3) 수치. 이후 쓸 때마다 직전 수치에서 decay만큼 감소, 반올림.
//       decay를 안 적으면 CONFIG.DECAY(30%). 잉크 0 수치가 하한.
// 스킬은 수치 없음, 장수 제한 없음, 쓰면 소멸.
// play(x, v, target): x는 logic.js의 효과 함수 모음
// ─────────────────────────────────────────────
// art: 카드 그림 아이콘 키 (ui.js의 ICONS)
const CARDS = {
  // 공격 (선택한 적에게)
  strike: {
    name: '베기', type: 'attack', shape: '표준형', rarity: 'starter', art: 'sword',
    base: 12,                                   // 12 → 8 → 6 → 4
    desc: v => `적 하나에게 피해를 ${v} 줍니다.`,
    play: (x, v) => x.damage(v),
  },
  burst: {
    name: '폭발 일격', type: 'attack', shape: '폭발형', rarity: 'common', art: 'burst',
    base: 20, decay: 0.5,                       // 20 → 10 → 5 → 3
    desc: v => `적 하나에게 피해를 ${v} 줍니다.`,
    play: (x, v) => x.damage(v),
  },
  jab: {
    name: '꾸준한 찌르기', type: 'attack', shape: '꾸준형', rarity: 'common', art: 'sword',
    base: 7, decay: 0.1,                        // 7 → 6 → 6 → 5
    desc: v => `적 하나에게 피해를 ${v} 줍니다.`,
    play: (x, v) => x.damage(v),
  },
  twin: {
    name: '연속 베기', type: 'attack', shape: '연타형', rarity: 'common', art: 'swords',
    base: 5,                                    // 5 → 4 → 2 → 2 (×2)
    desc: v => `적 하나에게 피해를 ${v}씩 2번 줍니다.`,
    play: (x, v) => { x.damage(v); x.damage(v); },
  },
  sweep: {
    name: '휩쓸기', type: 'attack', shape: '광역', rarity: 'common', art: 'sweep',
    base: 6,                                    // 6 → 4 → 3 → 2 (모든 적)
    desc: v => `모든 적에게 피해를 ${v} 줍니다.`,
    play: (x, v) => x.damageAll(v),
  },

  // 방어
  shield: {
    name: '막기', type: 'defense', shape: '표준형', rarity: 'starter', art: 'shield',
    base: 10,                                   // 10 → 7 → 5 → 3
    desc: v => `방어도를 ${v} 얻습니다.`,
    play: (x, v) => x.block(v),
  },
  wall: {
    name: '철벽', type: 'defense', shape: '폭발형', rarity: 'common', art: 'wall',
    base: 18, decay: 0.5,                       // 18 → 9 → 5 → 2
    desc: v => `방어도를 ${v} 얻습니다.`,
    play: (x, v) => x.block(v),
  },
  dodge: {
    name: '회피 자세', type: 'defense', shape: '꾸준형', rarity: 'common', art: 'wind',
    base: 6, decay: 0.1,                        // 6 → 5 → 5 → 4
    desc: v => `방어도를 ${v} 얻습니다.`,
    play: (x, v) => x.block(v),
  },
  spike: {
    name: '가시 방패', type: 'defense', shape: '표준형', rarity: 'common', art: 'spike',
    base: 8,                                    // 8 → 6 → 4 → 3, 피해 3 고정
    desc: v => `방어도를 ${v} 얻고, 적 하나에게 피해를 3 줍니다.`,
    play: (x, v) => { x.block(v); x.damage(3); },
  },

  // 스킬 4종 (장수 제한 없음, 쓰면 소멸)
  refill: {
    name: '잉크 재충전', type: 'skill', rarity: 'common', target: 'attack', art: 'feather',
    desc: () => '공격 카드 1장의 잉크를 3으로 다시 채웁니다.',
    play: (x, v, t) => x.refill(t),
  },
  weaken: {
    name: '약화', type: 'skill', rarity: 'common', art: 'down',
    desc: () => '적 하나의 공격력을 2턴 동안 25% 줄입니다.',
    play: x => x.enemyStatus('weak', CONFIG.STATUS_TURNS),
  },
  expose: {
    name: '취약', type: 'skill', rarity: 'common', art: 'target',
    desc: () => '적 하나가 받는 피해를 2턴 동안 50% 늘립니다.',
    play: x => x.enemyStatus('vuln', CONFIG.STATUS_TURNS),
  },
  draw2: {
    name: '드로우', type: 'skill', rarity: 'common', art: 'cards',
    desc: () => '카드를 2장 더 뽑습니다.',
    play: x => x.draw(2),
  },
};

const TYPE_LABEL = { attack: '공격', defense: '방어', skill: '스킬' };

// ─────────────────────────────────────────────
// 적
// intent(t, A): 적의 t번째 턴(1부터) 행동. A는 스테이지·등장 수 기준 공격(CONFIG.ENEMY_BASE).
//   { t: 'atk', n, heavy }  공격 n (heavy면 "강공격"으로 표시)
//   { t: 'def', n }         자기 방어 n
// hp: 기준 체력에 곱하는 배율 (보스는 고정 체력)
// art: 캐릭터 그림 키 (ui.js의 ART). fly: 공중에 떠 있는 적
// ─────────────────────────────────────────────
const r = Math.round;

// 일반 적 유형 4가지 (기획서 "일반 적 유형" 표)
const ENEMY_TYPES = {
  basic: {
    name: '고블린 도적', art: 'goblin', label: '기본형', hp: 1.0,
    intent: (t, A) => ({ t: 'atk', n: r(A * 1.0) }),                 // 매 턴 공격 ×1.0
  },
  heavy: {
    name: '독 슬라임', art: 'slime', label: '강타형', hp: 1.0,
    intent: (t, A) => t % 2 === 0
      ? { t: 'atk', n: r(A * 1.6), heavy: true }                       // 2턴마다 강공격 ×1.6
      : { t: 'atk', n: r(A * 0.8) },                                   // 평소 공격 ×0.8
  },
  guard: {
    name: '돌 골렘', art: 'golem', label: '방어형', hp: 1.3,
    intent: (t, A) => t % 2 === 0
      ? { t: 'def', n: r(A * CONFIG.GUARD_BLOCK_MULT) }               // 2턴마다 자기 방어
      : { t: 'atk', n: r(A * 0.7) },                                   // 공격 ×0.7
  },
  growth: {
    name: '그림자 박쥐', art: 'bat', fly: true, label: '성장형', hp: 0.9, tag: '매 턴 공격 +2',
    intent: (t, A) => ({ t: 'atk', n: r(A * 0.8) + 2 * (t - 1) }),   // ×0.8로 시작, 매 턴 +2
  },
};

// 보스 (항상 1마리)
const BOSSES = {
  miniboss: {
    name: '오우거 족장', art: 'ogre', label: '중간보스', hp: 110,
    // 3턴 순환: 공격 10 → 공격 10 → 강공격 24
    intent: t => [{ t: 'atk', n: 10 }, { t: 'atk', n: 10 }, { t: 'atk', n: 24, heavy: true }][(t - 1) % 3],
  },
  boss: {
    name: '잉크 마녀', art: 'witch', label: '최종보스', hp: 180, tag: '매 턴 공격 +2',
    // 공격 12로 시작, 매 턴 +2. 3턴마다 강공격(현재 공격 ×2)
    intent: t => {
      const cur = 12 + 2 * (t - 1);
      return t % 3 === 0 ? { t: 'atk', n: cur * 2, heavy: true } : { t: 'atk', n: cur };
    },
  },
};

// 플레이어 캐릭터
const PLAYER = { name: '방랑 기사', art: 'knight' };
