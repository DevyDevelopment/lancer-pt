// Turns the words read from a PDF into calendar events. Understands month grids
// (days in boxes, one or more months) and lists or tables of dates.
//
// findEvents({ pages }, { today }) -> [{ date, endDate?, title, category, check? }]
//   check: a short note when the app isn't sure and a person should look.

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DAYNAME = '(?:sun(?:day)?|mon(?:day)?|tues?(?:day)?|wed(?:s|nesday)?|thu(?:rs?)?(?:day)?|fri(?:day)?|sat(?:urday)?)';
const DAY_MS = 86400000;

const monthOf = s => MONTHS.findIndex(m => m.startsWith(s.toLowerCase().replace(/\W/g, '').slice(0, 3)));
const pad = n => String(n).padStart(2, '0');

// Dates are handled as whole day numbers in UTC, so time zones can't shift them.
export const toDay = (y, m, d) => Math.round(Date.UTC(y, m, d) / DAY_MS);
const parts = day => { const d = new Date(day * DAY_MS); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), dow: d.getUTCDay() }; };
export const toIso = day => { const p = parts(day); return `${p.y}-${pad(p.m + 1)}-${pad(p.d)}`; };
export function fromIso(iso) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(iso).trim());
  return m ? realDay(+m[1], m[2] - 1, +m[3]) : null;
}
function realDay(y, m, d) {
  const day = toDay(y, m, d), p = parts(day);
  return m >= 0 && m < 12 && p.m === m && p.d === d ? day : null;
}

// ─── Categories ─────────────────────────────────────────────────────────────
const CATEGORY_WORDS = [
  ['ceremony', /\bCG\b(?! board)/],
  ['school', /late start|early release|half day/i],
  ['holiday', /no school|holiday|\bbreak\b|school closed|memorial day|labor day|veteran'?s'? day|president'?s'? day|\bmlk\b(?! ass)|martin luther|juneteenth|thanksgiving|\bchristmas\b(?! dec)|new year|independence day|easter|good friday|mother's day|father's day|non[- ]student/i],
  ['pt', /\bacft\b|\baft\b|cadet challenge|\bpt\b|\bpt ?\d+|fitness|physical training/i],
  ['competition', /raider(?!s?:)|drill (?:meet|comp)|competition|(?<!\/)\bcomp\b|nationals|championship|rifle match|^jlab\b|drill state/i],
  ['ceremony', /ceremony|parade|\bball\b|principal's review|graduation|\bgrad\b|color ?guard|awards|change of command|dining|banquet|formal inspection|\bjpa\b/i],
  ['training', /leadership lab|\blab ?\d+|\bjclc\b|training|field exercise|\bftx\b|commander's time|cdr's time|staff ride|orienteering|practice|academy|rehearsal|rhsl|marksmanship/i],
  ['school', /testing|\btests?\b|\bap\b|\bsat\b|\bact\b|\bpsat\b|\basvab\b|\bsba\b|\bend (?:s|q|mq|sem)|finals|exams?|school|semester|quarter|conference|seniors?'?|registration|\bprom\b|last day/i],
];
export function guessCategory(title) {
  const plain = title.replace(/[‘’]/g, "'");
  const hit = CATEGORY_WORDS.find(([, re]) => re.test(plain));
  return hit ? hit[0] : 'event';
}

// ─── Small geometry helpers ─────────────────────────────────────────────────
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const mid = w => (w.x0 + w.x1) / 2;

// Words -> lines of text, top to bottom, words left to right.
function toLines(words) {
  const lines = [];
  for (const w of [...words].sort((a, b) => a.y - b.y || a.x0 - b.x0)) {
    let line = null;
    for (let i = lines.length - 1; i >= 0 && i >= lines.length - 4; i--) {
      if (Math.abs(lines[i].y - w.y) < Math.min(lines[i].size, w.size) * 0.45) { line = lines[i]; break; }
    }
    if (line) line.words.push(w);
    else lines.push({ y: w.y, size: w.size, words: [w] });
  }
  for (const l of lines) {
    l.words.sort((a, b) => a.x0 - b.x0);
    l.size = median(l.words.map(w => w.size));
    l.x0 = l.words[0].x0;
    l.x1 = Math.max(...l.words.map(w => w.x1));
  }
  return lines.sort((a, b) => a.y - b.y);
}

// Splits a line wherever there is a wide gap, like between table columns.
function segments(line, gap = 1.4) {
  const out = [];
  for (const w of line.words) {
    const last = out[out.length - 1];
    if (last && w.x0 - last.x1 < Math.max(last.size, w.size) * gap) { last.words.push(w); last.x1 = Math.max(last.x1, w.x1); }
    else out.push({ words: [w], x0: w.x0, x1: w.x1, y: line.y, size: w.size });
  }
  for (const s of out) s.text = textOf(s.words);
  return out;
}

const textOf = words => words.map(w => w.str).join(' ')
  .replace(/\b(\d{1,2}) (st|nd|rd|th)\b/gi, '$1$2')
  .replace(/\s+([,.;:!?)])/g, '$1').replace(/\s+/g, ' ').trim();

const BULLET = /^\s*(?:[•▪■□●○◦‣⁃∙·*❖➢►✓✔\uf0a7\uf0b7\u2022\ufffd]+|[-–—](?=\s))\s*/;
function cleanTitle(s) {
  return s.replace(/<{2,}|>{2,}/g, ' ').replace(/^\s*\*+(.*?)\*+\s*$/, '$1').replace(BULLET, '').replace(/\ufffd/g, '')
    .replace(/^[\s:;,.|\-–—]+/, '').replace(/[\s:;,|\-–—]+$/, '').replace(/\s+/g, ' ').trim().slice(0, 140);
}
const hasWords = s => /[a-z]{2}/i.test(s) || /[a-z]\d/i.test(s);

// ─── Which year? ────────────────────────────────────────────────────────────
// Looks for "2026", or a school year like "SY25-26", which runs August to July.
function yearHints(text) {
  const sy = /\b(?:sy|ay|fy)?\s*'?(?:20)?(\d{2})\s*[-–/]\s*'?(?:20)?(\d{2})\b/gi;
  let school = null;
  for (let m = sy.exec(text); m && school == null; m = sy.exec(text)) {
    const a = +m[1], b = +m[2];
    const marked = /sy|ay|fy/i.test(m[0]) || /20\d{2}/.test(m[0]);
    if (marked && b === a + 1 && a >= 15 && a < 80) school = 2000 + a;
  }
  const years = {};
  // The year in "Updated 7 April 2026" says nothing about the events.
  const body = text.split('\n').filter(l => !NOT_EVENTS.test(l)).join('\n');
  for (const y of body.match(/\b20[1-7]\d\b/g) || []) years[y] = (years[y] || 0) + 1;
  const top = Object.entries(years).sort((a, b) => b[1] - a[1])[0];
  return { school, plain: top ? +top[0] : null };
}

function yearFor(month, hints, today) {
  if (hints.school != null) return month >= 7 ? hints.school : hints.school + 1;
  const now = parts(today);
  if (hints.plain != null) {
    // A calendar headed "2026" that runs into January means the next January.
    const past = (now.y - hints.plain) * 12 + now.m - month;
    return hints.plain === now.y && past > 6 ? hints.plain + 1 : hints.plain;
  }
  // Nothing printed: take the closest one, leaning toward the months ahead.
  return [now.y - 1, now.y, now.y + 1]
    .map(y => ({ y, off: (y - now.y) * 12 + month - now.m }))
    .sort((a, b) => Math.abs(a.off - 3) - Math.abs(b.off - 3))[0].y;
}

// ─── Reading dates in text ──────────────────────────────────────────────────
const TO = '\\s*(?:-|–|—|to|thru|through|&|and)\\s*';
const ORD = '(?:st|nd|rd|th)?';
const YR = "(?:,?\\s*'?(20\\d{2}|\\d{2}(?![\\d:])))?";
const PRE = `(?:${DAYNAME}\\b\\.?(?:\\s*[-–/&]\\s*${DAYNAME}\\b\\.?)?,?\\s*)?`;
const DATE_FORMS = [
  // 2026-04-15
  { re: '\\b(20\\d{2})-(\\d{2})-(\\d{2})\\b(?:' + TO + '(20\\d{2})-(\\d{2})-(\\d{2})\\b)?', get: m => ({ y: +m[1], m: m[2] - 1, d: +m[3], y2: m[4] && +m[4], m2: m[5] && m[5] - 1, d2: m[6] && +m[6] }) },
  // April 15, 2026 / Apr 15 - May 2 / April 13-17
  { re: `${PRE}\\b(${MON})\\b\\.?\\s*(\\d{1,2})${ORD}\\b(?!:)(?:${TO}${PRE}(?:(${MON})\\b\\.?\\s*)?(\\d{1,2})${ORD}\\b(?![:\\d]))?${YR}`, get: m => ({ m: monthOf(m[1]), d: +m[2], m2: m[3] && monthOf(m[3]), d2: m[4] && +m[4], y: m[5] && +m[5] }) },
  // 13-17 April 2026 / 30 Apr - 2 May / 15 APR 26
  { re: `${PRE}\\b(\\d{1,2})${ORD}\\s*[-–]?\\s*(${MON})\\b\\.?${YR}(?:${TO}${PRE}(\\d{1,2})${ORD}\\s*(${MON})\\b\\.?${YR})?`, get: m => ({ d: +m[1], m: monthOf(m[2]), y: m[3] && +m[3], d2: m[4] && +m[4], m2: m[5] && monthOf(m[5]), y2: m[6] && +m[6] }) },
  { re: `${PRE}\\b(\\d{1,2})${ORD}${TO}(\\d{1,2})${ORD}\\s*(${MON})\\b\\.?${YR}`, get: m => ({ d: +m[1], d2: +m[2], m: monthOf(m[3]), y: m[4] && +m[4] }) },
  // 4/15/26 / 4/15-4/17 / 4/13-17
  { re: `${PRE}(?<![\\d/])(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?(?![\\d/])(?:${TO}${PRE}(?:(\\d{1,2})/)?(\\d{1,2})(?:/(\\d{2,4}))?(?![\\d/:]))?`, get: m => ({ m: m[1] - 1, d: +m[2], y: m[3] && +m[3], m2: m[4] && m[4] - 1, d2: m[5] && +m[5], y2: m[6] && +m[6] }) },
].map(f => ({ ...f, re: new RegExp(f.re, 'gi') }));

const fullYear = y => (y == null || y === '' ? null : y < 100 ? 2000 + y : y);

// Every date in a piece of text: [{ at, end, start day, endDay, year? }]
function findDates(text, hints, today) {
  const found = [];
  for (const { re, get } of DATE_FORMS) {
    re.lastIndex = 0;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      if (!m[0]) { re.lastIndex++; continue; }
      const v = get(m);
      const y = fullYear(v.y) ?? (v.m2 != null && fullYear(v.y2) != null ? fullYear(v.y2) - (v.m2 < v.m ? 1 : 0) : null) ?? yearFor(v.m, hints, today);
      const start = v.m >= 0 ? realDay(y, v.m, v.d) : null;
      if (start == null) continue;
      let end = null;
      if (v.d2) {
        const m2 = v.m2 ?? v.m;
        end = realDay(fullYear(v.y2) ?? (m2 < v.m ? y + 1 : y), m2, v.d2);
        if (end == null || end <= start || end - start > 120) end = null;
      }
      found.push({ at: m.index, end: m.index + m[0].length, start, last: end, len: m[0].length });
    }
  }
  // Where forms overlap, keep the longest reading.
  found.sort((a, b) => b.len - a.len || a.at - b.at);
  const keep = [];
  for (const f of found) if (!keep.some(k => f.at < k.end && k.at < f.end)) keep.push(f);
  return keep.sort((a, b) => a.at - b.at);
}

