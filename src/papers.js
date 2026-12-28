// The owner's own papers: contracts, approval rules, letters. Code finds passages in them, copies out exact words, and holds
// a rule against every payment. An agent chooses the rule and says how to test it. Code does the reading of the list.
import { dated, spoken } from './quick.js';
import { colName, dateOf, dayComesFirst } from './sheets.js';
import { headsOf, testLedger } from './tests.js';

const round = (n) => Math.round(n * 100) / 100, low = (s) => String(s ?? '').toLowerCase(), one = (s) => s.replace(/\s+/g, ' ').trim();
const same = (c) => ({ '“': '"', '”': '"', '‘': "'", '’': "'", '‐': '-', '‑': '-', '–': '-', '—': '-' })[c] ?? c;
/** The letters of a text without its spaces, and where each one stands. A PDF places letters, not words, so spaces can’t be trusted. */
const letters = (s) => { let out = ''; const at = []; for (let i = 0; i < s.length; i++) { if (/\s/.test(s[i])) continue; for (const c of same(s[i]).normalize('NFKC').toLowerCase()) { out += c; at.push(i); } } return { out, at }; };

/** Finds exact words on a page. Gives them as they stand there, with a little of what comes before and after. */
export function locate(page, words) {
  const want = letters(words).out, { out, at } = letters(page), i = want.length < 6 ? -1 : out.indexOf(want); if (i < 0) return null;
  const from = at[i], to = at[i + want.length - 1] + 1, near = 110, a = page.slice(Math.max(0, from - near), from), b = page.slice(to, to + near);
  return { text: one(page.slice(from, to)), before: one(from > near ? a.replace(/^\S*\s/, '') : a), after: one(to + near < page.length ? b.replace(/\s\S*$/, '') : b) };
}
const where = (f, n) => (f.pages.length > 1 ? `${f.name}, page ${n}` : f.name);

/** Enters exact words from a paper. If they stand on another page, the page is put right. */
export function quotePaper(f, { page = 1, words, label, value, unit }, book) {
  label = String(label).replace(/^(?:the )?rules? (?:that|about|on|for)?\s*/i, '');
  const base = { url: `https://app.box.com/file/${f.id}`, ...(value === undefined || value === null ? {} : { value, unit }) };
  if (!f.pages) return { id: book.add('B', { ...base, key: `${f.id}|${page}|${words}|${label}`, label: `${f.name}, page ${page}: ${label}`, text: words, how: 'read by eye, because this file is a scan with no words in it that code can check' }).id, note: 'This file is a scan, so these words could not be checked by code. They are marked as read by eye.' };
  if (words.split(/\s+/).length > 90) throw new Error('That is too long. Quote only the part that states the rule.');
  let n = page, hit = f.pages[page - 1] && locate(f.pages[page - 1], words); if (!hit) for (let i = 0; i < f.pages.length && !hit; i++) if ((hit = locate(f.pages[i], words))) n = i + 1;
  if (!hit) throw new Error(`Those exact words are not in ${f.name}. Copy one unbroken piece as it stands, without dots in place of words.`);
  if (typeof base.value === 'number' && !states(hit.text, base.value)) throw new Error('That number is not in the words you quoted.');
  return { id: book.add('B', { ...base, key: `${f.id}|${n}|${hit.text}|${base.value ?? ''}`, label: `${where(f, n)}: ${label}`, text: hit.text, before: hit.before, after: hit.after, page: n, exact: true, how: `exact words, ${f.pages.length > 1 ? `page ${n}` : 'as they stand in the file'}` }).id, page: n };
}

