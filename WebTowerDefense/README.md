# 랜덤 타워 디펜스 (Web, 2D)

`index.html`을 브라우저(Chrome/Edge)로 열면 바로 실행됩니다. 빌드 과정은 없습니다.

## 규칙
- 빈 칸 클릭 → 랜덤 타워 소환 (50G), 원하는 칸에 설치 / 드래그로 이동·교체
- 같은 종류 + 같은 등급 3개 → 다음 등급 1개로 자동 합성 (일반 → 희귀 → 영웅 → 전설, 4단계)
- 타워 최대 16개
- 라운드마다 적 HP 증가, 5의 배수 라운드는 빠른 적, 10라운드마다 보스
- 적 처치 / 라운드 클리어 시 골드 획득
- 맵: ㄹ자, 지그재그, 나선형, ㄷ자, Z자

## 이미지 넣기
`game.js` 상단 `SPRITE_PATHS`에 경로를 채우면 해당 이미지로 그려지고, 비어 있으면 도형으로 그립니다.

```js
tower: { archer: ['assets/archer1.png', 'assets/archer2.png', ...], ... },
enemy: { normal: 'assets/enemy.png', fast: ..., boss: ... },
tile:  { grass: ..., path: ... },
```

## 밸런스 조정
`game.js` 상단의 상수(`SUMMON_COST`, `START_GOLD`, `MAX_TOWERS`, `BOSS_EVERY`, `MERGE_REQUIRE_SAME_TYPE`)와
`TYPES`(타워 능력치), `waveInfo()`(라운드별 적 HP/수/보상), `MAPS`(맵 웨이포인트)를 수정하세요.