// ─── Month grids ────────────────────────────────────────────────────────────
const DAY_FULL = new RegExp(`^${DAYNAME}$`, 'i');
const DAY_ORDER = ['su', 'mo', 'tu', 'we', 'th', 'fr', 'sa'];
const LETTERS = 'smtwtfs';

// Which weekdays could this word stand for?
function weekdays(str) {
  const s = str.replace(/[^a-z]/gi, '').toLowerCase();
  if (!s) return [];
  if (DAY_FULL.test(s) || (s.length === 2 && DAY_ORDER.includes(s))) return [DAY_ORDER.indexOf(s.slice(0, 2))];
  if (s === 'r') return [4];
  if (s === 'u') return [0];
  if (s.length === 1) return [0, 1, 2, 3, 4, 5, 6].filter(i => LETTERS[i] === s);
  return [];
}

// Rows of weekday names: "Sunday Monday ..." or "S M T W T F S".
function findHeaders(lines) {
  const headers = [];
  for (const line of lines) {
    const words = line.words.flatMap(w => {
      const bits = w.str.split(/[/]/);
      return bits.length === 2 && weekdays(bits[0]).length && weekdays(bits[1]).length ? [{ ...w, str: bits[0] }] : [w];
    });
    let i = 0;
    while (i < words.length) {
      let best = null;
      for (const first of weekdays(words[i].str)) {
        let j = i + 1, dow = first;
        while (j < words.length && j - i < 7 && weekdays(words[j].str).includes((dow + 1) % 7)) { dow = (dow + 1) % 7; j++; }
        if (!best || j - i > best.n) best = { n: j - i, first };
      }
      if (best && best.n >= 5) {
        const cols = words.slice(i, i + best.n);
        const gaps = cols.slice(1).map((w, k) => mid(w) - mid(cols[k]));
        // Evenly spread out, not a sentence like "Mon Tue Wed Thu Fri".
        if (median(gaps) > line.size * 1.2 && Math.max(...gaps) < median(gaps) * 2.2) headers.push({ y: line.y, size: line.size, first: best.first, cols, words: cols });
        i += best.n;
      } else i++;
    }
  }
  return headers;
}

