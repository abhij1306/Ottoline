// Reads the words of a PDF, page by page, so that a quotation from a contract or a rule can be checked against the page
// by code. Scans and unusual files have no words to read; then `readPdf` gives null and the pages are read by eye.
import { inflateSync } from 'node:zlib';

const inflate = (b) => { try { return inflateSync(b, { finishFlush: 2 }); } catch { return null; } };

const ascii85 = (b) => { const out = []; let n = 0, v = 0; const put = (k) => { for (let i = 0; i < k; i++) out.push(Math.floor(v / 256 ** (3 - i)) % 256); n = v = 0; }; for (const c of b) { if (c === 126) break; if (c === 122 && !n) { out.push(0, 0, 0, 0); continue; } if (c < 33 || c > 117) continue; v = v * 85 + c - 33; if (++n === 5) put(4); } if (n > 1) { const k = n - 1; for (; n < 5; n++) v = v * 85 + 84; put(k); } return Buffer.from(out); };

/** Reads one value of PDF syntax at `i`. Names are {n}, references {r}, strings are Buffers. */
class Reader {
  constructor(s) { this.s = s; this.i = 0; }
  gap() { for (;;) { while (/[\s\0]/.test(this.s[this.i] ?? 'x')) this.i++; if (this.s[this.i] !== '%') return; while (this.i < this.s.length && !/[\r\n]/.test(this.s[this.i])) this.i++; } }
  next() {
    this.gap(); const { s } = this, c = s[this.i]; if (c === undefined) return undefined;
    if (c === '/') { const m = /^\/[^\s()<>[\]{}/%\0]*/.exec(s.slice(this.i, this.i + 200)); this.i += m[0].length; return { n: m[0].slice(1).replace(/#(..)/g, (_, h) => String.fromCharCode(parseInt(h, 16))) }; }
    if (s.startsWith('<<', this.i)) { this.i += 2; const d = {}; for (;;) { this.gap(); if (s.startsWith('>>', this.i)) { this.i += 2; return d; } const k = this.next(); if (k === undefined) return d; const v = this.next(); if (k?.n !== undefined) d[k.n] = v; } }
    if (c === '[') { this.i++; const a = []; for (;;) { this.gap(); if (s[this.i] === ']' || this.i >= s.length) { this.i++; return a; } a.push(this.next()); } }
    if (c === '<') { const e = s.indexOf('>', this.i), h = s.slice(this.i + 1, e < 0 ? undefined : e).replace(/[^0-9a-f]/gi, ''); this.i = e < 0 ? s.length : e + 1; return Buffer.from(h.length % 2 ? `${h}0` : h, 'hex'); }
    if (c === '(') return this.string();
    if (')>]{}'.includes(c)) { this.i++; return { op: c }; }
    const ref = /^(\d+)\s+(\d+)\s+R(?![A-Za-z])/.exec(s.slice(this.i, this.i + 30)); if (ref) { this.i += ref[0].length; return { r: +ref[1] }; }
    const m = /^[^\s()<>[\]{}/%\0]+/.exec(s.slice(this.i, this.i + 300)); this.i += m[0].length; const v = Number(m[0]); return Number.isNaN(v) ? (m[0] === 'true' ? true : m[0] === 'false' ? false : m[0] === 'null' ? null : { op: m[0] }) : v;
  }
  string() {
    const out = []; let deep = 0; const { s } = this;
    for (; this.i < s.length; this.i++) {
      const c = s[this.i]; if (c === '(') { if (deep++) out.push(40); } else if (c === ')') { if (!--deep) { this.i++; break; } out.push(41); } else if (c === '\\') { const e = s[++this.i], o = /^[0-7]{1,3}/.exec(s.slice(this.i, this.i + 3)); if (o) { out.push(parseInt(o[0], 8) & 255); this.i += o[0].length - 1; } else if (e === '\r') { if (s[this.i + 1] === '\n') this.i++; } else if (e !== '\n') out.push(({ n: 10, r: 13, t: 9, b: 8, f: 12 })[e] ?? s.charCodeAt(this.i)); } else out.push(s.charCodeAt(this.i));
    }
    return Buffer.from(out);
  }
}

class File {
  constructor(buf) {
    this.buf = buf; this.s = buf.toString('latin1'); this.at = new Map(); this.kept = new Map(); if (/\/Encrypt\s/.test(this.s)) throw new Error('locked');
    for (const m of this.s.matchAll(/(?<!\d)(\d+)\s+\d+\s+obj\b/g)) this.at.set(+m[1], m.index + m[0].length);
    // Newer files pack their objects inside compressed streams.
    for (const id of [...this.at.keys()]) { const o = this.get(id); if (o?.dict?.Type?.n !== 'ObjStm') continue; const text = this.data(o)?.toString('latin1'); if (!text) continue; const first = this.val(o.dict.First), head = text.slice(0, first).trim().split(/\s+/).map(Number); for (let k = 0; k + 1 < head.length; k += 2) if (!this.at.has(head[k])) { const r = new Reader(text); r.i = first + head[k + 1]; this.kept.set(head[k], r.next()); } }
  }
  get(id) {
    if (this.kept.has(id)) return this.kept.get(id); const at = this.at.get(id); if (at === undefined) return null;
    const end = this.s.indexOf('endobj', at), r = new Reader(this.s.slice(at, end < 0 ? undefined : Math.min(end, at + 4e5))), v = r.next(); let out = v; r.gap();
    if (v && r.s.startsWith('stream', r.i)) { let from = at + r.i + 6; if (this.s[from] === '\r') from++; if (this.s[from] === '\n') from++; out = { dict: v, from }; } this.kept.set(id, out); return out;
  }
  val(v) { for (let n = 0; v?.r !== undefined && n < 9; n++) v = this.get(v.r); return v; }
  data(o) { const n = this.val(o.dict.Length), f = [].concat(this.val(o.dict.Filter) ?? []).map((x) => this.val(x)?.n), end = typeof n === 'number' && n > 0 ? o.from + n : this.s.indexOf('endstream', o.from), raw = this.buf.subarray(o.from, end); let out = raw; for (const n of f) { out = n === 'FlateDecode' ? inflate(out) : n === 'ASCII85Decode' ? ascii85(out) : n === 'ASCIIHexDecode' ? Buffer.from(out.toString('latin1').replace(/[^0-9a-f]/gi, ''), 'hex') : null; if (!out) return null; } return out; }
  pages() {
    const out = [], walk = (node, res, deep) => { const d = this.val(node); if (!d || deep > 40) return; const r = this.val(d.Resources) ?? res; if (d.Kids) for (const k of this.val(d.Kids) ?? []) walk(k, r, deep + 1); else if (d.Contents !== undefined || d.Type?.n === 'Page') out.push({ d, res: r ?? {} }); };
    for (const id of [...this.at.keys(), ...this.kept.keys()]) { const d = this.get(id); if (d?.Type?.n === 'Catalog' && d.Pages) { walk(d.Pages, {}, 0); if (out.length) break; } } return out;
  }
}

const NAMED = { space: ' ', quoteright: '’', quoteleft: '‘', quotedblleft: '“', quotedblright: '”', endash: '–', emdash: '—', bullet: '•', sterling: '£', Euro: '€', hyphen: '-', period: '.', comma: ',', colon: ':', semicolon: ';', parenleft: '(', parenright: ')', slash: '/', percent: '%', ampersand: '&', fi: 'fi', fl: 'fl', zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9' };
const WIN = new TextDecoder('windows-1252');
/** How the codes of one font become letters. */
function decoder(pdf, font) {
  const f = pdf.val(font) ?? {}, wide = f.Subtype?.n === 'Type0', map = new Map(), cmap = pdf.val(f.ToUnicode); let size = wide ? 2 : 1;
  if (cmap?.dict) {
    const t = pdf.data(cmap)?.toString('latin1') ?? '', uni = (h) => { let s = ''; for (let i = 0; i + 3 < h.length; i += 4) s += String.fromCharCode(parseInt(h.slice(i, i + 4), 16)); return s; }; const space = /begincodespacerange\s*<([0-9a-f]+)>/i.exec(t); if (space) size = space[1].length / 2;
    for (const b of t.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const m of b[1].matchAll(/<([0-9a-f]+)>\s*<([0-9a-f\s]+)>/gi)) map.set(parseInt(m[1], 16), uni(m[2].replace(/\s/g, '')));
    for (const b of t.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) for (const m of b[1].matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>\s*(?:<([0-9a-f]+)>|\[([^\]]*)\])/gi)) { const a = parseInt(m[1], 16), z = Math.min(parseInt(m[2], 16), a + 70000), list = m[4]?.match(/<([0-9a-f]+)>/gi); for (let c = a; c <= z; c++) map.set(c, list ? uni((list[c - a] ?? '').replace(/[<>]/g, '')) : uni(m[3].slice(0, -4)) + String.fromCharCode(parseInt(m[3].slice(-4), 16) + c - a)); }
  } else if (wide) return null;
  let c = 0; for (const x of pdf.val(pdf.val(f.Encoding)?.Differences) ?? []) if (typeof x === 'number') c = x; else { const n = x?.n ?? ''; if (!map.has(c)) map.set(c, NAMED[n] ?? (n.length === 1 ? n : /^uni[0-9A-F]{4}$/.test(n) ? String.fromCharCode(parseInt(n.slice(3), 16)) : '')); c++; }
  return (b) => { let s = ''; for (let i = 0; i + size <= b.length; i += size) { const k = size === 1 ? b[i] : b.readUIntBE(i, size); s += map.get(k) ?? (size === 1 ? WIN.decode(b.subarray(i, i + 1)) : ''); } return s; };
}
function words(pdf, code, res, deep = 0) {
  const r = new Reader(code), fonts = pdf.val(res.Font) ?? {}, seen = {}; let stack = [], out = '', font = null, y = 0, last = null, scale = 1, moved = false, up = 0, size = 1; const saved = [];
  const line = () => { const now = up + y * size; if (last !== null && Math.abs(now - last) > 2) out += '\n'; else if (moved && out && !/\s$/.test(out)) out += ' '; last = now; moved = false; }, put = (b) => { if (Buffer.isBuffer(b) && font) { const t = font(b); if (t) { line(); out += t; } } };
  for (let n = 0; n < 2e6; n++) {
    const v = r.next(); if (v === undefined) break; if (v?.op === undefined) { stack.push(v); continue; }
    const a = stack; stack = [];
    switch (v.op) {
      case 'Tf': { const k = a[0]?.n; font = seen[k] ??= decoder(pdf, fonts[k]); break; }
      case 'q': saved.push([up, size]); break;
      case 'Q': [up, size] = saved.pop() ?? [0, 1]; break;
      case 'cm': up += (a[5] ?? 0) * size; size *= Math.abs(a[3] ?? 1) || 1; break;
      case 'Tm': y = a[5] ?? 0; scale = Math.abs(a[3] ?? 1) || 1; moved = true; break;
      case 'Td': case 'TD': y += (a[1] ?? 0) * scale; moved = true; break;
      case 'T*': y -= 12 * scale; break;
      case 'BT': y = 0; scale = 1; moved = true; break;
      case 'Tj': put(a[0]); break;
      case "'": case '"': y -= 12 * scale; put(a.at(-1)); break;
      case 'TJ': for (const x of Array.isArray(a[0]) ? a[0] : []) if (typeof x === 'number') { if (x < -180 && out && !/\s$/.test(out)) out += ' '; } else put(x); break;
      case 'BI': { const e = r.s.indexOf('EI', r.i); r.i = e < 0 ? r.s.length : e + 2; break; }
      case 'Do': { const x = deep < 4 ? pdf.val(pdf.val(res.XObject)?.[a[0]?.n]) : null; if (x?.dict?.Subtype?.n === 'Form') { const d = pdf.data(x); if (d) out += `\n${words(pdf, d.toString('latin1'), pdf.val(x.dict.Resources) ?? res, deep + 1)}`; } }
    }
  }
  return out;
}

/** The words of each page, or null when the file holds no words that can be read with confidence. */
export function readPdf(buf) {
  try {
    const pdf = new File(buf), pages = pdf.pages().slice(0, 400).map(({ d, res }) => { const list = [].concat(pdf.val(d.Contents) ?? []).map((c) => pdf.val(c)).filter((c) => c?.dict).map((c) => pdf.data(c)?.toString('latin1') ?? ''); return words(pdf, list.join('\n'), res).replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim(); });
    const all = pages.join(''), good = (all.match(/[\p{L}\p{N}\s.,;:()%£$€'’"“”/–—-]/gu) ?? []).length; return pages.length && all.length > 40 * pages.length && good > all.length * 0.93 ? pages : null;
  } catch { return null; }
}
