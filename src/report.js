// The report as files for Box: a Word document, and the evidence behind it as a spreadsheet.
import { writeDocx } from './sheets.js';
import { monthOf } from './figures.js';
export const say = (e) => {
  if (!e) return ''; if (typeof e.value !== 'number') return `“${e.text}”`; const v = e.value, a = Math.abs(v), n = (x, d) => x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }), sign = v < 0 ? '−' : '';
  const mark = { USD: '$', GBP: '£', EUR: '€', INR: '₹' }[e.unit]; if (mark) return a >= 1e9 ? `${sign}${mark}${n(a / 1e9, 1)} billion` : a >= 1e6 ? `${sign}${mark}${n(a / 1e6, a < 1e7 ? 1 : 0)} million` : `${sign}${mark}${n(a, 0)}`; if (e.unit === '%') return `${sign}${n(a, 1)}%`; return `${sign}${n(a, Number.isInteger(a) ? 0 : 1)}${['amount', 'count', 'pure'].includes(e.unit) ? '' : ` ${e.unit}`}`;
};
const plain = (t) => String(t).replace(/\s?\[[FSQB\d,\s]+\]/g, '');
export function reportFiles(state, rulings = {}) {
  const r = state.report, book = state.book, F = (id) => state.findings[id], when = r.at.slice(0, 10), b = [{ h1: `Report: ${state.company.name}` }, { small: `Examined by Ottoline, an AI, on ${when}. ${state.easel ? `Newest quarter filed: ${monthOf(state.easel.ends.at(-1))}.` : `Files read: ${state.papers.map((f) => f.name).join(', ')}.`} Things to explain, not verdicts. No score and no investment advice.` }, { p: plain(r.opening) }, { h2: 'Things to explain' }];
  for (const k of r.keep) { const f = F(k.finding); b.push({ h3: f.title }, ...plain(f.says).split(/\n+/).filter(Boolean).map((p) => ({ p })), { p: `Why it matters: ${plain(k.matters)}` }); if (k.despite) b.push({ p: `Why it is kept: ${plain(k.despite)}` }); for (const d of f.doubts ?? []) b.push({ p: `The source checker still doubts a source here: ${plain(d)}` }); if (f.defence) b.push({ p: `A normal explanation (${f.defence.weight}): ${plain(f.defence.says)}` }); b.push({ p: `What would settle it: ${plain(f.question)}` }); const ruling = rulings[k.finding]; if (ruling) b.push({ p: `Your ruling: ${ruling.ruling}${ruling.why ? `. ${ruling.why}` : ''}` }); for (const id of new Set([f.amount, ...f.evidence])) { const e = book[id]; b.push({ item: `${id}  ${e.label}: ${say(e)}`, link: e.url ?? e.from?.find((x) => x.url)?.url }); } }
  if (!r.keep.length) b.push({ p: 'Nothing here needed explaining.' });
  b.push({ h2: 'The kindest reading' }, { p: plain(r.kindest) }); const holds = Object.values(state.team).flatMap((t) => t.holds ?? []); if (holds.length) b.push({ h2: 'Checked, and it holds' }, ...holds.map((h) => ({ item: plain(h) })));
  if (r.set_aside.length) b.push({ h2: 'Set aside' }, ...r.set_aside.map((s) => ({ item: `${F(s.finding).title}. ${plain(s.why)}` }))); b.push({ h2: 'Not looked at' }, ...r.not_looked_at.map((x) => ({ item: x })), { h2: 'Next time' }, { p: plain(r.next) });
  return [{ name: `${when} Report.docx`, data: writeDocx(b), type: WORD }, { name: `${when} Evidence.csv`, data: evidence(book), type: 'text/csv' }];
}
const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
/** Every piece of evidence as a spreadsheet. A cell that a spreadsheet would run as a formula is defused. */
export function evidence(book) {
  const q = (s) => { const t = String(s ?? ''); return `"${(/^[=+@\t]|^-\D/.test(t) ? `'${t}` : t).replaceAll('"', '""')}"`; };
  return `\ufeff${['Reference,What it is,Value,Unit,How it was reached,Built from,Source', ...Object.values(book).map((e) => [e.id, e.label, e.value ?? e.text, e.unit ?? '', e.how, (e.from ?? []).map((x) => (typeof x === 'string' ? x : `${x.form} filed ${x.filed}`)).join('; '), e.url ?? e.from?.find((x) => x.url)?.url ?? ''].map(q).join(','))].join('\n')}`;
}

const VERDICT = { explained: 'Explained by the sources', partly: 'Explained in part', open: 'Still open' }, date = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
/** What a piece of evidence was taken from, in a few words. */
export const from = (e) => (!e ? '' : e.form ? `Form ${e.form}` : e.from?.some((x) => x?.form) ? `Form ${e.from.find((x) => x?.form).form}` : e.id[0] === 'S' ? 'worked out by code' : e.label.split(/: |, row/)[0].slice(0, 60));
/** A finished investigation as a Word file and its evidence as a spreadsheet. */
export function caseFiles(state) {
  const { book, close, leads } = state, when = state.at.slice(0, 10), name = state.company.own && state.company.dropped ? 'your files' : (state.company.called ?? state.company.name), b = [{ h1: `Case file: ${name}` }, { small: `Investigated by Ottoline, an AI, on ${date(state.at)}. ${state.easel ? `Newest quarter filed: ${monthOf(state.easel.ends.at(-1))}.` : `Files read: ${state.papers.map((f) => f.name).join(', ')}.`} These are questions to ask, not proof of anything wrong. No score and no investment advice.` }, { h2: `${close.first} ${close.second}` }, { p: plain(close.summary) }];
  for (const l of leads) {
    b.push({ h2: l.ask }); if (!l.verdict) { b.push({ p: 'This trail was not finished.' }); continue; }
    b.push({ h3: `${l.first} ${l.second}` }, { p: `${VERDICT[l.verdict]}. ${plain(l.answer)}` }); if (l.left) b.push({ table: [['', ''], [l.left_is, say(book[l.left])], [l.right_is, say(book[l.right])]].slice(1) });
    for (const t of l.rules ?? []) { const said = book[t.rule]; b.push({ p: `The rule, word for word: “${said?.text ?? ''}” (${said?.label.split(': ')[0] ?? ''})` }, { p: `${t.sides.first} ${t.sides.second}. ${plain(t.sides.what)}` }, ...t.sides.items.map((x) => ({ item: `${x.is}: ${say(book[x.id])}` }))); if (t.sides.more) b.push({ small: `and ${t.sides.more} more` }); }
    b.push({ h3: 'The trail' }, ...l.trail.map((t) => ({ item: `${date(t.when)}${t.when ? ', ' : ''}${from(book[t.evidence])}: ${plain(t.what)}`, link: book[t.evidence]?.url ?? book[t.evidence]?.from?.find((x) => x?.url)?.url })));
    for (const d of l.doubts ?? []) b.push({ p: `The second reader doubts one source here (${d.ref}): ${plain(d.why)}` }); b.push({ h3: 'What to ask' }, { p: plain(l.question) });
  }
  if (state.beside) { const r = state.beside; b.push({ h2: `Beside ${r.who[1]}` }, { table: [['', ...r.who], ...r.rows.map((x) => [x.label, say(book[x.left]), say(book[x.right])])] }, { p: r.innocent }); }
  b.push({ h2: 'What to look at next' }, { p: plain(close.next) }, { h2: 'What my checks found' }, ...state.tests.filter((t) => t.result !== 'could not run').map((t) => ({ item: `${t.test}: ${t.result === 'stands out' ? 'stands out' : 'fine'}. ${plain(t.detail ?? '')}` })));
  const cannot = state.tests.filter((t) => t.result === 'could not run'); if (cannot.length) b.push({ h2: 'What I could not check' }, ...cannot.map((t) => ({ item: `${t.test}: ${t.why}` })));
  return [{ name: `${name} case file, ${when}.docx`, data: writeDocx(b), type: WORD }, { name: `${name} evidence, ${when}.csv`, data: evidence(book), type: 'text/csv' }];
}
