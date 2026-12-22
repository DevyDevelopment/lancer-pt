// Reads the text of a PDF, with where each word sits on the page, in plain
// JavaScript. It runs the same on the phone and on the web, needs no native
// code, and nothing leaves the device. It is not a full PDF reader: it skips
// pictures, so a scanned page comes back with no words (see hasImage).
//
// readPdf(bytes) -> { pages: [{ width, height, words, boxes, hasImage }] }
//   words: { str, x0, x1, y, size }     y is the baseline, growing down the page
//   boxes: { x0, y0, x1, y1, fill, color }  table lines (very thin) and filled
//          areas, with the fill color as [r, g, b] from 0 to 1
import { Inflate } from 'fflate';

export class PdfError extends Error {
  constructor(code, message) { super(message); this.name = 'PdfError'; this.code = code; }
}

// ─── Objects ────────────────────────────────────────────────────────────────
class Name { constructor(name) { this.name = name; } }
class Ref { constructor(num) { this.num = num; } }
class Str { constructor(s) { this.s = s; } }          // one char per byte
class Op { constructor(op) { this.op = op; } }
class Stream { constructor(dict, bytes) { this.dict = dict; this.bytes = bytes; } }
const EOF = new Op('');

const isSpace = c => c === 32 || c === 10 || c === 13 || c === 9 || c === 12 || c === 0;
const isDelim = c => c === 40 || c === 41 || c === 60 || c === 62 || c === 91 || c === 93 || c === 123 || c === 125 || c === 47 || c === 37;
const isDigit = c => c >= 48 && c <= 57;
const hexVal = c => (c >= 48 && c <= 57 ? c - 48 : c >= 65 && c <= 70 ? c - 55 : c >= 97 && c <= 102 ? c - 87 : -1);

class Lexer {
  constructor(buf, pos = 0, end = buf.length) { this.b = buf; this.p = pos; this.end = end; }

  skip() {
    const { b, end } = this;
    while (this.p < end) {
      const c = b[this.p];
      if (isSpace(c)) this.p++;
      else if (c === 37) while (this.p < end && b[this.p] !== 10 && b[this.p] !== 13) this.p++;
      else break;
    }
  }

  // The next value or operator. Refs ("12 0 R") are joined up when refs is true.
  next(refs = true, depth = 0) {
    this.skip();
    const { b, end } = this;
    if (this.p >= end || depth > 60) { this.p = depth > 60 ? end : this.p; return EOF; }
    const c = b[this.p];
    if (c === 47) return this.name();
    if (c === 40) return this.literal();
    if (c === 60) {
      if (b[this.p + 1] !== 60) return this.hex();
      this.p += 2;
      const dict = Object.create(null);
      for (;;) {
        const k = this.next(refs, depth + 1);
        if (k === EOF || (k instanceof Op && k.op === '>>')) break;
        if (!(k instanceof Name)) continue;
        const v = this.next(refs, depth + 1);
        if (v === EOF || (v instanceof Op && v.op === '>>')) break;
        dict[k.name] = v;
      }
      return dict;
    }
    if (c === 91) {
      this.p++;
      const arr = [];
      for (;;) {
        const v = this.next(refs, depth + 1);
        if (v === EOF || (v instanceof Op && v.op === ']')) break;
        arr.push(v);
      }
      return arr;
    }
    if (c === 93) { this.p++; return new Op(']'); }
    if (c === 62) { this.p += b[this.p + 1] === 62 ? 2 : 1; return new Op('>>'); }
    if (c === 41 || c === 123 || c === 125) { this.p++; return new Op(String.fromCharCode(c)); }
    if (isDigit(c) || c === 43 || c === 45 || c === 46) {
      const start = this.p++;
      while (this.p < end && (isDigit(b[this.p]) || b[this.p] === 46 || b[this.p] === 45)) this.p++;
      const n = parseFloat(ascii(b, start, this.p)) || 0;
      if (refs && isDigit(c)) {
        const save = this.p;
        this.skip();
        const g = this.p;
        while (this.p < end && isDigit(b[this.p])) this.p++;
        if (this.p > g) {
          this.skip();
          if (b[this.p] === 82 && (this.p + 1 >= end || isSpace(b[this.p + 1]) || isDelim(b[this.p + 1]))) {
            this.p++;
            return new Ref(n);
          }
        }
        this.p = save;
      }
      return n;
    }
    const start = this.p;
    while (this.p < end && !isSpace(b[this.p]) && !isDelim(b[this.p])) this.p++;
    const word = ascii(b, start, this.p);
    if (word === 'true') return true;
    if (word === 'false') return false;
    if (word === 'null') return null;
    return new Op(word);
  }

