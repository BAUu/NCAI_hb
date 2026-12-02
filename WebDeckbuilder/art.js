'use strict';
// ─────────────────────────────────────────────
// 그림 (인라인 SVG). 실제 아트가 생기면 ART의 값을 <img src="..."> 문자열로 바꾸면 된다.
// ─────────────────────────────────────────────

// 선 아이콘 (24×24, currentColor)
const ICON_PATHS = {
  sword: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6"/><path d="m16 16 4 4"/><path d="m19 21 2-2"/>',
  swords: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6"/><path d="m16 16 4 4"/><path d="M9.5 6.5 18 3h3v3l-3.5 8.5"/><path d="m5 14 4 4"/><path d="m3 19 2 2"/>',
  burst: '<path d="M12 2.5l2.3 6.2 6.6.3-5.2 4.1 1.8 6.4L12 15.8l-5.5 3.7 1.8-6.4L3.1 9l6.6-.3z"/>',
  sweep: '<path d="M3 15a9 9 0 0 1 16.5-5"/><path d="M20 4v6h-6"/><path d="M6 19h12"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  wall: '<path d="M4 21V9h3V6h3v3h4V6h3v3h3v12z"/><path d="M10 21v-5h4v5"/>',
  wind: '<path d="M3 8h10a3 3 0 1 0-3-3"/><path d="M3 16h13a3 3 0 1 1-3 3"/><path d="M3 12h17"/>',
  spike: '<path d="M12 21s7-3.5 7-9V6l-7-3-7 3v6c0 5.5 7 9 7 9z"/><path d="M12 3V1M19 6l2-1M5 6 3 5M19 12h2M5 12H3"/>',
  feather: '<path d="M20.2 12.2a6 6 0 0 0-8.5-8.5L5 10.5V19h8.5z"/><path d="M16 8 2 22"/><path d="M17.5 15H9"/>',
  down: '<path d="M12 4v15"/><path d="m19 12-7 7-7-7"/>',
  up: '<path d="M12 20V5"/><path d="m5 12 7-7 7 7"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  cards: '<rect x="3" y="7" width="12" height="15" rx="2"/><path d="M8 4h11a2 2 0 0 1 2 2v13"/>',
  map: '<path d="M2 6v15l7-3 6 3 7-3V3l-7 3-6-3z"/><path d="M9 3v15"/><path d="M15 6v15"/>',
  deck: '<rect x="4" y="5" width="12" height="16" rx="2"/><path d="M8 3h10a2 2 0 0 1 2 2v13"/>',
  gear: '<circle cx="12" cy="12" r="3.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  heart: '<path d="M12 21s-8-5.3-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.7-8 11-8 11z"/>',
};
const icon = (k, cls = '') =>
  `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[k] || ''}</svg>`;

// 잉크 방울
const DROP = '<svg class="drop" viewBox="0 0 12 16"><path d="M6 1C6 1 1 7 1 10.5a5 5 0 0 0 10 0C11 7 6 1 6 1z"/></svg>';