// The left and right edge of every column.
function columnEdges(header, vlines) {
  const c = header.cols, n = c.length;
  const pitch = (mid(c[n - 1]) - mid(c[0])) / (n - 1);
  const edges = [];
  for (let i = 0; i <= n; i++) {
    const guess = i === 0 ? mid(c[0]) - pitch / 2 : i === n ? mid(c[n - 1]) + pitch / 2 : (mid(c[i - 1]) + mid(c[i])) / 2;
    const lo = i === 0 ? c[0].x0 - pitch : c[i - 1].x1 - 1, hi = i === n ? c[n - 1].x1 + pitch : c[i].x0 + 1;
    const near = vlines.filter(v => v.x > lo && v.x < hi && Math.abs(v.x - guess) < pitch * 0.55)
      .sort((a, b) => b.len - a.len || Math.abs(a.x - guess) - Math.abs(b.x - guess))[0];
    edges.push(near ? near.x : guess);
  }
  return edges;
}

function gridsOnPage(page, lines) {
  const headers = findHeaders(lines);
  const vlines = [];
  for (const b of page.boxes) {
    const w = b.x1 - b.x0, h = b.y1 - b.y0;
    if (h < 3) continue;
    if (w < 3) vlines.push({ x: (b.x0 + b.x1) / 2, y0: b.y0, y1: b.y1, len: h });
    else vlines.push({ x: b.x0, y0: b.y0, y1: b.y1, len: h }, { x: b.x1, y0: b.y0, y1: b.y1, len: h });
  }
  return headers.map(h => {
    const tall = vlines.filter(v => v.y1 > h.y && v.y0 < page.height);
    const edges = columnEdges(h, tall);
    const below = headers.filter(o => o.y > h.y + h.size && o.cols[0].x0 < edges[edges.length - 1] && o.cols[o.cols.length - 1].x1 > edges[0]);
    return { ...h, page, edges, vlines: tall, bottom: below.length ? Math.min(...below.map(o => o.y)) - h.size : page.height, x0: edges[0], x1: edges[edges.length - 1] };
  });
}

const DAYNUM = /^(\d{1,2})(?:st|nd|rd|th)?[.):]?$/i;

function readGrid(grid, words, ctx) {
  grid.ctx = ctx;
  const { edges } = grid;
  const n = edges.length - 1;
  const colOf = x => { for (let i = 0; i < n; i++) if (x >= edges[i] && x < edges[i + 1]) return i; return -1; };
  const slack = (edges[1] - edges[0]) * 0.1;
  const inside = words.filter(w => w.y > grid.y + grid.size * 0.4 && w.y < grid.bottom && w.x1 > grid.x0 - slack && w.x0 < grid.x1 + slack && !grid.words.includes(w));

  // Lines of numbers that could be the days of a week.
  const nums = [];
  for (const w of inside) {
    const pair = /^(\d{1,2})\/(\d{1,2})$/.exec(w.str);
    const m = pair && +pair[2] === +pair[1] + 7 ? pair : DAYNUM.exec(w.str);
    const col = colOf(mid(w));
    if (m && +m[1] >= 1 && +m[1] <= 31 && col >= 0) nums.push({ w, col, day: +m[1], double: !!pair });
  }
  const rows = [];
  for (const k of nums.sort((a, b) => a.w.y - b.w.y)) {
    const row = rows.find(r => Math.abs(r.y - k.w.y) < Math.max(3, k.w.size * 0.5));
    if (row) row.nums.push(k); else rows.push({ y: k.w.y, nums: [k] });
  }
  for (const r of rows) r.score = fit(r.nums, 1);
  const strong = rows.filter(r => r.score >= 3);
  if (!strong.length) return null;

  // Every grid has one right answer for its first day: the one where the
  // printed numbers fall on the right weekdays. The month title settles ties.
  const best = solveStart(strong, grid.first, ctx);
  if (!best) return null;
  let { start } = best;
  const base = strong[0];
  const pitch = strong.length > 1 ? median(strong.slice(1).map((r, i) => (r.y - strong[i].y) / Math.max(1, best.weeks[i + 1] - best.weeks[i]))) : 0;
  const weeks = new Map(strong.map((r, i) => [r, best.weeks[i]]));
  // Short first and last weeks, with only a day or two in them.
  for (const r of rows) {
    if (weeks.has(r) || !pitch) continue;
    const k = Math.round((r.y - base.y) / pitch);
    if (Math.abs((r.y - base.y) / pitch - k) > 0.3 || [...weeks.values()].includes(k)) continue;
    if (r.nums.every(u => parts(start + k * 7 + u.col).d === u.day)) weeks.set(r, k);
  }
  // The same when that week is much taller or shorter than the others.
  for (const step of [-1, 1]) {
    const edge = step < 0 ? strong[0] : strong[strong.length - 1], k = weeks.get(edge) + step;
    if (!pitch || [...weeks.values()].includes(k)) continue;
    const row = rows.filter(r => !weeks.has(r) && (r.y - edge.y) * step > pitch * 0.5 && (r.y - edge.y) * step < pitch * 3
      && r.nums.every(u => u.w.size > edge.nums[0].w.size * 0.9 && parts(start + k * 7 + u.col).d === u.day))
      .sort((x, y) => y.nums.length - x.nums.length || x.y - y.y)[0];
    if (row) weeks.set(row, k);
  }
  const used = [...weeks.entries()].sort((a, b) => a[0].y - b[0].y);

  const days = [];
  used.forEach(([row, k], i) => {
    const cells = new Map();
    for (const u of row.nums) if (parts(start + k * 7 + u.col).d === u.day && !cells.has(u.col)) cells.set(u.col, u);
    const next = used[i + 1]?.[0];
    days.push({ row, week: k, cells, top: row.y - base.nums[0].w.size * 1.1, bottom: next ? next.y - base.nums[0].w.size * 1.1 : Math.min(grid.bottom, row.y + (pitch || page_h(grid)) * 1.02) });
  });
  const tops = days[0].top;
  const last = days[days.length - 1];
  const taken = new Set([...grid.words, ...days.flatMap(d => [...d.cells.values()].map(u => u.w))]);
  const region = inside.filter(w => w.y > tops && w.y <= last.bottom);

  const events = [];
  if (grid.carried) {
    // A week that was cut by the page break: its text sits above the first row.
    const cut = inside.filter(w => w.y <= tops && !taken.has(w));
    cut.forEach(w => taken.add(w));
    events.push(...readWeek(grid, { week: days[0].week - 1, cells: new Map(), top: 0, bottom: tops }, cut, start, colOf));
  }
  for (const d of days) {
    const body = region.filter(w => w.y > d.top && w.y <= d.bottom && !taken.has(w));
    body.forEach(w => taken.add(w));
    events.push(...readWeek(grid, d, body, start, colOf));
  }
  return { events, taken, start: start + days[0].week * 7, end: start + last.week * 7 + n - 1, sure: best.sure };
}
const page_h = grid => (grid.page.height - grid.y) / 5;