  name() {
    const { b, end } = this;
    let s = '';
    this.p++;
    while (this.p < end && !isSpace(b[this.p]) && !isDelim(b[this.p])) {
      if (b[this.p] === 35 && hexVal(b[this.p + 1]) >= 0 && hexVal(b[this.p + 2]) >= 0) {
        s += String.fromCharCode(hexVal(b[this.p + 1]) * 16 + hexVal(b[this.p + 2]));
        this.p += 3;
      } else s += String.fromCharCode(b[this.p++]);
    }
    return new Name(s);
  }

  literal() {
    const { b, end } = this;
    const out = [];
    let nest = 1;
    this.p++;
    while (this.p < end) {
      let c = b[this.p++];
      if (c === 40) nest++;
      else if (c === 41 && --nest === 0) break;
      else if (c === 92) {
        c = b[this.p++];
        if (c === 110) c = 10;
        else if (c === 114) c = 13;
        else if (c === 116) c = 9;
        else if (c === 98) c = 8;
        else if (c === 102) c = 12;
        else if (c === 13) { if (b[this.p] === 10) this.p++; continue; }
        else if (c === 10) continue;
        else if (c >= 48 && c <= 55) {
          let n = c - 48;
          for (let i = 0; i < 2 && b[this.p] >= 48 && b[this.p] <= 55; i++) n = n * 8 + b[this.p++] - 48;
          c = n & 255;
        }
      }
      out.push(String.fromCharCode(c));
    }
    return new Str(out.join(''));
  }

  hex() {
    const { b, end } = this;
    const out = [];
    let hi = -1;
    this.p++;
    while (this.p < end) {
      const c = b[this.p++];
      if (c === 62) break;
      const v = hexVal(c);
      if (v < 0) continue;
      if (hi < 0) hi = v;
      else { out.push(String.fromCharCode(hi * 16 + v)); hi = -1; }
    }
    if (hi >= 0) out.push(String.fromCharCode(hi * 16));
    return new Str(out.join(''));
  }
}

function ascii(b, from, to) {
  let s = '';
  for (let i = from; i < to; i++) s += String.fromCharCode(b[i]);
  return s;
}

function find(b, text, from, to = b.length) {
  const first = text.charCodeAt(0);
  const last = to - text.length;
  outer: for (let i = from; i <= last; i++) {
    if (b[i] !== first) continue;
    for (let j = 1; j < text.length; j++) if (b[i + j] !== text.charCodeAt(j)) continue outer;
    return i;
  }
  return -1;
}

// ─── File ───────────────────────────────────────────────────────────────────
// Objects are found by walking the file instead of trusting its index, which
// also copes with slightly broken files. Later copies of an object win, which
// is how saved edits to a PDF work.
class PdfFile {
  constructor(bytes) {
    this.b = bytes;
    this.objs = new Map();
    this.trailers = [];
    this.scan();
  }

  scan() {
    const { b } = this;
    let p = 0;
    while (p < b.length) {
      const c = b[p];
      if (isDigit(c) && (p === 0 || !isDigit(b[p - 1]))) {
        const head = this.objHeader(p);
        if (head) { p = this.readObj(head.num, head.body); continue; }
      } else if (c === 116 && ascii(b, p, p + 7) === 'trailer') {
        const lx = new Lexer(b, p + 7);
        const d = lx.next();
        if (isDict(d)) this.trailers.push(d);
        p = Math.max(lx.p, p + 7);
        continue;
      }
      p++;
    }
  }

  objHeader(p) {
    const { b } = this;
    let i = p;
    while (isDigit(b[i])) i++;
    if (i - p > 10 || !isSpace(b[i])) return null;
    const numEnd = i;
    while (isSpace(b[i])) i++;
    const g = i;
    while (isDigit(b[i])) i++;
    if (i === g || i - g > 5 || !isSpace(b[i])) return null;
    while (isSpace(b[i])) i++;
    if (b[i] !== 111 || b[i + 1] !== 98 || b[i + 2] !== 106) return null;
    return { num: parseInt(ascii(b, p, numEnd), 10), body: i + 3 };
  }

  readObj(num, body) {
    const { b } = this;
    const lx = new Lexer(b, body);
    const value = lx.next();
    let end = lx.p;
    if (isDict(value)) {
      lx.skip();
      if (ascii(b, lx.p, lx.p + 6) === 'stream') {
        let s = lx.p + 6;
        if (b[s] === 13) s++;
        if (b[s] === 10) s++;
        const len = this.get(value.Length);
        let e = -1;
        if (typeof len === 'number' && s + len <= b.length) {
          const q = find(b, 'endstream', s + len, Math.min(b.length, s + len + 20));
          if (q >= 0) { e = s + len; end = q + 9; }
        }
        if (e < 0) {
          const q = find(b, 'endstream', s);
          e = q < 0 ? b.length : q;
          end = q < 0 ? b.length : q + 9;
        }
        const stream = new Stream(value, b.subarray(s, e));
        this.objs.set(num, stream);
        const type = value.Type instanceof Name ? value.Type.name : '';
        if (type === 'XRef') this.trailers.push(value);
        else if (type === 'ObjStm') this.unpack(stream);
        return end;
      }
    }
    this.objs.set(num, value);
    return Math.max(end, body);
  }

