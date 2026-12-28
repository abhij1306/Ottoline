// The evidence book. Every figure or quotation an agent uses is entered here by code and gets a reference,
// such as F12 (filed), S3 (a sum), Q4 (a quotation) or B7 (from a file in Box). A finding may only use what is in the book.
const UNITS = { million: 1e6, m: 1e6, bn: 1e9, billion: 1e9, trillion: 1e12, thousand: 1e3, k: 1e3 };

export class Book {
  constructor(entries = {}) { this.entries = entries; this.seen = new Map(Object.values(entries).filter((e) => e.key).map((e) => [e.key, e.id])); this.count = Object.keys(entries).length; }
  add(kind, entry) {
    const key = entry.key; if (key && this.seen.has(key)) return this.entries[this.seen.get(key)];
    const id = `${kind}${++this.count}`; this.entries[id] = { id, ...entry }; if (key) this.seen.set(key, id); return this.entries[id];
  }
  get(id) { const e = this.entries[id]; if (!e) throw new Error(`There is no ${id} in the evidence book.`); return e; }
  filed(who, label, v, { cik, tag, view = 'quarter' }) {
    return this.add('F', { key: `${cik}|${tag}|${v.end}|${v.months ?? ''}|${v.how}`, label, value: v.value, unit: v.unit, end: v.end, months: v.months, how: v.how, from: v.from, company: who, tag, view });
  }

  /** Works out a sum over references, such as "(F3 - F4) / F9 * 100". Only code does arithmetic here. */
  sum(label, expression, unit) {
    const used = [...new Set(expression.match(/[FSB]\d+/g) ?? [])]; if (!used.length) throw new Error('A sum must use at least one reference from the evidence book.');
    const value = calculate(expression, (id) => { const v = this.get(id).value; if (typeof v !== 'number') throw new Error(`${id} is not a number.`); return v; });
    if (!Number.isFinite(value)) throw new Error('That sum has no finite answer.');
    return this.add('S', { key: `sum|${expression.replace(/\s+/g, '')}|${unit}`, label: String(label).slice(0, 160), value, unit, how: expression, from: used });
  }
  /** Follows a sum back to the filed figures under it. */
  roots(id, seen = new Set()) { if (seen.has(id)) return seen; seen.add(id); for (const f of this.entries[id]?.from ?? []) if (typeof f === 'string') this.roots(f, seen); return seen; }
}

/** A small calculator: + - * / ( ) abs min max, numbers and references. Nothing else is run. */
export function calculate(text, look) {
  const t = text.match(/[A-Z]\d+|\d+(?:\.\d+)?|abs|min|max|[-+*/(),]|\S/g) ?? []; let i = 0;
  const eat = (x) => { if (t[i] !== x) throw new Error(`I expected ${x} at "${t.slice(i).join(' ') || 'the end'}".`); i++; };
  const atom = () => {
    const x = t[i++];
    if (x === '-') return -atom(); if (x === '(') { const v = add(); eat(')'); return v; }
    if (['abs', 'min', 'max'].includes(x)) { eat('('); const a = [add()]; while (t[i] === ',') { i++; a.push(add()); } eat(')'); return Math[x](...a); }
    if (/^[A-Z]\d+$/.test(x ?? '')) return look(x); if (/^\d/.test(x ?? '')) return +x; throw new Error(`I can't read "${x ?? 'the end'}" in that sum.`);
  };
  const times = () => { let v = atom(); while ('*/'.includes(t[i] ?? ' ')) v = t[i++] === '*' ? v * atom() : v / atom(); return v; };
  const add = () => { let v = times(); while ('+-'.includes(t[i] ?? ' ')) v = t[i++] === '+' ? v + times() : v - times(); return v; };
  const v = add(); if (i < t.length) throw new Error(`I can't read "${t.slice(i).join(' ')}" in that sum.`); return v;
}