// How many numbers in this row step up by one per column, allowing a new month.
function fit(nums, min) {
  let best = 0;
  for (const a of nums) {
    const cols = new Set();
    for (const b of nums) {
      const diff = b.col - a.col;
      if (diff >= 0 ? b.day === a.day + diff || (b.day <= 7 && a.day + diff - b.day >= 28 && a.day + diff - b.day <= 31) : false) cols.add(b.col);
    }
    best = Math.max(best, cols.size);
  }
  return best >= min ? best : 0;
}

function solveStart(rows, firstDow, ctx) {
  const { hint, today } = ctx;
  const centre = hint?.month != null ? toDay(hint.year ?? yearFor(hint.month, ctx.hints, today), hint.month, 15) : today;
  let best = null;
  const base = centre - (((parts(centre).dow - firstDow) % 7) + 7) % 7;
  const range = hint?.follow != null ? 6 : hint?.month != null && hint.year != null ? 5 : 80;
  for (let k = -range; k <= range; k++) {
    const start = base + k * 7;
    let hits = 0, total = 0, week = 0;
    const weeks = [];
    for (const r of rows) {
      // Usually the next week. Look a little ahead in case a week is missing.
      let pick = null;
      for (let j = week; j < week + (weeks.length ? 6 : 1); j++) {
        const h = r.nums.filter(u => parts(start + j * 7 + u.col).d === u.day).length;
        if (!pick || h > pick.h) pick = { j, h };
      }
      weeks.push(pick.j);
      hits += pick.h; total += new Set(r.nums.map(u => u.col)).size;
      week = pick.j + 1;
    }
    const skipped = weeks[weeks.length - 1] - (rows.length - 1);
    let score = hits / total - skipped * 0.05;
    if (hint?.month != null) {
      const mids = rows.flatMap((r, i) => r.nums.map(u => parts(start + weeks[i] * 7 + u.col)));
      const share = mids.filter(p => p.m === hint.month && (hint.year == null || p.y === hint.year)).length / mids.length;
      score += share * 0.5;
      const year = hint.year ?? yearFor(hint.month, ctx.hints, today);
      if (mids.some(p => p.m === hint.month && p.y === year)) score += 0.2;
    } else if (ctx.hints.school != null || ctx.hints.plain != null) {
      const p = parts(start + 14);
      if (yearFor(p.m, ctx.hints, today) === p.y) score += 0.2;
    }
    score -= Math.abs(start - (hint?.follow ?? centre)) / 7 * 0.0005;
    if (!best || score > best.score) best = { start, weeks, score, ratio: hits / total };
  }
  if (!best || best.ratio < 0.7) return null;
  return { ...best, sure: hint?.month != null || hint?.follow != null };
}

// One week of a grid -> events, including bars that run across several days.
function readWeek(grid, d, words, start, colOf) {
  const { edges, vlines, page } = grid;
  const n = edges.length - 1;
  const dayAt = c => start + d.week * 7 + c;
  const height = d.bottom - d.top;
  const ruled = i => vlines.some(v => Math.abs(v.x - edges[i]) < 2.5 && v.y1 > grid.y && v.y0 < grid.bottom);
  const lineAt = (i, y, size) => vlines.some(v => Math.abs(v.x - edges[i]) < 2.5 && v.y0 <= y - size * 0.3 && v.y1 >= y - size * 0.3);
  const bars = page.boxes.filter(b => b.fill && b.y1 - b.y0 > 4 && b.y1 - b.y0 < height * 0.6 && b.x1 - b.x0 > (edges[1] - edges[0]) * 1.35
    && b.x0 > grid.x0 - 5 && b.x1 < grid.x1 + 5 && b.y1 > d.top && b.y0 < d.bottom);

  const cells = Array.from({ length: n }, () => []);
  const wide = [];
  for (const line of toLines(words)) {
    for (const seg of segments(line, 0.8)) {
      // Split a run of text at column edges, unless a word crosses the edge.
      const bar = bars.filter(b => seg.x0 > b.x0 - 3 && seg.x1 < b.x1 + 3 && seg.y > b.y0 && seg.y - seg.size * 0.5 < b.y1)
        .sort((a, b) => (a.x1 - a.x0) * (a.y1 - a.y0) - (b.x1 - b.x0) * (b.y1 - b.y0))[0];
      let c0, c1;
      if (bar) {
        c0 = Math.max(0, colOf(bar.x0 + (edges[1] - edges[0]) * 0.3)); c1 = colOf(bar.x1 - (edges[1] - edges[0]) * 0.3);
        if (c1 < 0) c1 = n - 1;
      } else {
        const crosses = i => seg.words.some(w => w.x0 < edges[i] - w.size * 0.4 && w.x1 > edges[i] + w.size * 0.4);
        const open = i => i > 0 && i < n && ruled(i) && !lineAt(i, seg.y, seg.size);
        c0 = Math.max(0, colOf(seg.x0 + seg.size * 0.4)); c1 = colOf(seg.x1 - seg.size * 0.4);
        if (c1 < 0) c1 = n - 1;
        let joined = c1 > c0;
        for (let i = c0 + 1; i <= c1; i++) if (!crosses(i) && !open(i)) joined = false;
        if (joined || c0 === c1) {
          // A merged cell has no line where the others do.
          if (open(c0) || open(c1 + 1)) { while (open(c0)) c0--; while (open(c1 + 1)) c1++; }
        } else {
          for (const w of seg.words) { const c = colOf(mid(w)); if (c >= 0) cells[c].push(w); }
          continue;
        }
      }
      if (c1 > c0) wide.push({ c0, c1, words: seg.words, y: seg.y, size: seg.size });
      else cells[c0].push(...seg.words);
    }
  }

  const events = [];
  const joinedWide = [];
  for (const w of wide) {
    const up = joinedWide.find(o => o.c0 === w.c0 && o.c1 === w.c1 && w.y - o.y < w.size * 1.6);
    if (up) { up.text += ` ${textOf(w.words)}`; up.y = w.y; } else joinedWide.push({ ...w, text: textOf(w.words) });
  }
  for (const w of joinedWide) push(events, dayAt(w.c0), dayAt(w.c1), w.text);

  for (let c = 0; c < n; c++) {
    if (!cells[c].length) continue;
    const u = d.cells.get(c);
    const inner = edges[c + 1] - edges[c];
    for (const text of cellTexts(cells[c], edges[c], inner, u)) {
      const range = rangeIn(text, dayAt(c), grid.ctx);
      if (range) push(events, range.start, range.last, range.text);
      else push(events, dayAt(c), null, text, u?.double ? 'Two days share this box. Check the date.' : null);
    }
  }
  return events;
}

