// The condition report as files for Box: a Word document, and the evidence behind it as a spreadsheet.
import { writeDocx } from './sheets.js';
import { monthOf } from './figures.js';
export const say = (e) => {
  if (!e) return ''; if (typeof e.value !== 'number') return `“${e.text}”`; const v = e.value, a = Math.abs(v), n = (x, d) => x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }), sign = v < 0 ? '−' : '';
  const mark = { USD: '$', GBP: '£', EUR: '€', INR: '₹' }[e.unit]; if (mark) return a >= 1e9 ? `${sign}${mark}${n(a / 1e9, 1)} billion` : a >= 1e6 ? `${sign}${mark}${n(a / 1e6, a < 1e7 ? 1 : 0)} million` : `${sign}${mark}${n(a, 0)}`; if (e.unit === '%') return `${sign}${n(a, 1)}%`; return `${sign}${n(a, Number.isInteger(a) ? 0 : 1)}${['amount', 'count', 'pure'].includes(e.unit) ? '' : ` ${e.unit}`}`;
};
const plain = (t) => String(t).replace(/\s?\[[FSQB\d,\s]+\]/g, '');
export function reportFiles(state, rulings = {}) {
  const r = state.report, book = state.book, F = (id) => state.findings[id], when = r.at.slice(0, 10), b = [{ h1: `Condition report: ${state.company.name}` }, { small: `Examined by Ottoline, an AI, on ${when}. ${state.easel ? `Newest quarter filed: ${monthOf(state.easel.ends.at(-1))}.` : `Files read: ${state.papers.map((f) => f.name).join(', ')}.`} Things to explain, not verdicts. No score and no investment advice.` }, { p: plain(r.opening) }, { h2: 'Things to explain' }];
  for (const k of r.keep) { const f = F(k.finding); b.push({ h3: f.title }, ...plain(f.says).split(/\n+/).filter(Boolean).map((p) => ({ p })), { p: `Why it matters: ${plain(k.matters)}` }); if (k.despite) b.push({ p: `Why it is kept: ${plain(k.despite)}` }); for (const d of f.doubts ?? []) b.push({ p: `The source checker still doubts a source here: ${plain(d)}` }); if (f.defence) b.push({ p: `The defence (${f.defence.weight}): ${plain(f.defence.says)}` }); b.push({ p: `What would settle it: ${plain(f.question)}` }); const ruling = rulings[k.finding]; if (ruling) b.push({ p: `Your ruling: ${ruling.ruling}${ruling.why ? `. ${ruling.why}` : ''}` }); for (const id of new Set([f.amount, ...f.evidence])) { const e = book[id]; b.push({ item: `${id}  ${e.label}: ${say(e)}`, link: e.url ?? e.from?.find((x) => x.url)?.url }); } }
  if (!r.keep.length) b.push({ p: 'Nothing here needed explaining.' });
  b.push({ h2: 'The kindest reading' }, { p: plain(r.kindest) }); const holds = Object.values(state.team).flatMap((t) => t.holds ?? []); if (holds.length) b.push({ h2: 'Checked, and it holds' }, ...holds.map((h) => ({ item: plain(h) })));
  if (r.set_aside.length) b.push({ h2: 'Set aside' }, ...r.set_aside.map((s) => ({ item: `${F(s.finding).title}. ${plain(s.why)}` }))); b.push({ h2: 'Not looked at' }, ...r.not_looked_at.map((x) => ({ item: x })), { h2: 'Next time' }, { p: plain(r.next) });
  const q = (s) => { const t = String(s ?? ''); return `"${(/^[=+@\t]|^-\D/.test(t) ? `'${t}` : t).replaceAll('"', '""')}"`; };
  const csv = ['Reference,What it is,Value,Unit,How it was reached,Built from,Source', ...Object.values(book).map((e) => [e.id, e.label, e.value ?? e.text, e.unit ?? '', e.how, (e.from ?? []).map((x) => (typeof x === 'string' ? x : `${x.form} filed ${x.filed}`)).join('; '), e.url ?? e.from?.find((x) => x.url)?.url ?? ''].map(q).join(','))].join('\n');
  return [{ name: `${when} Condition report.docx`, data: writeDocx(b), type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }, { name: `${when} Evidence.csv`, data: `\ufeff${csv}`, type: 'text/csv' }];
}