  unpack(stream) {
    // Encrypted files can't be unpacked. pages() reports those by name.
    let data;
    try { data = this.data(stream); } catch (e) { return; }
    const n = this.get(stream.dict.N), first = this.get(stream.dict.First);
    if (!(n > 0) || !(first >= 0)) return;
    const head = new Lexer(data, 0, first);
    const at = [];
    for (let i = 0; i < n; i++) {
      const num = head.next(false), off = head.next(false);
      if (typeof num !== 'number' || typeof off !== 'number') break;
      at.push([num, off]);
    }
    for (const [num, off] of at) this.objs.set(num, new Lexer(data, first + off).next());
  }

  get(v) {
    for (let i = 0; v instanceof Ref && i < 20; i++) v = this.objs.get(v.num);
    return v instanceof Ref || v === undefined ? null : v;
  }

  data(stream) {
    if (stream.cache) return stream.cache;
    const arr = v => { v = this.get(v); return v == null ? [] : Array.isArray(v) ? v.map(x => this.get(x)) : [v]; };
    const filters = arr(stream.dict.Filter || stream.dict.F);
    const parms = arr(stream.dict.DecodeParms || stream.dict.DP);
    let out = stream.bytes;
    filters.forEach((f, i) => {
      const parm = isDict(parms[i]) ? parms[i] : {};
      const num = (k, d) => { const v = this.get(parm[k]); return typeof v === 'number' ? v : d; };
      switch (f && f.name) {
        case 'FlateDecode': case 'Fl': out = predict(inflate(out), num); break;
        case 'LZWDecode': case 'LZW': out = predict(lzw(out, num('EarlyChange', 1)), num); break;
        case 'ASCII85Decode': case 'A85': out = ascii85(out); break;
        case 'ASCIIHexDecode': case 'AHx': {
          const s = new Lexer(concat([Uint8Array.of(60), out, Uint8Array.of(62)])).hex().s;
          out = Uint8Array.from(s, ch => ch.charCodeAt(0));
          break;
        }
        case 'RunLengthDecode': case 'RL': out = runLength(out); break;
        default: throw new PdfError('filter', `Unsupported PDF filter ${f && f.name}`);
      }
    });
    stream.cache = out;
    return out;
  }

  pages() {
    if (this.trailers.some(t => this.get(t.Encrypt))) {
      throw new PdfError('locked', 'This PDF is locked.');
    }
    let root = null;
    for (const t of this.trailers) { const r = this.get(t.Root); if (isDict(r) && isDict(this.get(r.Pages))) root = r; }
    if (!root) for (const o of this.objs.values()) if (isDict(o) && o.Type instanceof Name && o.Type.name === 'Catalog') root = o;
    const out = [];
    const seen = new Set();
    const walk = (node, inherited) => {
      node = this.get(node);
      if (!isDict(node) || seen.has(node)) return;
      seen.add(node);
      const attrs = { ...inherited };
      for (const k of ['Resources', 'MediaBox', 'CropBox', 'Rotate']) if (node[k] != null) attrs[k] = node[k];
      const kids = this.get(node.Kids);
      if (Array.isArray(kids)) kids.forEach(k => walk(k, attrs));
      else out.push({ dict: node, ...attrs });
    };
    if (root) walk(root.Pages, {});
    if (!out.length) for (const o of this.objs.values()) if (isDict(o) && o.Type instanceof Name && o.Type.name === 'Page') walk(o, {});
    return out;
  }
}

const isDict = v => v != null && typeof v === 'object' && Object.getPrototypeOf(v) === null;

// ─── Stream filters ─────────────────────────────────────────────────────────
function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

// Deflate, keeping whatever was readable if the end is damaged.
function inflate(src) {
  if (src.length < 3) return new Uint8Array(0);
  const zlib = (src[0] & 15) === 8 && ((src[0] << 8) | src[1]) % 31 === 0;
  const parts = [];
  try {
    const z = new Inflate(chunk => { parts.push(chunk.slice()); });
    z.push(zlib ? src.subarray(2) : src, true);
  } catch (e) {
    if (!parts.length) throw new PdfError('damaged', 'This PDF looks damaged.');
  }
  return concat(parts);
}