const MONTH = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
/** The figures a sentence states. Dates, note numbers, form names and small counts are not figures. */
export function figuresIn(text) {
  const t = text.replace(/\[[^\]]*\]/g, ' ').replace(/https?:\S+/g, ' ')
    // Invoice and row numbers are names, not amounts.
    .replace(/\b(?:invoices?|references?|vouchers?|numbers?|numbered|rows?|nos?\.)((?:\s*(?:,|and|to|or|numbers?|&)?\s*#?[A-Z]*-?\d[\dA-Z/-]*(?![\d,.]*\s*(?:%|million|billion|thousand|points?|times|days)))+)/gi, ' ').replace(/\b0\d{4,}\b/g, ' ')
    .replace(/\b(?:paragraphs?|paras?\.?|sections?|chapters?|clauses?|pages?|items?|notes?|annex)\s+\d+(?:\.\d+)*[a-z]?(?:\s*(?:,|and|to|or|&)\s*\d+(?:\.\d+)*[a-z]?)*(?![\d,.]*\s*(?:%|million|billion))/gi, ' ')
    .replace(/\b(?:10-[KQ]|8-K|20-F|6-K|Form \d+|Item \d+[A-C]?(?:\.\d+)?|Notes? \d+(?:\s*(?:,|and|to)\s*\d+)*|ASC [\d-]+|ASU [\d-]+|p(?:assage|\.)? ?\d+|Level [123]|Section \d+(?:\([a-z]\))?)/gi, ' ')
    .replace(new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)? (?:${MONTH})\\b`, 'gi'), ' ').replace(new RegExp(`\\b(?:${MONTH})\\.? \\d{1,2}(?:,? \\d{4})?\\b(?!\\s*(?:%|million|billion))`, 'gi'), ' ')
    .replace(/\b(?:19|20)\d\d(?:[-/–]\d{2,4})?\b/g, ' ').replace(/\b(?:FY|Q[1-4])\s?\d*\b/gi, ' ').replace(/\b[A-Za-z]+-?\d+[A-Za-z]*\b/g, ' ');
  const out = [];
  for (const m of t.matchAll(/([$€£])?\s?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s?(%|per ?cent|percentage points?|points?|bn\b|billion|million|m\b|trillion|thousand|k\b|times|days|x\b|×)?/gi)) {
    const n = +m[2].replaceAll(',', ''), word = (m[3] ?? '').toLowerCase(), scale = UNITS[word] ?? 1, decimals = (m[2].split('.')[1] ?? '').length;
    if (!m[1] && !word && Number.isInteger(n) && n <= 31) continue;
    out.push({ text: m[0].trim(), value: n * scale, slack: 0.51 * 10 ** -decimals * scale, percent: /%|cent|point/.test(word), number: m[2] });
  }
  return out;
}

/** Figures in the text that none of the cited evidence supports. */
export function unsupported(text, ids, book) {
  const cited = [...new Set(ids)].map((id) => book.entries[id]).filter(Boolean), values = cited.filter((e) => typeof e.value === 'number').map((e) => Math.abs(e.value)), words = cited.filter((e) => e.text).map((e) => e.text).join(' ');
  return figuresIn(text).filter((f) => {
    if (values.some((v) => Math.abs(v - f.value) <= Math.max(f.slack, 1e-9))) return false;
    if (new RegExp(`(?<![\\d,.])${f.number.replace(/[.]/g, '\\.')}(?![\\d]|[,.]\\d)`).test(words)) return false;
    // A table prints thousands. The cited text may hold the same amount written longer.
    return !(words.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).some((w) => { const v = +w.replaceAll(',', ''); return [1, 1e3, 1e6, 1e9].some((k) => v * k > 31 && Math.abs(v * k - f.value) <= f.slack); });
  }).map((f) => f.text);
}
const UP = /\b(?:rose|rises?|risen|rising|grew|grows?|grown|growing|increas\w+|up|jump\w*|climb\w*|gain\w*|higher|widen\w*|improv\w+)\b/gi, DOWN = /\b(?:fell|falls?|fallen|falling|declin\w+|decreas\w+|down|dropp?\w*|shr[aiu]nk\w*|lower|narrow\w*|slipp?\w*|lost|worsen\w*)\b/gi;
/** A change of -5% is not a rise of 5%. Looks at figures whose own source is a change, and at the last word of movement before each. */
export function wrongWay(text, book) {
  const bad = []; for (const m of String(text).matchAll(/([^.;:?!\n]{0,90}?)((?:[$€£]\s?)?\d[\d,]*(?:\.\d+)?\s?(?:%|per ?cent|percentage points?|points?|bn\b|billion|million|thousand)?)[^\d[\n.]{0,24}\[([FS]\d+)\]/gi)) {
    const e = book.entries[m[3]], f = figuresIn(m[2])[0]; if (!e || typeof e.value !== 'number' || !f || !/\b(?:change|growth)\b/i.test(e.label) || /\b(?:fall|drop|decline|decrease|unchanged|exchange)\b/i.test(e.label) || Math.abs(Math.abs(e.value) - f.value) > f.slack) continue;
    const last = (re) => [...m[1].matchAll(re)].at(-1)?.index ?? -1, up = last(UP), down = last(DOWN); if (up < 0 && down < 0) continue; if (e.value < 0 ? up > down : e.value > 0 && down > up) bad.push(`“${m[0].trim().slice(-110)}”, while ${e.id} is ${e.value < 0 ? 'a fall' : 'a rise'}`);
  }
  return bad;
}
export const refsIn = (text) => [...String(text).matchAll(/\[([FSQB]\d+(?:\s*,\s*[FSQB]\d+)*)\]/g)].flatMap((m) => m[1].split(/\s*,\s*/));
