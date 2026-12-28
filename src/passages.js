// Turns a filing's HTML into numbered passages. Table rows stay together, with cells split by bars.
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bull: '•', reg: '®', trade: '™', sect: '§', middot: '·' };
const decode = (s) => s.replace(/&(#x?[\da-f]+|\w+);/gi, (all, e) => {
  if (e[0] !== '#') return NAMED[e.toLowerCase()] ?? all;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1);
  return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
});
const tidy = (s) => decode(s).replace(/[\s\u00a0\u200b]+/g, ' ').trim();
const HEAD = /^(item\s+\d+[a-c]?\b|note\s+\d+\b|part\s+[iv]+\b)/i;

export function toPassages(html) {
  const src = html.replace(/<(script|style|ix:header|head)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, '');
  const out = []; let line = '', row = null, table = null, deep = 0, section = '';
  const put = (text) => {
    if (!text || /^\d{1,3}$/.test(text) || /^table of contents$/i.test(text)) return;
    if (HEAD.test(text) && text.length < 160) section = text;
    out.push({ section, text });
  };
  const flush = () => { const t = tidy(line); line = ''; if (table) { if (t && row) row.push(t); } else put(t); };
  for (const m of src.matchAll(/<(\/?)([a-z][\w:-]*)[^>]*>|([^<]+)/gi)) {
    if (m[3]) { line += m[3]; continue; }
    const close = !!m[1], tag = m[2].toLowerCase();
    if (tag === 'table') {
      if (!close) { if (!deep++) { flush(); table = []; } continue; }
      if (deep && !--deep) { flush(); const rows = table.filter((r) => r.length); table = null; row = null; tableOut(rows, put); }
    } else if (table) {
      if (tag === 'tr') { flush(); if (!close) row = []; else if (row) { table.push(joinCells(row)); row = null; } }
      else if (tag === 'td' || tag === 'th') { if (close) flush(); }
      else if (tag === 'br' || (close && (tag === 'div' || tag === 'p'))) line += ' ';
    } else if (/^(p|div|br|li|h[1-6]|hr|ul|ol|section)$/.test(tag)) flush();
  }
  flush();
  return out;
}
// Filings put "$", ")" and "%" in cells of their own. They belong with the figure beside them.
const joinCells = (cells) => cells.reduce((r, c) => {
  if (/^[)%]+$/.test(c) && r.length) r[r.length - 1] += c;
  else if (/^[$(€£]+$/.test(r.at(-1) ?? '')) r[r.length - 1] += c;
  else r.push(c);
  return r;
}, []);
function tableOut(rows, put) {
  let block = '';
  for (const r of rows) {
    const t = r.join(' | ');
    if (rows.length === 1 || (r.length === 1 && HEAD.test(t))) { if (block) put(block); block = ''; put(r.join(' ')); continue; }
    if (block.length + t.length > 1600) { put(block); block = ''; }
    block += (block ? '\n' : '') + t;
  }
  if (block) put(block);
}

const SENTENCE = /[^.!?]+(?:[.!?](?!\s+[A-Z“"(]|\s*$)[^.!?]*)*[.!?]?/g;
export const sentences = (text) => (text.includes(' | ') ? [] : (text.match(SENTENCE) ?? []).map((s) => s.trim()).filter((s) => s.split(' ').length > 5));
const shape = (s) => s.toLowerCase().replace(/[\d.,$%]+/g, '#').replace(/\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/g, '@').replace(/[^\w#@ ]/g, '').replace(/\s+/g, ' ').trim();
const alike = (a, b) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n / (a.size + b.size - n); };

/** What changed between two filings' wording. Changed dates and figures alone don't count. */
export function compareWording(older, newer, about = []) {
  const want = about.map((w) => w.toLowerCase()), on = (s) => !want.length || want.some((w) => s.toLowerCase().includes(w));
  const list = (f) => { const seen = new Map(); for (const p of f.passages) for (const s of sentences(p.text)) if (on(s)) { const k = shape(s); if (!seen.has(k)) seen.set(k, { text: s, n: p.n, section: p.section, words: new Set(k.split(' ')) }); } return seen; };
  const a = list(older), b = list(newer);
  const gone = [...a].filter(([k]) => !b.has(k)).map(([, v]) => v), fresh = [...b].filter(([k]) => !a.has(k)).map(([, v]) => v), changed = [];
  for (const g of gone) {
    let best = null, score = 0.55;
    for (const f of fresh) if (!f.used) { const s = alike(g.words, f.words); if (s > score) { score = s; best = f; } }
    if (best) { best.used = g.used = true; changed.push({ was: { passage: g.n, text: g.text }, now: { passage: best.n, text: best.text } }); }
  }
  const show = ({ n, section, text }) => ({ passage: n, section, text });
  return { sentences_compared: [a.size, b.size], changed, vanished: gone.filter((g) => !g.used).map(show), new: fresh.filter((f) => !f.used).map(show) };
}