function lzw(src, early) {
  const out = [];
  let table = [], bits = 9, buf = 0, have = 0, prev = null;
  const reset = () => { table = []; for (let i = 0; i < 256; i++) table.push([i]); table.push(null, null); bits = 9; prev = null; };
  reset();
  for (let i = 0; i < src.length;) {
    while (have < bits && i < src.length) { buf = ((buf << 8) | src[i++]) & 0xffffff; have += 8; }
    if (have < bits) break;
    const code = (buf >> (have - bits)) & ((1 << bits) - 1);
    have -= bits;
    if (code === 256) { reset(); continue; }
    if (code === 257) break;
    const entry = code < table.length ? table[code] : prev && [...prev, prev[0]];
    if (!entry) break;
    for (const v of entry) out.push(v);
    if (prev && table.length < 4096) table.push([...prev, entry[0]]);
    prev = entry;
    const size = table.length + early;
    bits = size >= 2048 ? 12 : size >= 1024 ? 11 : size >= 512 ? 10 : 9;
  }
  return Uint8Array.from(out);
}

function ascii85(src) {
  const out = [];
  let group = [];
  const flush = () => {
    const n = group.length;
    if (n < 2) return;
    while (group.length < 5) group.push(84);
    const v = group.reduce((a, d) => a * 85 + d, 0);
    for (let k = 0; k < n - 1; k++) out.push(Math.floor(v / 256 ** (3 - k)) % 256);
    group = [];
  };
  for (const c of src) {
    if (c === 126) break;
    if (c === 122 && !group.length) { out.push(0, 0, 0, 0); continue; }
    if (c < 33 || c > 117) continue;
    group.push(c - 33);
    if (group.length === 5) flush();
  }
  flush();
  return Uint8Array.from(out);
}

function runLength(src) {
  const out = [];
  for (let i = 0; i < src.length;) {
    const n = src[i++];
    if (n === 128) break;
    if (n < 128) { for (let k = 0; k <= n && i < src.length; k++) out.push(src[i++]); }
    else { for (let k = 0; k < 257 - n; k++) out.push(src[i]); i++; }
  }
  return Uint8Array.from(out);
}

function predict(data, num) {
  const kind = num('Predictor', 1);
  if (kind < 2) return data;
  const colors = num('Colors', 1), depth = num('BitsPerComponent', 8), columns = num('Columns', 1);
  const bpp = Math.max(1, (colors * depth) >> 3), row = Math.ceil((colors * depth * columns) / 8);
  if (kind === 2) {
    if (depth !== 8) return data;
    const out = data.slice();
    for (let r = 0; r < out.length; r += row) for (let i = bpp; i < row && r + i < out.length; i++) out[r + i] += out[r + i - bpp];
    return out;
  }
  const rows = Math.ceil(data.length / (row + 1));
  const out = new Uint8Array(rows * row);
  for (let r = 0; r < rows; r++) {
    const type = data[r * (row + 1)];
    for (let i = 0; i < row; i++) {
      const raw = data[r * (row + 1) + 1 + i] || 0;
      const a = i >= bpp ? out[r * row + i - bpp] : 0;
      const up = r ? out[(r - 1) * row + i] : 0;
      const c = r && i >= bpp ? out[(r - 1) * row + i - bpp] : 0;
      let add = 0;
      if (type === 1) add = a;
      else if (type === 2) add = up;
      else if (type === 3) add = (a + up) >> 1;
      else if (type === 4) {
        const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? up : c;
      }
      out[r * row + i] = raw + add;
    }
  }
  return out;
}

// ─── Fonts ──────────────────────────────────────────────────────────────────
// Windows code page 1252, 0x80 to 0x9F. The rest matches Unicode.
const WIN = '€\u0000‚ƒ„…†‡ˆ‰Š‹Œ\u0000Ž\u0000\u0000‘’“”•–—˜™š›œ\u0000žŸ';
const MAC = 'ÄÅÇÉÑÖÜáàâäãåçéèêëíìîïñóòôöõúùûü†°¢£§•¶ß®©™´¨≠ÆØ∞±≤≥¥µ∂∑∏π∫ªºΩæø¿¡¬√ƒ≈∆«»…\u00a0ÀÃÕŒœ–—“”‘’÷◊ÿŸ⁄€‹›ﬁﬂ‡·‚„‰ÂÊÁËÈÍÎÏÌÓÔÒÚÛÙıˆ˜¯˘˙˚¸˝˛ˇ';
const GLYPHS = {
  space: ' ', nbspace: ' ', exclam: '!', quotedbl: '"', numbersign: '#', dollar: '$', percent: '%', ampersand: '&', quotesingle: "'",
  parenleft: '(', parenright: ')', asterisk: '*', plus: '+', comma: ',', hyphen: '-', minus: '-', period: '.', slash: '/',
  zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9',
  colon: ':', semicolon: ';', less: '<', equal: '=', greater: '>', question: '?', at: '@', bracketleft: '[', backslash: '\\',
  bracketright: ']', asciicircum: '^', underscore: '_', grave: '`', braceleft: '{', bar: '|', braceright: '}', asciitilde: '~',
  quoteleft: '‘', quoteright: '’', quotedblleft: '“', quotedblright: '”', bullet: '•', endash: '–', emdash: '—', ellipsis: '…',
  fi: 'fi', fl: 'fl', ff: 'ff', ffi: 'ffi', ffl: 'ffl', degree: '°', eacute: 'é', ntilde: 'ñ', aacute: 'á', iacute: 'í', oacute: 'ó',
  uacute: 'ú', trademark: '™', registered: '®', copyright: '©',
};