/** Passages of the papers that hold these words, best first. Lists of entries are left to the ledger tools. */
export function searchPapers(files, words, most = 8) {
  const want = words.map(low), hits = [];
  for (const f of files) (f.pages ?? []).forEach((text, p) => {
    // A piece is a few lines, so that a clause stays with its heading.
    const lines = text.split('\n'); for (let i = 0; i < lines.length; i += 5) { const piece = lines.slice(Math.max(0, i - 1), i + 8).join('\n'), t = low(piece), n = want.filter((w) => t.includes(w)).length; if (n) hits.push({ file: f.id, name: f.name, page: p + 1, score: n + want.reduce((a, w) => a + Math.min(3, t.split(w).length - 1), 0) / 10, i, text: piece.slice(0, 900) }); }
  });
  const out = []; for (const h of hits.sort((a, b) => b.score - a.score)) { if (out.length >= most) break; if (!out.some((o) => o.file === h.file && o.page === h.page && Math.abs(o.i - h.i) < 8)) out.push(h); }
  return out.map(({ score, i, ...h }) => h);
}

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
/** Whether a text states this number, in figures or in words. */
export function states(text, n) {
  for (const m of text.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(k\b|m\b|thousand|million|billion|bn\b)?/gi)) { const v = +m[1].replaceAll(',', '') * ({ k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, bn: 1e9, billion: 1e9 }[low(m[2])] ?? 1); if (Math.abs(v - n) < 0.005) return true; }
  const say = n < 20 ? WORDS[n] : Object.entries(TENS).filter(([, v]) => n - v >= 0 && n - v < 10).map(([w, v]) => (n === v ? w : `${w}[- ]${WORDS[n - v]}`))[0]; return !!say && new RegExp(`\\b${say}\\b`, 'i').test(text);
}
const printed = (text, iso) => { const [y, , d] = iso.split('-'); return text.includes(y) && new RegExp(`(?<!\\d)0?${+d}(?!\\d)`).test(text); };

/**
 * Holds one rule against every entry of a list. `rule` is the reference of its exact words.
 * breaks: over (limit, per entry, month, party, or party and month), dates (outside from–to), blank (columns left empty),
 * list (a column that must hold one of some values), late (more than some days after the date in another column).
 */