const MONTH_ONLY = new RegExp(`^${MON}\\.?,?(?:\\s*(?:20)?\\d{2})?$`, 'i');

// Text that never stands for an event: "Wk 12", a lone "Sat".
const NOISE = new RegExp(`^(?:w(?:ee)?k\\.?\\s*#?\\w?\\d{1,2}|${DAYNAME}\\.?)$`, 'i');
const TIME_START = /^(?:\d{3,4}|\d{1,2}:\d{2}|TBD)(?:\s?[-–/]\s?(?:\d{3,4}|\d{1,2}:\d{2}|UTC))?\s?(?::|\b)/;
// "0700:", "S:", "SLP:" open an item, and the lines right under it belong to it.
const OPENS_ITEM = s => TIME_START.test(s) || /^[A-Z]{1,4}:/.test(s);
const DAY_RANGE = new RegExp(`^(${DAYNAME})\\s*[-–]\\s*(${DAYNAME})$`, 'i');

// The separate events in one day's box. A new line is a new event unless the
// line above ran out of room or clearly carries on.
function cellTexts(words, left, width, u) {
  let lines = toLines(words).map(l => ({ ...l, text: textOf(l.words) }));
  const out = [];
  // What is printed next to the day number: "May 1", or "18: B  Early Release"
  // where the letter says which classes meet that day.
  if (u && lines[0] && Math.abs(lines[0].y - u.w.y) < u.w.size * 0.5) {
    const beside = lines[0].text.replace(new RegExp(`^${MON}\\b\\.?`, 'i'), '').trim().replace(/^[A-Z](?=\s|$)/, '').trim();
    if (u.labelled) { lines.shift(); if (beside) out.push(beside); }
    else if (beside) lines[0].text = beside;
    else lines.shift();
  }
  lines = lines.filter(l => l.text);
  const typical = median(lines.map(l => l.size));
  let prev = null, opened = false;
  const margin = lines.length ? Math.max(1, Math.min(...lines.map(l => l.x0 - left), width * 0.15)) : 0;
  const bulleted = lines.some(l => BULLET.test(l.text) && !/\*$/.test(l.text));
  for (const l of lines) {
    if (NOISE.test(l.text)) { prev = null; continue; }
    const step = prev ? l.y - prev.y : 0;
    const big = prev ? Math.max(prev.size, l.size) : 0;
    const room = prev ? width - margin * 2 - (prev.x1 - prev.x0) : 0;
    const need = l.words[0].x1 - l.words[0].x0 + l.size * 0.25;
    const far = step > big * 1.9;
    const tight = step < big * 1.4;
    const headline = prev && (prev.size > typical * 1.25 || (u?.labelled && prev.size > u.w.size * 1.05)) && Math.abs(prev.size - l.size) < l.size * 0.12;
    const starts = BULLET.test(l.text) || (TIME_START.test(l.text) && (hasWords(l.text) || /:$/.test(l.text))) || (!/:$/.test(prev?.text || '') && /^\w[\w ]*:/.test(l.text));
    const ended = prev && (/^late start\b/i.test(prev.text) || DAY_RANGE.test(prev.text));
    const alike = prev && Math.abs(prev.size - l.size) < big * 0.12;
    const carriesOn = prev && !far && !starts && !ended && (
      bulleted || (room < need && (alike || (tight && l.size < prev.size)) && !(/\d$/.test(prev.text) && /^[A-Z]/.test(l.text))) || /^(?:[a-z(&@+/–—-]|(?:Day|Week|Weekend|Break)\b)/.test(l.text) || /[-–—/&,(:@]$/.test(prev.text)
      || /\b(?:and|of|the|for|at|to|with|in|on)$/i.test(prev.text) || !hasWords(l.text) || DAY_RANGE.test(l.text)
      || /^no school$/i.test(l.text) || (tight && opened) || (tight && headline)
      || (prev.text.match(/\(/g) || []).length > (prev.text.match(/\)/g) || []).length);
    if (carriesOn) {
      const last = out[out.length - 1];
      const glue = /[a-z]-$/i.test(last) && /^[a-z]/.test(l.text) ? '' : /^no school$/i.test(l.text) && !/[:–—-]$/.test(last) ? ' - ' : ' ';
      out[out.length - 1] = last + glue + l.text;
    } else { out.push(l.text); opened = OPENS_ITEM(l.text); }
    prev = l;
  }
  return out;
}

// Dates written inside a day's box: "JLAB (11/1-11/20)", "AP Testing 4-15 May",
// "SBA Math 18-21", "JCLC Sun-Thur". They count only when they start close by.
function rangeIn(text, day, ctx) {
  const near = d => Math.abs(d - day) <= 10;
  const f = findDates(text, ctx.hints, ctx.today).find(x => x.last && near(x.start) && x.last - x.start < 40);
  const cut = (at, end) => `${text.slice(0, at).replace(/\(\s*$/, '')} ${text.slice(end).replace(/^\s*\)/, '')}`;
  if (f) return { start: f.start, last: f.last, text: cut(f.at, f.end) };
  let m = /(?<![\d/:.-])\(?(\d{1,2})\s?[-–]\s?(\d{1,2})\)?$/.exec(text);
  if (m) {
    const { y, m: mon } = parts(day);
    const start = realDay(y, mon, +m[1]), last = realDay(y, mon, +m[2]);
    if (start != null && last > start && start >= day && near(start)) return { start, last, text: text.slice(0, m.index) };
  }
  m = new RegExp(`\\s(${DAYNAME})\\s*[-–]\\s*(${DAYNAME})$`, 'i').exec(text);
  if (m) {
    const [a] = weekdays(m[1]), [b] = weekdays(m[2]);
    const start = day + (a - parts(day).dow + 7) % 7;
    if (b !== a && start - day < 3) return { start, last: start + (b - a + 7) % 7, text: text.slice(0, m.index) };
  }
  return null;
}

function push(events, start, last, text, check) {
  const title = cleanTitle(text);
  if (!hasWords(title) || MONTH_ONLY.test(title) || (NOISE.test(title) && title !== 'SAT')) return;
  events.push({ start, last: last && last > start ? last : null, title, check: check || null });
}

// ─── Month tables without weekday names ─────────────────────────────────────
// A table with seven equal columns and a day number at the top of each box.
// The lines of the table say where the boxes are, and the month title and the
// numbers together say which day the first one is.
function readRuledMonth(page, words, title, ctx) {
  const xs = [], ys = [];
  const add = (list, at, from, to) => {
    let e = list.find(o => Math.abs(o.at - at) < 2.5);
    if (!e) list.push(e = { at, spans: [] });
    e.spans.push([from, to]);
  };
  for (const b of page.boxes) {
    const w = b.x1 - b.x0, h = b.y1 - b.y0;
    if (h >= 3) for (const x of w < 3 ? [(b.x0 + b.x1) / 2] : [b.x0, b.x1]) add(xs, x, b.y0, b.y1);
    if (w >= 20) for (const y of h < 3 ? [(b.y0 + b.y1) / 2] : [b.y0, b.y1]) add(ys, y, b.x0, b.x1);
  }
  const covered = (spans, lo = -Infinity, hi = Infinity) => {
    let sum = 0, end = lo;
    for (const [a, b] of [...spans].sort((p, q) => p[0] - q[0])) { if (Math.min(b, hi) > end) { sum += Math.min(b, hi) - Math.max(a, end); end = Math.min(b, hi); } }
    return sum;
  };
  const longest = Math.max(0, ...xs.map(x => covered(x.spans)));
  const cols = xs.filter(x => covered(x.spans) > longest * 0.6).map(x => x.at).sort((a, b) => a - b);
  if (longest < page.height * 0.2 || cols.length !== 8) return null;
  const widths = cols.slice(1).map((x, i) => x - cols[i]);
  if (Math.max(...widths) > Math.min(...widths) * 2) return null;
  const x0 = cols[0], x1 = cols[7];
  const rules = ys.filter(y => covered(y.spans, x0, x1) > (x1 - x0) * 0.9).map(y => y.at).sort((a, b) => a - b);

  const rows = [];
  for (let r = 0; r + 1 < rules.length; r++) {
    const [top, bottom] = [rules[r], rules[r + 1]];
    if (bottom - top < 12) continue;
    const cells = cols.slice(0, 7).map((x, c) => {
      const inCell = words.filter(w => mid(w) >= x && mid(w) < cols[c + 1] && w.y - w.size * 0.3 > top && w.y - w.size * 0.3 <= bottom);
      const first = toLines(inCell)[0];
      const m = first && first.y - top < first.size * 2 && /^(?:(\d{1,2})\/)?(\d{1,2})[:.]?$/.exec(first.words[0].str);
      const label = m && +m[2] >= 1 && +m[2] <= 31 ? { w: first.words[0], col: c, day: +m[2], month: m[1] ? m[1] - 1 : null, labelled: true } : null;
      return { words: inCell, label };
    });
    rows.push({ top, bottom, cells });
  }
  while (rows.length && !rows[0].cells.some(c => c.label)) rows.shift();
  const labels = rows.flatMap((r, k) => r.cells.filter(c => c.label).map(c => ({ ...c.label, at: k * 7 + c.label.col })));
  if (labels.length < 10) return null;

  const month = title?.month ?? null;
  const centre = month != null ? toDay(title.year, month, 1) : ctx.follow ?? ctx.today;
  const reach = month != null || ctx.follow != null ? 45 : 400;
  let best = null;
  for (let start = centre - reach; start <= centre + reach; start++) {
    const hits = labels.filter((l) => { const p = parts(start + l.at); return p.d === l.day && (l.month == null || l.month === p.m); }).length;
    // The week starts on Sunday or Monday unless the numbers insist otherwise.
    const score = hits / labels.length - (parts(start).dow > 1 ? 0.15 : 0) - Math.abs(start - centre) * 0.0001;
    if (!best || score > best.score) best = { start, score, ratio: hits / labels.length };
  }
  if (best.ratio < 0.85) return null;

  const events = [];
  const check = month == null && ctx.follow == null ? 'No month name found. Check the date.' : null;
  rows.forEach((row, k) => {
    const day0 = best.start + k * 7;
    const shades = row.cells.map((_, c) => shadeOf(page, cols[c], row.top, cols[c + 1], row.bottom));
    let open = null; // "<<<Summer" waiting for its "Break>>>"
    row.cells.forEach((cell, c) => {
      const rest = cell.words.filter(w => w !== cell.label?.w);
      if (!rest.length) return;
      for (const text of cellTexts(rest, cols[c], cols[c + 1] - cols[c], cell.label)) {
        const day = day0 + c;
        if (/^<{2,}/.test(text) && !/>{2,}/.test(text)) { open = { day, text }; continue; }
        if (open && />{2,}$/.test(text)) { push(events, open.day, day, `${open.text} ${text}`, 'Runs over several days. Check the first and last day.'); open = null; continue; }
        const range = rangeIn(text, day, ctx);
        if (range) { push(events, range.start, range.last, range.text, check); continue; }
        // "Spring Break" printed once in a week that is shaded all the way across.
        if (/\b(?:break|weekend)\b/i.test(text) && shades[c]) {
          let a = c, b = c;
          while (a > 0 && shades[a - 1] === shades[c]) a--;
          while (b < 6 && shades[b + 1] === shades[c]) b++;
          push(events, day0 + a, day0 + b, text, check);
        } else push(events, day, null, text, check);
      }
    });
    if (open) push(events, open.day, null, open.text, check);
  });
  const taken = new Set(rows.flatMap(r => r.cells.flatMap(c => c.words)));
  return { events, taken, start: best.start, end: best.start + rows.length * 7 - 1 };
}

// The background color of a box, or null when it is white or not filled.
function shadeOf(page, x0, y0, x1, y1) {
  let color = null;
  for (const b of page.boxes) {
    if (!b.fill || !b.color || b.x1 - b.x0 < 3 || b.y1 - b.y0 < 3) continue;
    if (b.x0 < x0 + (x1 - x0) * 0.1 && b.x1 > x1 - (x1 - x0) * 0.1 && b.y0 < y0 + (y1 - y0) * 0.15 && b.y1 > y1 - (y1 - y0) * 0.15) color = b.color;
  }
  return color && Math.min(...color) < 0.97 ? color.map(v => v.toFixed(2)).join() : null;
}

// ─── Lists and tables ───────────────────────────────────────────────────────
const NOT_EVENTS = /\b(?:as of|updated|revised|revision|dated|printed|version|page \d|prepared by|effective)\b/i;
const HEADINGS = /^(?:date|day|event|activity|time|location|uniform|notes?|title|description|remarks|poc|who|what|when|where)s?$/i;

function readList(lines, ctx) {
  const { hints, today } = ctx;
  const events = [];
  let month = ctx.month ?? null; // from a heading like "April 2026"
  let cur = null, loose = null;
  for (const line of lines) {
    // Two lists side by side: handle each half as its own line.
    const segs = segments(line);
    const starts = segs.map(s => { const f = findDates(s.text, hints, today)[0]; return !!f && f.at <= 2; });
    const cut = starts.filter(Boolean).length > 1 && !rangeColumns(segs, starts);
    const pieces = [];
    segs.forEach((s, i) => { if (!pieces.length || (cut && starts[i])) pieces.push([s]); else pieces[pieces.length - 1].push(s); });

    for (const piece of pieces) {
      const text = piece.map(s => s.text).join('  ').trim();
      const head = new RegExp(`^(${MON})\\.?,?\\s*(20\\d{2})?$`, 'i').exec(text);
      if (head) {
        const m = monthOf(head[1]);
        month = { m, y: head[2] ? +head[2] : yearFor(m, hints, today) };
        cur = null;
        continue;
      }
      if (NOT_EVENTS.test(text)) { cur = null; continue; }

      const dates = findDates(text, hints, today);
      let hit = dates[0], rest = null;
      if (hit) {
        // Start and end dates in two columns.
        const second = dates[1];
        if (second && second.start >= hit.start && !hit.last && !/[a-z]/i.test(text.slice(hit.end, second.at).replace(/\b(?:to|thru|through|and|[a-z]{3,9}day)\b/gi, ''))) {
          rest = joinCols(text.slice(0, hit.at), text.slice(second.end));
          hit = { ...hit, last: second.start > hit.start ? second.start : null };
        } else rest = joinCols(text.slice(0, hit.at), text.slice(hit.end));
      } else if (month) {
        // "4  Harvest Parade" or "Sat 15-17: Nationals" under a month heading.
        const m = new RegExp(`^(?:${DAYNAME}\\b\\.?,?\\s*)?(\\d{1,2})${ORD}(?:\\s*[-–]\\s*(\\d{1,2})${ORD})?(?=$|[\\s:.)–-])(?:[:.)\\s–-]*${DAYNAME}\\b\\.?)?`, 'i').exec(text);
        const s = m && realDay(month.y, month.m, +m[1]);
        if (s != null && m) {
          const e = m[2] ? realDay(month.y, month.m, +m[2]) : null;
          hit = { start: s, last: e };
          rest = text.slice(m[0].length);
        }
      }

      if (hit) {
        const tidy = tidyCols(rest, hit.start);
        const x = titleX(piece, tidy);
        cur = { start: hit.start, last: hit.last, text: tidy, y: line.y, x, size: line.size, x1: piece[piece.length - 1].x1, ev: null };
        let title = cleanTitle(cur.text);
        // The first half of a title that is centered next to its date.
        if (!hasWords(title) && loose && line.y - loose.y < line.size * 1.6) { title = cleanTitle(loose.text); cur.x = loose.x; }
        loose = null;
        if (hasWords(title) && !isProse(title)) { cur.ev = { start: cur.start, last: cur.last && cur.last > cur.start ? cur.last : null, title, check: null }; events.push(cur.ev); }
        continue;
      }
      // No date: more of the event above, or another event on the same day.
      if (!cur || line.y - cur.y > line.size * 2.2 || HEADINGS.test(text)) {
        cur = null;
        loose = { text, y: line.y, x: piece[0].x0 };
        continue;
      }
      const x = piece[0].x0;
      if (cur.ev && Math.abs(x - cur.x) > line.size && !BULLET.test(text)) { if (x < cur.x - line.size) cur = null; continue; }
      if (cur.ev && !BULLET.test(text) && line.y - cur.y < line.size * 1.5) cur.ev.title = cleanTitle(`${cur.ev.title} ${text}`);
      else {
        const title = cleanTitle(tidyCols(text));
        if (hasWords(title) && !isProse(title)) { cur.ev = { start: cur.start, last: cur.last && cur.last > cur.start ? cur.last : null, title, check: null }; cur.x = x; events.push(cur.ev); }
      }
      cur.y = line.y;
    }
  }
  return events;
}
// Tables with lines between the rows. Reading box by box keeps wrapped and
// centered text together. Uses up the words it understands.
function readTable(page, words, ctx) {
  const rules = [];
  for (const b of page.boxes) {
    if (b.x1 - b.x0 < 20) continue;
    for (const y of b.y1 - b.y0 < 3 ? [(b.y0 + b.y1) / 2] : [b.y0, b.y1]) {
      const near = rules.find(r => Math.abs(r.y - y) < 2.5);
      if (near) { near.x0 = Math.min(near.x0, b.x0); near.x1 = Math.max(near.x1, b.x1); } else rules.push({ y, x0: b.x0, x1: b.x1 });
    }
  }
  const wide = rules.filter(r => r.x1 - r.x0 > page.width * 0.3).sort((a, b) => a.y - b.y);
  const events = [], used = new Set();
  for (let i = 0; i + 1 < wide.length; i++) {
    const top = wide[i], bottom = wide[i + 1];
    const row = words.filter(w => w.y - w.size * 0.3 > top.y && w.y - w.size * 0.3 < bottom.y && w.x0 > top.x0 - 3 && w.x1 < top.x1 + 3);
    if (toLines(row).length < 2) continue; // one line reads fine as plain text
    const edges = [...new Set(page.boxes.filter(b => b.y1 - b.y0 > 5 && b.y0 < bottom.y - 3 && b.y1 > top.y + 3)
      .flatMap(b => (b.x1 - b.x0 < 3 ? [Math.round((b.x0 + b.x1) / 2)] : [Math.round(b.x0), Math.round(b.x1)])))].sort((a, b) => a - b)
      .filter((x, k, all) => !k || x - all[k - 1] > 3);
    if (edges.length < 3) continue;
    const cols = [];
    for (let k = 0; k + 1 < edges.length; k++) {
      const inCol = row.filter(w => mid(w) >= edges[k] && mid(w) < edges[k + 1]);
      if (inCol.length) cols.push({ texts: cellTexts(inCol, edges[k], edges[k + 1] - edges[k]), all: textOf(toLines(inCol).flatMap(l => l.words)) });
    }
    const dated = cols.map(c => ({ c, f: findDates(c.all, ctx.hints, ctx.today)[0] })).filter(x => x.f && x.f.at <= 2 && x.f.end >= x.c.all.length - 12);
    if (!dated.length) continue;
    const { f } = dated[0];
    const last = f.last ?? (dated[1] && dated[1].f.start > f.start ? dated[1].f.start : null);
    const others = cols.filter(c => !dated.some(x => x.c === c) && !weekdays(c.all).length && hasWords(c.all));
    if (!others.length) continue;
    row.forEach(w => used.add(w));
    const main = others[0];
    const extra = others.slice(1).map(c => c.all).join(', ');
    for (const t of main.texts) push(events, f.start, last, main.texts.length === 1 && extra ? `${t}, ${extra}` : t);
  }
  return { events, used };
}

// "Start | End | Event" tables have two dates on one line that belong together.
const rangeColumns = (segs, starts) => {
  const first = starts.indexOf(true);
  return starts[first + 1] && !hasWords(segs[first].text.replace(new RegExp(`${MON}|${DAYNAME}`, 'gi'), ''));
};
const isProse = t => t.split(' ').length > 22;
const joinCols = (a, b) => `${a.replace(/[(\s]+$/, '')}  ${b.replace(/^[)\s]+/, '')}`;
// "Sat  Harvest Parade  0800" -> "Harvest Parade, 0800"
function tidyCols(s, day) {
  return s.split(/\s{2,}/).map((x) => {
    const m = new RegExp(`^(${DAYNAME})\\b[.,:]?\\s*`, 'i').exec(x.trim());
    return m && (m[0].length === x.trim().length || (day != null && weekdays(m[1])[0] === parts(day).dow)) ? x.trim().slice(m[0].length) : x;
  }).map(cleanTitle).filter(Boolean).join(', ');
}
function titleX(piece, rest) {
  const first = (rest || '').trim().split(/\s+/)[0];
  const w = first && piece.flatMap(s => s.words).find(q => q.str.replace(/\W/g, '') === first.replace(/\W/g, ''));
  return w ? w.x0 : piece[piece.length - 1].x0;
}

// ─── Everything together ────────────────────────────────────────────────────
export function findEvents({ pages }, { today = new Date(), fileName = '' } = {}) {
  const now = toDay(today.getFullYear(), today.getMonth(), today.getDate());
  const allText = pages.flatMap(p => toLines(p.words).map(l => textOf(l.words))).join('\n');
  const hints = yearHints(`${fileName.replace(/[_.]/g, ' ')}\n${allText}`);
  const found = [];
  const homes = new Set(); // days printed on the page of their own month
  let follow = null, previous = null;

  for (const page of pages) {
    const lines = toLines(page.words);
    let grids = gridsOnPage(page, lines);
    // A long grid can run on to the next page without repeating the weekday names.
    if (previous) grids = [carryOver(previous, page, grids), ...grids];
    previous = null;
    const taken = new Set();
    for (const grid of grids) {
      const hint = titleFor(grid, grids, lines, hints, now) || (follow != null ? { follow } : null);
      const ctx = { hint: hint?.month != null ? hint : follow != null ? { follow } : null, hints, today: follow ?? now };
      const res = readGrid(grid, page.words, ctx);
      if (!res) continue;
      res.taken.forEach(w => taken.add(w));
      follow = res.end + 1;
      previous = grid;
      for (const e of res.events) found.push({ ...e, check: e.check || (res.sure ? null : 'No month name found. Check the date.') });
    }
    if (!taken.size) {
      const title = titleFor({ y: page.height, x0: 0, x1: page.width, size: 1 }, [], lines.filter(l => l.y < page.height * 0.35), hints, now);
      const res = readRuledMonth(page, page.words, title, { hints, today: now, follow });
      if (res) {
        res.taken.forEach(w => taken.add(w));
        follow = res.end + 1;
        const home = title ? title.year * 12 + title.month : null;
        for (let d = res.start; d <= res.end; d++) { const p = parts(d); if (home === p.y * 12 + p.m) homes.add(d); }
        for (const e of res.events) found.push({ ...e, home });
      }
    }
    const table = readTable(page, page.words.filter(w => !taken.has(w)), { hints, today: now });
    found.push(...table.events);
    const rest = toLines(page.words.filter(w => !taken.has(w) && !table.used.has(w)));
    found.push(...readList(rest, { hints, today: now }));
  }
  // The last days of March are often printed again on the April page. The page
  // of the month itself has the say.
  return finish(found.filter((e) => {
    const p = parts(e.start), own = p.y * 12 + p.m;
    return e.home == null || e.home === own || !homes.has(e.start);
  }));
}

function carryOver(grid, page, others) {
  const g = gridsOnPage(page, [{ y: -grid.size, size: grid.size, words: grid.cols }])[0];
  const bottom = Math.min(page.height, ...others.map(o => o.y - o.size));
  return { ...(g || grid), page, y: -grid.size, bottom, words: [], carried: true };
}

// The month name printed above a grid.
function titleFor(grid, grids, lines, hints, today) {
  if (grid.carried) return null;
  const alone = grids.filter(g => Math.abs(g.y - grid.y) < grid.size * 3).length === 1;
  const above = lines.filter(l => l.y < grid.y - 1).reverse();
  const floor = Math.max(0, ...grids.filter(g => g.y < grid.y - grid.size && g.x0 < grid.x1 && g.x1 > grid.x0).map(g => g.y));
  const re = new RegExp(`\\b(${MON})\\b\\.?,?\\s*(?:'?(20\\d{2}|\\d{2})\\b)?`, 'gi');
  for (const l of above) {
    if (l.y <= floor) break;
    const words = l.words.filter(w => alone || (mid(w) > grid.x0 - 5 && mid(w) < grid.x1 + 5));
    const text = textOf(words);
    if (NOT_EVENTS.test(text)) continue;
    const all = [...text.matchAll(re)].filter(m => text.length < 60 && !(m[1].toLowerCase() === 'may' && m[1] === 'may'));
    if (!all.length) continue;
    const month = monthOf(all[0][1]);
    const y = all.map(m => m[2]).find(Boolean) || (/\b(20\d{2})\b/.exec(text) || [])[1];
    // "April - June 2026" above one long grid names where it starts.
    return { month, year: y ? fullYear(+y) : yearFor(month, hints, today) };
  }
  return null;
}

const key = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// Drops repeats and turns "Spring Break" on five days in a row into one event.
function finish(list) {
  const out = [];
  const seen = new Map();
  const sorted = list.map((e, i) => ({ ...e, i })).sort((a, b) => a.start - b.start || a.i - b.i);
  for (const e of sorted) {
    const same = seen.get(key(e.title)) || [];
    const last = e.last ?? e.start;
    const join = same.find(o => {
      const end = o.last ?? o.start;
      if (e.start <= end) return true;
      if (e.start === end + 1) return true;
      // Friday to Monday counts as in a row for breaks.
      return parts(end).dow === 5 && e.start === end + 3 && /\bbreak\b|testing|\bjclc\b/i.test(e.title);
    });
    if (join) {
      if (last > (join.last ?? join.start)) join.last = last;
      join.check = join.check || e.check;
    } else {
      out.push(e);
      seen.set(key(e.title), [...same, e]);
    }
  }
  return out.map(({ start, last, title, check }) => ({
    date: toIso(start), ...(last ? { endDate: toIso(last) } : {}), title, category: guessCategory(title), ...(check ? { check } : {}),
  }));
}