function glyphChar(name) {
  if (GLYPHS[name]) return GLYPHS[name];
  const base = name.split('.')[0];
  if (base.length === 1) return base;
  if (GLYPHS[base]) return GLYPHS[base];
  const m = /^(?:uni|u)([0-9A-F]{4,6})$/.exec(base);
  return m ? codePoint(parseInt(m[1].slice(0, base.startsWith('uni') ? 4 : 6), 16)) : '';
}

const codePoint = n => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '');
const strNum = s => { let n = 0; for (let i = 0; i < s.length; i++) n = n * 256 + s.charCodeAt(i); return n; };
const utf16 = s => { let o = ''; for (let i = 0; i + 1 < s.length; i += 2) o += String.fromCharCode(s.charCodeAt(i) * 256 + s.charCodeAt(i + 1)); return o || s; };

// ToUnicode table: PDF character code -> text.
function readCMap(data) {
  const map = new Map();
  const lx = new Lexer(data);
  let codeLen = 0, args = [];
  for (let t = lx.next(false); t !== EOF; t = lx.next(false)) {
    if (!(t instanceof Op)) { args.push(t); continue; }
    if (t.op === 'endcodespacerange') { for (const a of args) if (a instanceof Str) codeLen = Math.max(codeLen, a.s.length); }
    else if (t.op === 'endbfchar') {
      for (let i = 0; i + 1 < args.length; i += 2) if (args[i] instanceof Str && args[i + 1] instanceof Str) map.set(strNum(args[i].s), utf16(args[i + 1].s));
    } else if (t.op === 'endbfrange') {
      for (let i = 0; i + 2 < args.length; i += 3) {
        const [lo, hi, to] = args.slice(i, i + 3);
        if (!(lo instanceof Str) || !(hi instanceof Str)) continue;
        const from = strNum(lo.s), until = Math.min(strNum(hi.s), from + 65535);
        for (let c = from; c <= until; c++) {
          if (Array.isArray(to)) { if (to[c - from] instanceof Str) map.set(c, utf16(to[c - from].s)); }
          else if (to instanceof Str) {
            const s = utf16(to.s), last = s.length - 1;
            map.set(c, s.slice(0, last) + String.fromCharCode(s.charCodeAt(last) + c - from));
          }
        }
      }
    }
    args = [];
  }
  return { map, codeLen };
}