export function testRule(parts, map, book, unit, { rule, breaks, limit, per = 'entry', from, to, column, columns, allowed = [], days, party, contains, least, most_amount, dayFirst }) {
  const said = book.get(rule); if (!said.text || !/^B/.test(rule)) throw new Error('First enter the exact words of the rule with quote_paper, and give its reference.');
  const { entries } = testLedger(parts, map, { add: () => ({ id: '' }) }, { dayFirst }), plain = (s) => low(s).replace(/[^a-z0-9 ]/g, '').replace(/\b(ltd|limited|plc|llp|llc|inc|co|company|corp|the)\b/g, '').replace(/\s+/g, ' ').trim();
  const about = entries.filter((x) => (!party || plain(x.who).includes(plain(party))) && (!contains || low(`${x.who} ${x.text} ${x.ref}`).includes(low(contains))) && (least === undefined || x.amount >= least) && (most_amount === undefined || x.amount <= most_amount));
  if (!about.length) throw new Error(`No entries match${party ? ` ${party}` : ''}${contains ? ` ${contains}` : ''}, so there is nothing to hold against the rule. Look at how the names are written in the list.`);
  const cell = (x, name) => { const { at, names } = headsOf(x.sheet), i = names.findIndex((n) => low(n) === low(name).trim()); if (i < 0) throw new Error(`There is no column called "${name}" in ${x.file.name}. The headings are: ${names.filter(Boolean).join(', ')}`); return String(x.sheet.rows[x.row - 1][i] ?? '').trim(); };
  const need = (ok, what) => { if (!ok) throw new Error(what); }, count = (n, a, b = `${a}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? a : b}`, sum = (l) => l.reduce((a, x) => a + x.amount, 0), money = (v) => spoken(v, unit), whom = party ? ` to ${about[0].who}` : '';
  const monthly = (l) => dated(`${l[0].date.slice(0, 7)}-01`).replace(/^1 /, ''); let bad = [], groups = null, unread = 0, first, second, asks, worked = '';
  if (breaks === 'over') {
    need(limit > 0, 'Give the limit as a number.'); need(states(said.text, limit), `The words of ${rule} do not state ${limit}. Quote the line that sets the limit.`);
    if (per === 'entry') { bad = about.filter((x) => x.amount > limit); first = `${count(bad.length, 'payment')}${whom}`; second = `${bad.length === 1 ? 'is' : 'are'} over the ${money(limit)} limit`; asks = `Is any single entry over ${money(limit)}?`; }
    else {
      const key = { month: (x) => x.date?.slice(0, 7), party: (x) => plain(x.who), party_month: (x) => x.date && `${plain(x.who)}|${x.date.slice(0, 7)}` }[per]; need(key, 'per is entry, month, party or party_month.'); const g = new Map(); for (const x of about) { const k = key(x); if (!k) { unread++; continue; } g.set(k, [...(g.get(k) ?? []), x]); }
      groups = [...g.values()].filter((l) => sum(l) > limit).sort((a, b) => sum(b) - sum(a)); bad = groups.flat(); const what = { month: 'month', party: 'supplier', party_month: 'monthly total' }[per]; first = groups.length === 1 ? groups[0][0].who : `${count(groups.length, what)}${whom}`; second = groups.length === 1 ? `went ${money(sum(groups[0]) - limit)} over the ${per === 'month' || per === 'party_month' ? 'monthly ' : ''}limit` : `go over the ${money(limit)} limit`; if (groups.length === 1 && per === 'month' && !party) first = `Payments in ${monthly(groups[0])}`; asks = `Does any ${what} come to more than ${money(limit)}?`;
    }
  } else if (breaks === 'dates') {
    need(from || to, 'Give the first day, the last day, or both, as YYYY-MM-DD.'); need(map.date, 'Name the date column.'); for (const d of [from, to]) if (d && !printed(said.text, d)) worked = ` The date ${dated(d)} is not printed in that line. It was worked out from it.`;
    unread = about.filter((x) => !x.date).length; bad = about.filter((x) => x.date && ((from && x.date < from) || (to && x.date > to))); first = `${count(bad.length, 'payment')}${whom}`; second = `${bad.length === 1 ? 'falls' : 'fall'} outside the agreed dates`; asks = `Is every entry dated ${from ? `from ${dated(from)}` : ''}${from && to ? ' ' : ''}${to ? `up to ${dated(to)}` : ''}?`;
  } else if (breaks === 'blank') { const must = columns?.length ? columns : column ? [column] : []; need(must.length, 'Name the columns that must be filled in.'); const bare = (x) => must.filter((k) => /^\W*$/.test(cell(x, k))); bad = about.filter((x) => bare(x).length); const lacking = must.filter((k) => bad.some((x) => bare(x).includes(k))); column = lacking.length === 1 || must.length === 1 ? (lacking[0] ?? must[0]) : null; first = `${count(bad.length, 'payment')}${whom}`; second = `${bad.length === 1 ? 'has' : 'have'} ${column ? `nothing under “${column}”` : 'a required column empty'}`; asks = `Is ${must.map((k) => `“${k}”`).join(', ')} filled in for every entry?`; if (lacking.length > 1) worked = ` Empty: ${lacking.map((k) => `${k} (${about.filter((x) => bare(x).includes(k)).length.toLocaleString('en-US')})`).join(', ')}.`; }
  else if (breaks === 'list') { need(column && allowed.length, 'Name the column, and the values the rule allows.'); const off = allowed.filter((a) => !low(said.text).includes(low(a))); need(!off.length, `The words of ${rule} do not name ${off.join(', ')}.`); const ok = allowed.map(low); bad = about.filter((x) => { const v = low(cell(x, column)); return !ok.some((a) => v === a || v.includes(a)); }); first = `${count(bad.length, 'payment')}${whom}`; second = `${bad.length === 1 ? 'has' : 'have'} another name under “${column}”`; asks = `Does “${column}” always hold a name the rule allows?`; }
  else if (breaks === 'late') {
    need(days > 0 && column && map.date, 'Give the days, the date column of the list, and in column the heading of the earlier date.'); need(states(said.text, days), `The words of ${rule} do not state ${days}. Quote the line that sets the time.`); const order = dayFirst ?? dayComesFirst(about.map((x) => cell(x, column))) ?? parts[0]?.sheet.dayFirst ?? null, gap = (x) => { const a = dateOf(cell(x, column), !!order); return a && x.date ? (Date.parse(x.date) - Date.parse(a)) / 864e5 : null; };
    unread = about.filter((x) => gap(x) === null).length; bad = about.filter((x) => gap(x) > days); first = `${count(bad.length, 'payment')}${whom}`; second = `came more than ${days} days later`; asks = `Is every entry within ${days} days of “${column}”?`;
  } else throw new Error('breaks is over, dates, blank, list or late.');
  const take = (x) => book.add('B', { key: `${x.file.id}|${x.sheet.name}|${colName(x.col)}${x.row}`, label: `${x.file.name}, row ${x.row}: ${[x.who, x.text].filter(Boolean).join(', ').slice(0, 110)}`, value: x.amount, unit, how: 'as written in the file', cell: `${x.sheet.name}!${colName(x.col)}${x.row}`, end: x.date, url: `https://app.box.com/file/${x.file.id}` }).id;
  const mark = (x) => [x.who, x.ref && !/^\W*$/.test(x.ref) ? `number ${x.ref.slice(0, 24)}` : '', x.date ? dated(x.date) : ''].filter(Boolean).join(', ') || `Row ${x.row}`, lists = [...new Set(parts.map((p) => p.file.name))].join(', ');
  const total = bad.length ? book.add('B', { key: `rule|${rule}|${breaks}|${per}|${limit ?? days ?? `${from}${to}` }|${column ?? ''}|${party ?? ''}|${contains ?? ''}`, label: `Payments that do not follow ${said.label}`, value: round(sum(bad)), unit, how: `added up by code from ${count(bad.length, 'entry', 'entries')} in ${lists}`, url: `https://app.box.com/file/${parts[0].file.id}` }).id : null;
  const show = groups ? groups.slice(0, 6).map((l) => { const name = per === 'month' ? monthly(l) : per === 'party' ? l[0].who : `${l[0].who}, ${monthly(l)}`; return { id: book.add('B', { key: `rule|${rule}|${per}|${name}`, label: `${name}, total`, value: round(sum(l)), unit, how: `added up by code from ${count(l.length, 'entry', 'entries')} in ${lists}`, url: `https://app.box.com/file/${l[0].file.id}` }).id, is: `${count(l.length, 'payment')} in ${name}`.replace(/ in (?=[^,]*$)/, per === 'party' ? ' to ' : ' in ') }; }) : [...bad].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, 6).map((x) => ({ id: take(x), is: mark(x) }));
  // One total is shown with the payments that make it up.
  const facts = show.slice(); if (groups?.length === 1 && groups[0].length > 1) show.push(...[...groups[0]].sort((a, b) => b.amount - a.amount).slice(0, 5).map((x) => ({ id: take(x), is: mark(x) })));
  const source = said.label.split(': ')[0], n = groups ? groups.length : bad.length, b0 = show.length ? book.entries[show[0].id].value : 0, held = `I held ${count(about.length - unread, 'payment')} against this line.`, some = groups ? `${n === 1 ? `${show[0]?.is} come to ${money(sum(bad))}` : `${count(n, 'total')} are higher, ${money(sum(bad))} in all`}, where the limit is ${money(limit)}${n === 1 ? '' : ' each'}.` : n === 1 ? `One does not follow it: ${money(sum(bad))}.` : `${count(n, 'does', 'do')} not follow it, ${money(sum(bad))} in all.`;
  return {
    test: `Rule: ${said.label.split(': ').slice(1).join(': ') || source}`, asks, rule, result: n ? 'stands out' : 'holds', count: n, checked: about.length - unread, unread, total,
    detail: `${count(about.length - unread, 'entry', 'entries')} held against ${source}. ${n ? `${count(bad.length, 'does', 'do')} not follow it, ${money(sum(bad))} in all.` : 'All of them follow it.'}${unread ? ` ${count(unread, 'entry', 'entries')} could not be tested, because a date is missing.` : ''}${worked}`,
    figures: show.map((x) => x.id), rows: bad.slice(0, 400).map((x) => `${x.file.id}|${x.row}`),
    ...(n ? { sides: { first, second, left: 'What the paper says', right: 'What was paid', items: show, more: Math.max(0, n - facts.length), what: `${held} ${some}${worked}`, matters: 'A payment outside the rules may be one nobody agreed to.', innocent: 'There may be a newer version of this rule, or someone may have approved an exception.', question: `${source} says “${said.text.length > 150 ? `${said.text.slice(0, 150).replace(/\s\S*$/, '')} …` : said.text.replace(/[.;,]$/, '')}”. ${groups ? `But ${show[0].is} come to ${money(b0)}` : `But ${n === 1 ? 'there is' : `there are ${n}, such as`} ${money(b0)} to ${show[0].is}`}. Who approved that?` } } : {}),
  };
}