// 캐릭터 그림 (바닥 기준 정렬, viewBox 하단이 바닥)
const ART = {
  knight: `<svg viewBox="0 0 140 180">
    <ellipse cx="70" cy="174" rx="62" ry="6" fill="#000" opacity=".35"/>
    <path d="M28 172 L40 98 Q70 78 100 98 L112 172 Z" fill="#48425a"/>
    <path d="M52 172 L57 112 Q70 102 83 112 L88 172 Z" fill="#575069"/>
    <circle cx="70" cy="64" r="27" fill="#595270"/>
    <ellipse cx="70" cy="70" rx="18" ry="15" fill="#1d1928"/>
    <rect x="58" y="66" width="8" height="3.2" rx="1.6" fill="#f5c542"/>
    <rect x="74" y="66" width="8" height="3.2" rx="1.6" fill="#f5c542"/>
    <rect x="113" y="38" width="5" height="92" rx="1" fill="#d9d9e3"/>
    <rect x="104" y="128" width="23" height="5" rx="2" fill="#c9a227"/>
    <rect x="113" y="133" width="5" height="11" fill="#6b4a2b"/>
  </svg>`,
  slime: `<svg viewBox="0 0 140 110">
    <ellipse cx="70" cy="106" rx="62" ry="5" fill="#000" opacity=".3"/>
    <path d="M14 104 Q14 18 70 16 Q126 18 126 104 Z" fill="#4caf50"/>
    <ellipse cx="45" cy="38" rx="14" ry="7" fill="#fff" opacity=".25"/>
    <circle cx="52" cy="66" r="9" fill="#fff"/><circle cx="54" cy="67" r="5" fill="#1a1a1a"/>
    <circle cx="90" cy="66" r="9" fill="#fff"/><circle cx="92" cy="67" r="5" fill="#1a1a1a"/>
    <path d="M60 88 Q71 80 82 88" stroke="#1a1a1a" stroke-width="3" fill="none" stroke-linecap="round"/>
  </svg>`,
  bat: `<svg viewBox="0 0 160 100">
    <path d="M80 48 Q42 6 4 28 Q24 34 22 52 Q38 46 44 62 Q58 52 80 62 Z" fill="#6c4a9c"/>
    <path d="M80 48 Q118 6 156 28 Q136 34 138 52 Q122 46 116 62 Q102 52 80 62 Z" fill="#6c4a9c"/>
    <path d="M68 34 L72 20 L77 32 Z M92 34 L88 20 L83 32 Z" fill="#4b2f6b"/>
    <ellipse cx="80" cy="52" rx="17" ry="21" fill="#4b2f6b"/>
    <circle cx="73" cy="47" r="4" fill="#ff4d5e"/><circle cx="87" cy="47" r="4" fill="#ff4d5e"/>
    <path d="M75 60 L77 65 L79 60 Z M81 60 L83 65 L85 60 Z" fill="#fff"/>
  </svg>`,
  goblin: `<svg viewBox="0 0 140 150">
    <ellipse cx="70" cy="146" rx="50" ry="5" fill="#000" opacity=".3"/>
    <path d="M38 144 L46 92 Q70 80 94 92 L102 144 Z" fill="#6b4a2b"/>
    <path d="M30 52 L4 40 L36 70 Z M110 52 L136 40 L104 70 Z" fill="#6f8f3f"/>
    <circle cx="70" cy="60" r="34" fill="#7da04a"/>
    <path d="M52 52 L64 56 M88 52 L76 56" stroke="#2a2a1a" stroke-width="3" stroke-linecap="round"/>
    <circle cx="58" cy="62" r="5" fill="#ffd23f"/><circle cx="82" cy="62" r="5" fill="#ffd23f"/>
    <path d="M56 78 Q70 88 84 78" stroke="#2a2a1a" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M62 80 L64 85 L66 81 Z M74 81 L76 85 L78 80 Z" fill="#fff"/>
    <rect x="104" y="96" width="4" height="34" rx="1" fill="#c8c8d4" transform="rotate(20 106 113)"/>
  </svg>`,
  golem: `<svg viewBox="0 0 140 160">
    <ellipse cx="70" cy="156" rx="58" ry="6" fill="#000" opacity=".35"/>
    <rect x="22" y="70" width="96" height="70" rx="14" fill="#6e6a78"/>
    <rect x="8" y="78" width="22" height="50" rx="9" fill="#5d5968"/>
    <rect x="110" y="78" width="22" height="50" rx="9" fill="#5d5968"/>
    <rect x="34" y="138" width="26" height="18" rx="5" fill="#5d5968"/>
    <rect x="80" y="138" width="26" height="18" rx="5" fill="#5d5968"/>
    <rect x="40" y="26" width="60" height="48" rx="12" fill="#7d798a"/>
    <rect x="52" y="44" width="12" height="6" rx="3" fill="#5ee6ff"/>
    <rect x="76" y="44" width="12" height="6" rx="3" fill="#5ee6ff"/>
    <path d="M40 96 L60 90 L66 110 M90 84 L104 104" stroke="#55515f" stroke-width="3" fill="none"/>
  </svg>`,
  ogre: `<svg viewBox="0 0 170 190">
    <ellipse cx="85" cy="186" rx="72" ry="6" fill="#000" opacity=".35"/>
    <path d="M26 184 Q18 96 85 86 Q152 96 144 184 Z" fill="#b86a3c"/>
    <path d="M50 184 L56 130 L114 130 L120 184 Z" fill="#6b4a2b"/>
    <circle cx="85" cy="62" r="34" fill="#c97c4a"/>
    <path d="M66 54 L78 58 M104 54 L92 58" stroke="#3a2010" stroke-width="4" stroke-linecap="round"/>
    <circle cx="72" cy="64" r="5" fill="#ff5a3c"/><circle cx="98" cy="64" r="5" fill="#ff5a3c"/>
    <path d="M70 84 L74 72 L78 84 Z M92 84 L96 72 L100 84 Z" fill="#f2ead8"/>
    <rect x="140" y="58" width="16" height="98" rx="8" fill="#7a5230" transform="rotate(14 148 107)"/>
  </svg>`,
  witch: `<svg viewBox="0 0 160 200">
    <ellipse cx="80" cy="196" rx="64" ry="6" fill="#000" opacity=".35"/>
    <path d="M30 194 L56 96 L104 96 L130 194 Z" fill="#3c2563"/>
    <path d="M62 194 L70 120 L90 120 L98 194 Z" fill="#5a3a8a"/>
    <circle cx="80" cy="82" r="22" fill="#cfc4e0"/>
    <circle cx="72" cy="82" r="4" fill="#c56bff"/><circle cx="88" cy="82" r="4" fill="#c56bff"/>
    <path d="M40 66 L120 66 L100 58 L84 6 L66 54 Z" fill="#2a1747"/>
    <rect x="132" y="40" width="5" height="150" rx="2" fill="#6b4a2b"/>
    <circle cx="134.5" cy="38" r="9" fill="#8b5cd6"/><circle cx="134.5" cy="38" r="15" fill="#8b5cd6" opacity=".25"/>
  </svg>`,
};
const art = k => ART[k] || ART.slime;