// Rough Helvetica widths, for the few PDFs that leave widths out.
function guessWidth(ch) {
  if (/[ .,:;!'|ijlI\-ft()/[\]]/.test(ch)) return 0.29;
  if (/[mwMW@%]/.test(ch)) return 0.86;
  return /[A-Z&]/.test(ch) ? 0.68 : 0.54;
}

function loadFont(file, dict) {
  const type = file.get(dict.Subtype)?.name;
  let uni = null;
  const tu = file.get(dict.ToUnicode);
  if (tu instanceof Stream) { try { uni = readCMap(file.data(tu)); } catch (e) { uni = null; } }

  if (type === 'Type0') {
    const kid = file.get((file.get(dict.DescendantFonts) || [])[0]) || {};
    const widths = new Map();
    const w = file.get(kid.W) || [];
    for (let i = 0; i < w.length;) {
      const first = file.get(w[i]), second = file.get(w[i + 1]);
      if (Array.isArray(second)) { second.forEach((v, k) => widths.set(first + k, file.get(v) / 1000)); i += 2; }
      else { for (let c = first; c <= Math.min(second, first + 65535); c++) widths.set(c, file.get(w[i + 2]) / 1000); i += 3; }
    }
    const dw = file.get(kid.DW);
    const fallback = typeof dw === 'number' ? dw / 1000 : 1;
    return {
      bytes: 2, scale: 1,
      char: code => uni?.map.get(code) ?? null,
      width: code => widths.get(code) ?? fallback,
    };
  }

  const enc = file.get(dict.Encoding);
  const baseName = enc instanceof Name ? enc.name : isDict(enc) ? file.get(enc.BaseEncoding)?.name : '';
  const diff = new Map();
  if (isDict(enc)) {
    let code = 0;
    for (const v of file.get(enc.Differences) || []) {
      if (typeof v === 'number') code = v;
      else if (v instanceof Name) diff.set(code++, glyphChar(v.name));
    }
  }
  const char = code => {
    const u = uni?.map.get(code);
    if (u != null) return u;
    if (diff.has(code)) return diff.get(code) || null;
    if (baseName === 'MacRomanEncoding' && code >= 128) return MAC[code - 128] || '';
    if (code >= 128 && code < 160) return WIN[code - 128].replace('\u0000', '');
    return code < 32 ? null : String.fromCharCode(code);
  };
  const first = file.get(dict.FirstChar) || 0;
  const list = file.get(dict.Widths);
  const matrix = type === 'Type3' ? (file.get(dict.FontMatrix) || []).map(v => file.get(v)) : null;
  const unit = matrix && matrix[0] ? Math.abs(matrix[0]) : 0.001;
  const missing = file.get(file.get(dict.FontDescriptor)?.MissingWidth);
  return {
    bytes: 1,
    scale: 1,
    char,
    width: code => {
      const v = Array.isArray(list) ? file.get(list[code - first]) : null;
      if (typeof v === 'number') return v * unit;
      return Array.isArray(list) && typeof missing === 'number' ? missing * unit : guessWidth(char(code) || 'n');
    },
  };
}

// ─── Page content ───────────────────────────────────────────────────────────
const mul = (m, n) => [
  m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5],
];
const IDENTITY = [1, 0, 0, 1, 0, 0];

function readPage(file, page, extraTurn = 0) {
  const nums = v => (file.get(v) || []).map(x => file.get(x));
  let box = nums(page.CropBox);
  if (box.length !== 4) box = nums(page.MediaBox);
  if (box.length !== 4 || box.some(v => typeof v !== 'number')) box = [0, 0, 612, 792];
  const [x0, y0, x1, y1] = [Math.min(box[0], box[2]), Math.min(box[1], box[3]), Math.max(box[0], box[2]), Math.max(box[1], box[3])];
  const w = x1 - x0, h = y1 - y0;
  const turn = (((file.get(page.Rotate) || 0) % 360) + 360 + extraTurn) % 360;
  // Page space with y growing down and the page's rotation applied.
  const view = turn === 90 ? [0, 1, 1, 0, -y0, -x0]
    : turn === 180 ? [-1, 0, 0, 1, x1, -y0]
    : turn === 270 ? [0, -1, -1, 0, y1, x1]
    : [1, 0, 0, -1, -x0, y1];
  const sideways = turn === 90 || turn === 270;
  const out = { width: sideways ? h : w, height: sideways ? w : h, words: [], boxes: [], hasImage: false, unreadable: 0, turns: {} };

  const contents = file.get(page.dict.Contents);
  const streams = (Array.isArray(contents) ? contents : [contents]).map(s => file.get(s)).filter(s => s instanceof Stream);
  const parts = [];
  for (const s of streams) {
    try { parts.push(file.data(s), Uint8Array.of(10)); } catch (e) { if (streams.length === 1) throw e; }
  }
  const glyphs = [];
  run(file, concat(parts), file.get(page.Resources) || {}, view, out, glyphs, 0);
  // A page made sideways: turn it the way most of its text reads.
  const [side, count] = Object.entries(out.turns).sort((a, b) => b[1] - a[1])[0] || [];
  if (!extraTurn && count > 20 && count > glyphs.length) return readPage(file, page, +side);
  out.words = toWords(glyphs);
  return out;
}

function run(file, data, resources, ctm, out, glyphs, depth) {
  const lx = new Lexer(data);
  const res = (kind, name) => file.get((file.get(resources[kind]) || {})[name]);
  let gs = { ctm, font: null, size: 0, cs: 0, ws: 0, hz: 1, lead: 0, rise: 0, color: [0, 0, 0] };
  const stack = [];
  let tm = IDENTITY, lm = IDENTITY, args = [], path = [], shapes = 0, at = [0, 0], from = [0, 0];

  const show = s => {
    const { font } = gs;
    if (!font) return;
    for (let i = 0; i + font.bytes <= s.length; i += font.bytes) {
      const code = strNum(s.slice(i, i + font.bytes));
      const wide = font.width(code) || 0;
      const isGap = font.bytes === 1 && code === 32;
      const m = mul([gs.size * gs.hz, 0, 0, gs.size, 0, gs.rise], mul(tm, gs.ctm));
      const ch = font.char(code);
      if (ch == null) out.unreadable++;
      // Upright text only. Sideways labels are not event text.
      if (Math.abs(m[1]) > Math.abs(m[0])) out.turns[m[1] > 0 ? 270 : 90] = (out.turns[m[1] > 0 ? 270 : 90] || 0) + 1;
      else if (m[0] < 0) out.turns[180] = (out.turns[180] || 0) + 1;
      if (m[0] > 0 && Math.abs(m[1]) < m[0] * 0.1) {
        glyphs.push({ c: ch == null ? '\ufffd' : ch, x0: m[4], x1: m[4] + wide * m[0], y: m[5], size: Math.abs(m[3]) });
      }
      tm = mul([1, 0, 0, 1, (wide * gs.size + gs.cs + (isGap ? gs.ws : 0)) * gs.hz, 0], tm);
    }
  };
  const newline = (x, y) => { lm = mul([1, 0, 0, 1, x, y], lm); tm = lm; };
  const pt = (x, y) => [x * gs.ctm[0] + y * gs.ctm[2] + gs.ctm[4], x * gs.ctm[1] + y * gs.ctm[3] + gs.ctm[5]];
  const addBox = (a, b) => path.push({ x0: Math.min(a[0], b[0]), y0: Math.min(a[1], b[1]), x1: Math.max(a[0], b[0]), y1: Math.max(a[1], b[1]), line: false });
  const lineTo = (x, y) => {
    const a = pt(...at), b = pt(x, y);
    path.push({ x0: Math.min(a[0], b[0]), y0: Math.min(a[1], b[1]), x1: Math.max(a[0], b[0]), y1: Math.max(a[1], b[1]), line: true, sx: a[0], sy: a[1], ex: b[0], ey: b[1] });
    at = [x, y];
  };
  const paint = fill => {
    const lines = path.filter(p => p.line);
    for (const p of path) {
      if (!p.line) out.boxes.push({ x0: p.x0, y0: p.y0, x1: p.x1, y1: p.y1, fill, color: fill ? gs.color : null });
      else if (p.x1 - p.x0 < 1 || p.y1 - p.y0 < 1) out.boxes.push({ x0: p.x0, y0: p.y0, x1: p.x1, y1: p.y1, fill: false });
    }
    // A filled shape drawn with lines (rounded bars, or rectangles without "re").
    if (fill && shapes === 1 && lines.length >= 3) {
      out.boxes.push({
        x0: Math.min(...lines.map(p => p.x0)), y0: Math.min(...lines.map(p => p.y0)),
        x1: Math.max(...lines.map(p => p.x1)), y1: Math.max(...lines.map(p => p.y1)), fill: true, color: gs.color,
      });
    }
    path = [];
    shapes = 0;
  };

  for (let t = lx.next(false); t !== EOF; t = lx.next(false)) {
    if (!(t instanceof Op)) { args.push(t); if (args.length > 64) args.shift(); continue; }
    const a = args;
    args = [];
    const n = i => (typeof a[i] === 'number' ? a[i] : 0);
    switch (t.op) {
      case 'q': stack.push({ ...gs }); break;
      case 'Q': if (stack.length) gs = stack.pop(); break;
      case 'cm': gs.ctm = mul([n(0), n(1), n(2), n(3), n(4), n(5)], gs.ctm); break;
      case 'g': case 'rg': case 'k': case 'sc': case 'scn': {
        const c = a.filter(v => typeof v === 'number');
        if (c.length === 1) gs.color = [c[0], c[0], c[0]];
        else if (c.length === 3) gs.color = c;
        else if (c.length === 4) gs.color = c.slice(0, 3).map(v => Math.max(0, 1 - v - c[3]));
        break;
      }
      case 'BT': tm = lm = IDENTITY; break;
      case 'Tf': {
        const d = a[0] instanceof Name ? res('Font', a[0].name) : null;
        if (isDict(d)) {
          if (!file.fonts) file.fonts = new Map();
          if (!file.fonts.has(d)) file.fonts.set(d, loadFont(file, d));
          gs.font = file.fonts.get(d);
        } else gs.font = null;
        gs.size = n(1);
        break;
      }
      case 'Tc': gs.cs = n(0); break;
      case 'Tw': gs.ws = n(0); break;
      case 'Tz': gs.hz = n(0) / 100; break;
      case 'TL': gs.lead = n(0); break;
      case 'Ts': gs.rise = n(0); break;
      case 'Td': newline(n(0), n(1)); break;
      case 'TD': gs.lead = -n(1); newline(n(0), n(1)); break;
      case 'Tm': tm = lm = [n(0), n(1), n(2), n(3), n(4), n(5)]; break;
      case 'T*': newline(0, -gs.lead); break;
      case 'Tj': if (a[0] instanceof Str) show(a[0].s); break;
      case "'": newline(0, -gs.lead); if (a[0] instanceof Str) show(a[0].s); break;
      case '"': gs.ws = n(0); gs.cs = n(1); newline(0, -gs.lead); if (a[2] instanceof Str) show(a[2].s); break;
      case 'TJ':
        for (const v of Array.isArray(a[0]) ? a[0] : []) {
          if (v instanceof Str) show(v.s);
          else if (typeof v === 'number') tm = mul([1, 0, 0, 1, (-v / 1000) * gs.size * gs.hz, 0], tm);
        }
        break;
      case 'Do': {
        const x = a[0] instanceof Name ? res('XObject', a[0].name) : null;
        if (!(x instanceof Stream)) break;
        const kind = file.get(x.dict.Subtype)?.name;
        if (kind === 'Image') out.hasImage = true;
        else if (kind === 'Form' && depth < 8) {
          const m = (file.get(x.dict.Matrix) || IDENTITY).map(v => file.get(v));
          let body = null;
          try { body = file.data(x); } catch (e) { /* skip a damaged part, keep the rest of the page */ }
          if (body) run(file, body, file.get(x.dict.Resources) || resources, mul(m, gs.ctm), out, glyphs, depth + 1);
        }
        break;
      }
      case 'BI': { // inline picture: jump to its end marker
        out.hasImage = true;
        let p = lx.p;
        for (;;) {
          p = find(data, 'EI', p);
          if (p < 0) { lx.p = data.length; break; }
          if (isSpace(data[p - 1]) && (p + 2 >= data.length || isSpace(data[p + 2]))) { lx.p = p + 2; break; }
          p += 2;
        }
        break;
      }
      case 're': addBox(pt(n(0), n(1)), pt(n(0) + n(2), n(1) + n(3))); at = from = [n(0), n(1)]; break;
      case 'm': shapes++; at = from = [n(0), n(1)]; break;
      case 'l': lineTo(n(0), n(1)); break;
      case 'c': lineTo(n(4), n(5)); break;
      case 'v': case 'y': lineTo(n(2), n(3)); break;
      case 'h': lineTo(from[0], from[1]); break;
      case 'S': case 's': paint(false); break;
      case 'f': case 'F': case 'f*': case 'B': case 'B*': case 'b': case 'b*': paint(true); break;
      case 'n': path = []; shapes = 0; break;
      default: break;
    }
  }
}

// Joins neighbouring letters into words. Many PDFs place letters one by one
// and leave the spaces out, so gaps count as spaces too.
function toWords(glyphs) {
  const words = [];
  let cur = null;
  for (const g of glyphs) {
    const text = g.c.normalize ? g.c.normalize('NFKC') : g.c;
    if (!text.trim() || text === '\u200b') { cur = null; continue; }
    const gap = cur ? g.x0 - cur.x1 : 0;
    if (cur && Math.abs(g.y - cur.y) < cur.size * 0.2 && Math.abs(g.size - cur.size) < cur.size * 0.3
        && gap < cur.size * 0.18 && gap > -cur.size * 0.35) {
      cur.str += text;
      cur.x1 = Math.max(cur.x1, g.x1);
    } else {
      cur = { str: text, x0: g.x0, x1: g.x1, y: g.y, size: g.size };
      words.push(cur);
    }
  }
  // Raised letters, like the "th" in 8th, belong to the word before them.
  for (let i = words.length - 1; i > 0; i--) {
    const a = words[i - 1], b = words[i], up = a.y - b.y;
    if (b.size < a.size * 0.8 && up > a.size * 0.15 && up < a.size * 0.7 && Math.abs(b.x0 - a.x1) < a.size * 0.15) {
      a.str += b.str;
      a.x1 = b.x1;
      words.splice(i, 1);
    }
  }
  // Some programs draw text twice to make it bold.
  const seen = new Map();
  return words.filter(w => {
    const near = seen.get(w.str) || [];
    if (near.some(o => Math.abs(o.x0 - w.x0) < w.size * 0.15 && Math.abs(o.y - w.y) < w.size * 0.15)) return false;
    seen.set(w.str, [...near, w]);
    return true;
  });
}

export function readPdf(bytes) {
  if (find(bytes, '%PDF-', 0, Math.min(bytes.length, 2048)) < 0) throw new PdfError('not-pdf', 'That file is not a PDF.');
  const file = new PdfFile(bytes);
  const pages = file.pages();
  if (!pages.length) throw new PdfError('damaged', 'This PDF looks damaged.');
  return { pages: pages.map(p => readPage(file, p)) };
}
