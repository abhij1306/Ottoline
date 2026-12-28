// The owner's own books. A list of payments has no quarters to hang, so its entries are laid out one by one and the tests mark them.
import { Book } from './book.js';
import { colName, readCsv, readXlsx, textOf } from './sheets.js';
import { guessColumns, testLedger } from './tests.js';
const MOST = 3000, round = (n) => Math.round(n * 100) / 100;
const plain = (name) => name.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]/g, '').replace(/\b(ltd|limited|plc|llp|llc|inc|co|company|corp|corporation|the|uk|and|group|pvt|private)\b/g, '').replace(/\s+/g, ' ').trim();

/** Finds the largest run of files that hold one list with the same headings. */
export async function findLedger(bench, files) {
  const lists = files.filter((f) => /\.(csv|tsv|xlsx)$/i.test(f.name)), opened = new Map(lists.map((f) => [f.id, bench.caseFile(f.id).catch(() => null)]));
  const sets = new Map(); for (const f of files) {
    if (!/\.(csv|tsv|xlsx)$/i.test(f.name)) continue; const open = await opened.get(f.id); if (!open) continue;
    for (const sheet of open.sheets ?? []) { const map = guessColumns(sheet); if (!map) continue; const k = JSON.stringify(map).toLowerCase(), s = sets.get(k) ?? { map, parts: [], n: 0 }; s.parts.push({ file: { id: open.id, name: open.name }, sheet }); s.n += sheet.rows.length; sets.set(k, s); }
  }
  return [...sets.values()].sort((a, b) => b.n - a.n)[0] ?? null;
}
/** Runs the tests and keeps what the page needs to draw every entry. */
export function layOut(found, book, unit) {
  const { entries, tests, ...r } = testLedger(found.parts, found.map, book, { unit }), files = found.parts.map((p) => p.file), at = new Map(files.map((f, i) => [f.id, i]));
  const rows = (entries.length > MOST ? [...entries].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, MOST) : entries).map((x) => ({ k: `${x.file.id}|${x.row}`, f: at.get(x.file.id), n: x.row, d: x.date, w: x.who.slice(0, 80), t: x.text.slice(0, 90), r: x.ref.slice(0, 40), a: x.amount }));
  return { ledger: { ...r, unit, files, map: found.map, entries: rows, left: entries.length - rows.length }, tests };
}

/** Adds up, sorts and filters entries, so an agent can ask questions of a list it could never read whole. */
export function askLedger(parts, map, book, unit, { group_by, contains, party, from, to, least, most, show = 20, dayFirst }) {
  const { entries } = testLedger(parts, map, { add: () => ({ id: '' }) }, { dayFirst }), low = (s) => String(s ?? '').toLowerCase();
  const kept = entries.filter((x) => (!contains || low(`${x.who} ${x.text} ${x.ref}`).includes(low(contains))) && (!party || plain(x.who).includes(plain(party) || low(party))) && (!from || x.date >= from) && (!to || (x.date && x.date <= to)) && (least === undefined || x.amount >= least) && (most === undefined || x.amount <= most)), n = Math.min(40, show);
  const what = [contains && `containing “${contains}”`, party && `to ${party}`, (from || to) && `${from ?? ''} to ${to ?? ''}`, least !== undefined && `of ${least} or more`, most !== undefined && `of ${most} or less`].filter(Boolean).join(', '), where = parts.map((p) => p.file.name).join(', '), url = `https://app.box.com/file/${parts[0].file.id}`;
  const enter = (label, list) => book.add('B', { key: `ask|${where}|${label}|${what}`, label: `${label}${what ? ` (${what})` : ''}`, value: round(list.reduce((a, x) => a + x.amount, 0)), unit, how: `added up by code from ${list.length} entr${list.length === 1 ? 'y' : 'ies'} in ${where}`, url }).id, total = { entries: kept.length, sum: kept.length ? enter('All matching entries', kept) : null, worth: round(kept.reduce((a, x) => a + x.amount, 0)) };
  if (!group_by) return { total, largest: [...kept].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, n).map((x) => ({ id: book.add('B', { key: `${x.file.id}|${x.sheet.name}|${colName(x.col)}${x.row}`, label: `${x.file.name}, row ${x.row}: ${[x.who, x.text].filter(Boolean).join(', ').slice(0, 110)}`, value: x.amount, unit, how: 'as written in the file', cell: `${x.sheet.name}!${colName(x.col)}${x.row}`, end: x.date, url: `https://app.box.com/file/${x.file.id}` }).id, row: x.row, file: x.file.name, date: x.date, party: x.who, ref: x.ref, text: x.text, amount: x.amount })) };
  const key = { party: (x) => plain(x.who) || x.who, month: (x) => x.date?.slice(0, 7) ?? 'no date', kind: (x) => x.text, reference: (x) => x.ref, file: (x) => x.file.name }[group_by], g = new Map(); for (const x of kept) { const k = key(x); g.set(k, [...(g.get(k) ?? []), x]); }
  return { total, groups: g.size, shown: [...g].map(([k, l]) => ({ k, l, sum: l.reduce((a, x) => a + x.amount, 0) })).sort((a, b) => (group_by === 'month' ? (a.k < b.k ? -1 : 1) : Math.abs(b.sum) - Math.abs(a.sum))).slice(0, n).map(({ k, l, sum }) => { const names = [...new Set(l.map((x) => x.who))]; return { name: group_by === 'party' ? names[0] : k, id: enter(`${group_by === 'party' ? names[0] : k}, total`, l), sum: round(sum), entries: l.length, ...(group_by === 'party' && names.length > 1 ? { also_written: names.slice(1, 5) } : {}), first: l.reduce((a, x) => (x.date && (!a || x.date < a) ? x.date : a), null), last: l.reduce((a, x) => (x.date && (!a || x.date > a) ? x.date : a), null) }; }) };
}

/** A list someone dropped on the page. It is read and tested in memory, and nothing of it is written down. */
export function dropped(name, data, unit) {
  const kind = name.split('.').pop().toLowerCase(); let sheets; try { sheets = kind === 'xlsx' ? readXlsx(data) : ['csv', 'tsv', 'txt'].includes(kind) ? [{ name, rows: readCsv(textOf(data)) }] : null; } catch { throw new Error('I could not read that file.'); } if (!sheets) throw new Error('Drop a .csv or .xlsx file.');
  const file = { id: 'dropped', name: name.slice(0, 80) }, found = sheets.map((sheet) => ({ map: guessColumns(sheet), parts: [{ file, sheet }] })).filter((x) => x.map).sort((a, b) => b.parts[0].sheet.rows.length - a.parts[0].sheet.rows.length)[0];
  if (!found) throw new Error('I looked for a list of entries, with headings such as Date, Supplier and Amount, and did not find one.'); if (found.parts[0].sheet.rows.length > 60_000) throw new Error('That is over 60,000 rows, which is more than I test here.');
  const book = new Book({}), laid = layOut(found, book, unit); for (const e of Object.values(book.entries)) delete e.url; return { company: { own: true, dropped: true, name: file.name, unit }, papers: [file], book: book.entries, ...laid };
}
