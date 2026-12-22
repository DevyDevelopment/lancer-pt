// Mile run scoring tables — exact intervals from NWDRC PST document
// Source: Chapter 6 - Physical Strength document
// Male:   ≤5:00=120, 5:58–6:00=100, min 33
// Female: ≤6:00=120, 6:59–7:01=100, min 33

// Each entry: { maxSeconds, score } — first match wins (ascending order)
function buildMaleTable() {
  const t = [];
  t.push({ maxSeconds: 300, score: 120 }); // ≤5:00
  // 5:01–5:18: 3-second intervals, 119→114
  let s = 119, sec = 303;
  for (; s >= 114; s--, sec += 3) t.push({ maxSeconds: sec, score: s });
  // 5:19–5:22: 4-second interval, 113
  t.push({ maxSeconds: 322, score: 113 }); sec = 325; s = 112;
  // 5:23–5:40: 3-second intervals, 112→107
  for (; s >= 107; s--, sec += 3) t.push({ maxSeconds: sec, score: s });
  // 5:41–5:42: 2-second interval, 106
  t.push({ maxSeconds: 342, score: 106 }); sec = 345; s = 105;
  // 5:43–6:00: 3-second intervals, 105→100
  for (; s >= 100; s--, sec += 3) t.push({ maxSeconds: sec, score: s });
  // 6:01–9:21: 3-second intervals, 99→33
  sec = 363; s = 99;
  for (; s >= 33; s--, sec += 3) t.push({ maxSeconds: sec, score: s });
  return t;
}

function buildFemaleTable() {
  const t = [];
  t.push({ maxSeconds: 360, score: 120 }); // ≤6:00
  // 6:01–6:33: 3-second intervals, 119→109
  let s = 119, sec = 363;
  for (; s >= 109; s--, sec += 3) t.push({ maxSeconds: sec, score: s });
  // 6:34–6:37: 4-second interval, 108 (document gap at 6:34)
  t.push({ maxSeconds: 397, score: 108 }); sec = 400; s = 107;
  // 6:38–9:31: 3-second intervals, 107→50
  for (; s >= 50; s--, sec += 3) t.push({ maxSeconds: sec, score: s });
  // 9:32–9:33: 2-second interval, 49
  t.push({ maxSeconds: 573, score: 49 }); sec = 576; s = 48;
  // 9:34–10:21: 3-second intervals, 48→33
  for (; s >= 33; s--, sec += 3) t.push({ maxSeconds: sec, score: s });
  return t;
}

const MALE_TABLE = buildMaleTable();
const FEMALE_TABLE = buildFemaleTable();

export function getMileScore(seconds, gender) {
  if (!seconds || seconds <= 0) return 0;
  const table = gender === 'Female' ? FEMALE_TABLE : MALE_TABLE;
  for (const entry of table) {
    if (seconds <= entry.maxSeconds) return entry.score;
  }
  return 33; // minimum
}

export function formatMileTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function parseMileTime(str) {
  if (!str || typeof str !== 'string') return 0;
  const trimmed = str.trim();
  if (!trimmed) return 0;
  if (trimmed.includes(':')) {
    const parts = trimmed.split(':');
    if (parts.length !== 2) return 0;
    const mins = parseInt(parts[0], 10);
    const secs = parseInt(parts[1], 10);
    if (Number.isNaN(mins) || Number.isNaN(secs)) return 0;
    return mins * 60 + secs;
  }
  // bare number treated as seconds
  const n = parseInt(trimmed, 10);
  return Number.isNaN(n) ? 0 : n;
}
