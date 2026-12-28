// Tests that code can run by itself: on a company's filed quarters, and on a ledger from the owner's own files.
// Each answers "stands out", "holds" or "could not run", with the figures it used. A test that stands out is a question, not a verdict.
import { amount, colName, dateOf, dayComesFirst } from './sheets.js';
import { MEASURES, monthOf } from './figures.js';
const mid = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length >> 1; return s.length % 2 ? s[n] : (s[n - 1] + s[n]) / 2; };
const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

export function testQuarters(figs, book, { quarters = 9 } = {}) {
  const ends = figs.quarters(quarters), out = [], last = ends.length - 1, m = {}, ids = {};
  for (const key of Object.keys(MEASURES)) {
    const l = figs.measure(key, ends); m[key] = l?.values.map((v) => v?.value ?? null) ?? ends.map(() => null);
    ids[key] = l?.values.map((v) => v && book.filed(figs.name, `${l.label}, ${v.months ? 'quarter to ' : 'at end of '}${monthOf(v.end)}`, v, { cik: figs.cik, tag: l.tag }).id) ?? [];
  }
  const say = (test, asks, needs, run) => {
    const lacking = needs.filter((k) => m[k].slice(-2).some((v) => v === null)); if (lacking.length) { out.push({ test, asks, result: 'could not run', why: `No recent figure for ${lacking.map((k) => MEASURES[k][0].toLowerCase()).join(', ')}.` }); return; }
    const r = run(); if (r.cannot) { out.push({ test, asks, result: 'could not run', why: r.cannot }); return; } out.push({ test, asks, result: r.odd ? 'stands out' : 'holds', detail: r.detail, figures: r.figures?.filter(Boolean) });
  };
  const S = (label, exp, unit) => book.sum(label, exp, unit).id, at = (k, i) => ids[k][i], q = (i) => monthOf(ends[i]), val = (id) => book.get(id).value;
  const change = (k, i) => (m[k][i - 1] ? S(`${MEASURES[k][0]}, change in the quarter to ${q(i)}`, `(${at(k, i)} - ${at(k, i - 1)}) / abs(${at(k, i - 1)}) * 100`, '%') : null);
  const share = (label, a, b, i) => (m[a][i] !== null && m[b][i] ? S(`${label}, ${q(i)}`, `${at(a, i)} / ${at(b, i)} * 100`, '%') : null);
  const recent = [last - 3, last - 2, last - 1, last].filter((i) => i > 0);

  say('Profit against cash', 'Did profit arrive as cash over the last four quarters?', ['net_income', 'cash_from_operations', 'total_assets'], () => {
    const four = recent.filter((i) => m.net_income[i] !== null && m.cash_from_operations[i] !== null); if (four.length < 4) return { cannot: 'Fewer than four quarters have both figures.' };
    const gap = S(`Profit less cash from operations, four quarters to ${q(last)}`, `(${four.map((i) => at('net_income', i)).join(' + ')}) - (${four.map((i) => at('cash_from_operations', i)).join(' + ')})`, 'USD'), part = S('That gap against total assets', `${gap} / ${at('total_assets', last)} * 100`, '%');
    return { odd: val(part) > 6, detail: `Profit was ahead of cash by ${round(val(part))}% of total assets.`, figures: [gap, part] };
  });
  for (const [k, name] of [['receivables', 'Customers owe more than sales explain'], ['inventory', 'Stock grows faster than sales']]) say(name, `Did ${MEASURES[k][0].toLowerCase()} outgrow sales over a year?`, [k, 'sales'], () => {
    if (last < 4 || !m[k][last - 4] || !m.sales[last - 4]) return { cannot: 'No figure from a year earlier.' };
    const a = S(`${MEASURES[k][0]}, change over the year to ${q(last)}`, `(${at(k, last)} / ${at(k, last - 4)} - 1) * 100`, '%'), b = S(`Sales, change over the year to ${q(last)}`, `(${at('sales', last)} / ${at('sales', last - 4)} - 1) * 100`, '%');
    return { odd: val(a) - val(b) > 20, detail: `${MEASURES[k][0]} ${round(val(a))}%, sales ${round(val(b))}%.`, figures: [a, b] };
  });
  say('Margin jumps', 'Did gross margin move far more than it usually does (its largest move left out)?', ['gross_profit', 'sales'], () => {
    const g = ends.map((_, i) => share('Gross margin', 'gross_profit', 'sales', i)), moves = g.map((x, i) => (i && x && g[i - 1] ? S(`Gross margin, change in points, ${q(i)}`, `${x} - ${g[i - 1]}`, 'points') : null)), size = moves.filter(Boolean).map((x) => Math.abs(val(x))), usual = mid(size.length > 2 ? [...size].sort((x, y) => x - y).slice(0, -1) : [0]);
    if (size.length < 3) return { cannot: 'Too few quarters to know what is usual.' };
    const big = moves.filter((x, i) => x && recent.includes(i) && Math.abs(val(x)) > Math.max(3, 2 * usual)); return { odd: big.length > 0, detail: `A usual move is ${round(usual)} points. ${big.map((x) => `${book.get(x).label.split(', ').at(-1)}: ${round(val(x))}`).join('; ') || 'No recent move is much larger.'}`, figures: [...g.slice(-5), ...big] };
  });
  say('Wrong-way signs', 'Did a cost or charge turn into a gain?', [], () => {
    const bad = []; for (const k of ['inventory_write_down', 'research', 'overheads', 'share_pay', 'depreciation', 'capital_spending', 'tax']) for (const i of recent) if (m[k][i] !== null && m[k][i] < 0 && m.net_income[i] > 0) bad.push(at(k, i));
    return { odd: bad.length > 0, detail: bad.map((x) => `${book.get(x).label} is negative`).join('; ') || 'Every charge has its usual sign.', figures: bad };
  });
  say('A year in one quarter', 'Did one quarter carry an unusual part of the year?', ['net_income', 'cash_from_operations'], () => {
    let any = false; const big = []; for (const k of ['net_income', 'cash_from_operations', 'operating_income']) { const v = recent.map((i) => m[k][i]); if (v.length < 4 || v.some((x) => x === null)) continue; any = true; const total = v.reduce((a, b) => a + b, 0), top = v.indexOf(Math.max(...v)); if (total > 0 && v[top] / total > 0.6) big.push(S(`${q(recent[top])} as a part of four quarters’ ${MEASURES[k][0].toLowerCase()}`, `${at(k, recent[top])} / (${recent.map((i) => at(k, i)).join(' + ')}) * 100`, '%')); }
    if (!any) return { cannot: 'Fewer than four quarters are complete.' };
    return { odd: big.length > 0, detail: big.map((x) => `${book.get(x).label}: ${round(val(x), 0)}%`).join('; ') || 'No quarter is over 60% of the year.', figures: big };
  });
  say('Tax rate', 'Did the tax rate move a long way?', ['tax', 'net_income'], () => {
    const r = recent.map((i) => (m.tax[i] !== null && m.net_income[i] + m.tax[i] > 0 ? S(`Tax as a part of profit before tax, ${q(i)}`, `${at('tax', i)} / (${at('tax', i)} + ${at('net_income', i)}) * 100`, '%') : null)).filter(Boolean), v = r.map(val);
    return { odd: v.length > 1 && Math.max(...v) - Math.min(...v) > 10, detail: v.map((x) => `${round(x)}%`).join(', '), figures: r };
  });
  say('Suppliers carrying the cash', 'Did what is owed to suppliers swing against cost of sales?', ['payables', 'cost_of_sales'], () => {
    const d = recent.map((i) => S(`Days owed to suppliers, ${q(i)}`, `${at('payables', i)} / ${at('cost_of_sales', i)} * 91`, 'days')), v = d.map(val); return { odd: Math.max(...v) > 1.6 * Math.min(...v), detail: v.map((x) => `${round(x, 0)} days`).join(', '), figures: d };
  });
  say('Promised against contracted', 'Is far more promised to suppliers than customers have contracted?', ['purchase_commitments', 'contracted_sales'], () => {
    const r = recent.map((i) => (m.purchase_commitments[i] && m.contracted_sales[i] ? S(`Purchase commitments per dollar of contracted sales, ${q(i)}`, `${at('purchase_commitments', i)} / ${at('contracted_sales', i)}`, 'times') : null)).filter(Boolean); return { odd: r.length && val(r.at(-1)) > 1.5, detail: r.map((x) => `${round(val(x))} times`).join(', '), figures: r };
  });
  say('The sums agree', 'Does sales less cost of sales give the gross profit filed?', ['sales', 'cost_of_sales', 'gross_profit'], () => {
    const bad = recent.filter((i) => m.sales[i] !== null && Math.abs(m.sales[i] - m.cost_of_sales[i] - m.gross_profit[i]) > Math.abs(m.sales[i]) * 0.001); return { odd: bad.length > 0, detail: bad.length ? `They differ in ${bad.map(q).join(', ')}.` : 'They agree in each of the last four quarters.', figures: bad.flatMap((i) => [at('sales', i), at('cost_of_sales', i), at('gross_profit', i)]) };
  });
  const re = figs.repainted({ since: ends[0] }), rows = re.slice(0, 12).flatMap((x) => [['first', x.first], ['later', x.later]].map(([w, v]) => book.filed(figs.name, `${x.label}, period to ${monthOf(x.end)}, ${w} reported`, { ...v, end: x.end, unit: x.unit, how: `${w} reported ${v.from[0].filed}` }, { cik: figs.cik, tag: x.tag }).id));
  out.push({ test: 'Repainted figures', asks: 'Was a period reported with one figure and later with another?', result: re.length ? 'stands out' : 'holds', detail: re.length ? `${re.length} changed: ${[...new Set(re.map((x) => x.label))].join(', ')}. A change of presentation can do this.` : 'No main figure was changed later.', figures: rows });
  out.push({ test: 'Just beating forecasts', asks: 'Do profits land a hair above what analysts expected?', result: 'could not run', why: 'It needs analysts’ forecasts, which are not in the filings.' });
  return out;
}

/** Finds a column by its heading, whatever its capitals and spaces. */
const headsOf = (sheet) => { const at = Math.max(0, sheet.rows.findIndex((r) => r.filter((c) => typeof c === 'string' && c.trim()).length >= 2)); return { at, names: sheet.rows[at].map((c) => String(c).trim()) }; };
const LIKELY = { amount: /^(net |gross |total |invoice )*(amount|value|total|sum|net|gross)\b|amount/i, date: /date|posted/i, who: /supplier|vendor|payee|merchant|customer|counterpart|beneficiary|employee|name/i, reference: /transaction|invoice|voucher|document|reference|\bref\b|number|\bno\b|\bid\b/i, description: /description|narrative|details|memo|expense type|purpose/i };
/** A first guess at which column is which, from the headings. Null if the sheet does not look like a list of entries. */
export function guessColumns(sheet) {
  if (sheet.rows.length < 5) return null; const { at, names } = headsOf(sheet), map = {}, body = sheet.rows.slice(at + 1, at + 40), used = new Set();
  for (const [k, re] of Object.entries(LIKELY)) { const i = names.findIndex((n, j) => n && !used.has(j) && re.test(n) && (k !== 'amount' || body.filter((r) => amount(r[j]) !== null).length > body.length * 0.6)); if (i >= 0) { map[k] = names[i]; used.add(i); } }
  return map.amount && (map.who || map.date) ? map : null;
}

/** Tests on lists of entries, such as journals, payments or invoices. One list may run over several files. `map` names the columns by their heading. */
export function testLedger(parts, map, book, { limit = 0, period, dayFirst, unit = 'amount' } = {}) {
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase(), totals = []; let columns, order = dayFirst ?? null;
  const lists = parts.map(({ file, sheet }) => { const { at, names } = headsOf(sheet), col = (k) => { if (!map[k]) return -1; const i = names.findIndex((n) => same(n, String(map[k]))); if (i < 0) throw new Error(`There is no column called "${map[k]}" in ${file.name}. The headings are: ${names.filter(Boolean).join(', ')}`); return i; }; columns ??= names; const c = { amount: col('amount'), date: col('date'), who: col('who'), ref: col('reference'), text: col('description') }; if (c.amount < 0) throw new Error('Name the column that holds the amount.'); if (c.date >= 0) order ??= dayComesFirst(sheet.rows.slice(at + 1).map((r) => r[c.date])); return { file, sheet, at, c }; });
  const c = lists[0].c, cellIn = (r, i) => (i < 0 ? '' : String(r[i] ?? '').trim()), many = lists.length > 1;
  const rows = lists.flatMap(({ file, sheet, at, c }) => {
    const all = sheet.rows.slice(at + 1).map((r, i) => ({ file, sheet, col: c.amount, row: at + i + 2, amount: amount(r[c.amount]), date: c.date < 0 ? null : dateOf(r[c.date], !!order), who: cellIn(r, c.who), ref: cellIn(r, c.ref), text: cellIn(r, c.text) })).filter((x) => x.amount !== null && x.amount !== 0);
    // A last row with an amount and nothing else is the file's own total, not an entry.
    const z = all.at(-1); if (all.length > 3 && z && !z.date && (/^\W*(grand )?totals?\b/i.test(z.who || z.ref || z.text) || (!z.who && c.who >= 0) || (!z.who && !z.ref) || Math.abs(all.slice(0, -1).reduce((a, x) => a + x.amount, 0) / z.amount - 1) < 1e-6)) { all.pop(); totals.push({ ...z, adds: all.reduce((a, x) => a + x.amount, 0) }); } return all;
  });
  if (!rows.length) throw new Error('There are no entries with an amount in that column.');
  const take = (x) => book.add('B', { key: `${x.file.id}|${x.sheet.name}|${colName(x.col)}${x.row}`, label: `${x.file.name}, row ${x.row}${x.text || x.who ? `: ${[x.who, x.text].filter(Boolean).join(', ').slice(0, 110)}` : ''}`, value: x.amount, unit, how: 'as written in the file', cell: `${x.sheet.name}!${colName(x.col)}${x.row}`, end: x.date, url: `https://app.box.com/file/${x.file.id}` }).id;
  const out = [], put = (test, asks, bad, detail, sound = 'None found.') => out.push({ test, asks, result: bad.length ? 'stands out' : 'holds', detail: bad.length ? detail : sound, count: bad.length, figures: [...bad].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, 12).map(take), rows: bad.slice(0, 400).map((x) => `${x.file.id}|${x.row}`) }), cannot = (test, asks, why) => out.push({ test, asks, result: 'could not run', why });
  if (totals.length) { const off = totals.filter((t) => Math.abs(t.amount - t.adds) > 0.5); put('The total adds up', 'Do the entries come to the total printed under them?', off, off.map((t) => `${t.file.name}: the printed total is ${round(t.amount, 2)} and the entries add to ${round(t.adds, 2)}, a difference of ${round(t.amount - t.adds, 2)}.`).join(' '), `${totals.length === 1 ? 'The entries come' : 'In each file the entries come'} to the printed total.`); }
  const size = rows.map((x) => Math.abs(x.amount)), total = size.reduce((a, b) => a + b, 0), hidden = (t) => /^\W*(redacted|withheld|n\/?a)?\W*$/i.test(t), groups = new Map(); for (const x of rows) { if (hidden(x.who) && hidden(x.ref)) continue; const k = [x.amount, x.who.toLowerCase(), c.ref < 0 ? x.date : x.ref.toLowerCase()].join('|'); groups.set(k, [...(groups.get(k) ?? []), x]); }
  // A repeat that was taken back by a credit to the same party has been put right, so it is not raised again.
  // Each credit answers for one repeat only, and must not be older than the charge.
  const answers = () => { const left = rows.filter((x) => x.amount < 0 && x.who); return (g) => { if (g[0].amount <= 0 || !g[0].who) return false; const first = g.map((x) => x.date).filter(Boolean).sort()[0] ?? '', fit = left.filter((x) => x.amount === -g[0].amount && x.who.toLowerCase() === g[0].who.toLowerCase() && (!x.date || x.date >= first)).slice(0, g.length - 1); if (fit.length < g.length - 1) return false; for (const x of fit) left.splice(left.indexOf(x), 1); return true; }; };
  const back = (n) => (n ? ` ${n} more set${n === 1 ? ' was' : 's were'} taken back by a credit.` : '');
  const allTwins = [...groups.values()].filter((g) => g.length > 1 && (g[0].who || g[0].date)), twinRight = answers(), twins = allTwins.filter((g) => !twinRight(g)); put('Entered twice', 'Is the same amount to the same party there more than once?', twins.flat(), `${twins.length} ${twins.length === 1 ? 'set' : 'sets'} of matching entries${many && twins.some((g) => new Set(g.map((x) => x.file.id)).size > 1) ? `, ${twins.filter((g) => new Set(g.map((x) => x.file.id)).size > 1).length} of them across two files` : ''}. The repeats come to ${round(twins.reduce((a, g) => a + g.slice(1).reduce((b, x) => b + x.amount, 0), 0), 2)}.${back(allTwins.length - twins.length)}`, allTwins.length ? `None still stand.${back(allTwins.length)}` : undefined);
  if (c.ref >= 0) {
    const bare = (t) => t.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/(^|[a-z])0+(?=\d)/g, '$1'), g = new Map(); for (const x of rows) { const n = bare(x.ref); if (x.amount > 0 && n.length > 2 && /\d/.test(n) && !hidden(x.ref)) { const k = `${x.amount}|${n}`; g.set(k, [...(g.get(k) ?? []), x]); } }
    const nearRight = answers(), near = [...g.values()].filter((l) => new Set(l.map((x) => `${x.ref.toLowerCase()}|${x.who.toLowerCase()}`)).size > 1 && !nearRight(l)); put('One invoice, written two ways', 'Is one invoice number there twice for the same amount, with other punctuation or another supplier name?', near.flat(), `${near.length} ${near.length === 1 ? 'set' : 'sets'}. A new supplier record or a typing slip can hide a second payment.`);
  }
  if (c.ref >= 0 && c.date >= 0) { const g = new Map(); for (const x of rows) if (x.amount > 0 && x.date && !hidden(x.who)) { const k = [x.amount, x.who.toLowerCase(), x.date].join('|'); g.set(k, [...(g.get(k) ?? []), x]); } const sets = [...g.values()].filter((l) => new Set(l.map((x) => x.ref)).size > 1), dayRight = answers(), pairs = sets.filter((l) => !dayRight(l)); put('Same day, same sum, new number', 'Was the same party paid the same amount on one day under two numbers?', pairs.flat(), `${pairs.length} ${pairs.length === 1 ? 'set' : 'sets'}. Several real orders at one price look the same.${back(sets.length - pairs.length)}`, sets.length ? `None still stand.${back(sets.length)}` : undefined); }
  const typical = mid(size), whole = rows.filter((x) => Math.abs(x.amount) >= Math.max(1000, typical) && Math.abs(x.amount) % 1000 === 0); put('Round sums', 'Are there large, perfectly round amounts?', whole, `${whole.length} of ${rows.length} entries are round thousands of at least ${Math.round(Math.max(1000, typical))}.`);
  const top = rows.filter((x) => Math.abs(x.amount) > total * 0.05); put('A few carry the total', 'Does any one entry hold over 5% of the total?', rows.length >= 20 ? top : [], `${top.length} entries are each over 5% of everything recorded.`, rows.length < 20 ? 'Too few entries for this to mean anything.' : undefined);
  if (limit) { const near = rows.filter((x) => Math.abs(x.amount) < limit && Math.abs(x.amount) >= limit * 0.95), below = rows.filter((x) => Math.abs(x.amount) < limit * 0.95 && Math.abs(x.amount) >= limit * 0.9).length; put('Just under the limit', `Do entries gather just under the approval limit of ${limit}?`, near.length >= 3 && near.length > 1.5 * below ? near : [], `${near.length} entries lie within 5% under the limit, against ${below} in the next 5% down.`, `${near.length} entries lie within 5% under the limit, against ${below} in the next 5% down.`); } else cannot('Just under the limit', 'Do entries gather just under an approval limit?', 'No approval limit was given.');
  if (c.date < 0 || !rows.some((x) => x.date)) for (const t of ['Weekend entries', 'The last days of the period']) cannot(t, 'When were entries made?', 'No column with dates.');
  else {
    const dated = rows.filter((x) => x.date), we = dated.filter((x) => [0, 6].includes(new Date(x.date).getUTCDay())); put('Weekend entries', 'Were entries dated on a Saturday or Sunday?', we.length / dated.length < 0.2 ? we : [], `${we.length} of ${dated.length} dated entries.`, we.length ? 'Weekends are ordinary working days in this file.' : undefined);
    const end = period ?? dated.reduce((a, x) => (x.date > a ? x.date : a), ''), late = dated.filter((x) => x.date <= end && Date.parse(end) - Date.parse(x.date) < 3 * 864e5), days = new Set(dated.map((x) => x.date)).size, lateDays = new Set(late.map((x) => x.date)).size, part = late.reduce((a, x) => a + Math.abs(x.amount), 0) / total; put('The last days of the period', 'Did an unusual part land in the last three days?', part > Math.max(0.15, (3 * lateDays) / days) ? late : [], `${Math.round(part * 100)}% of the total is dated in the last three days.`, `${Math.round(part * 100)}% of the total is dated in the last three days.`);
  }
  if (rows.length < 300) cannot('First digits', 'Do first digits follow their usual pattern?', `It needs about 300 entries and this file has ${rows.length}.`);
  else if (((v) => v[Math.floor(v.length * 0.98)] / v[Math.floor(v.length * 0.02)] < 300)([...size].sort((x, y) => x - y))) cannot('First digits', 'Do first digits follow their usual pattern?', 'The amounts are too close in size, or start at a set minimum, so no usual pattern applies.');
  else { const n = Array(10).fill(0); for (const a of size) n[+a.toExponential()[0]]++; const mad = [1, 2, 3, 4, 5, 6, 7, 8, 9].reduce((s, d) => s + Math.abs(n[d] / rows.length - Math.log10(1 + 1 / d)), 0) / 9; out.push({ test: 'First digits', asks: 'Do first digits follow their usual pattern?', result: mad > 0.015 ? 'stands out' : 'holds', detail: `The average distance from the usual pattern is ${round(mad * 100, 2)} points; over 1.5 is unusual. Fixed prices and limits can also cause it.`, figures: [] }); }
  return { rows: rows.length, total: round(rows.reduce((a, x) => a + x.amount, 0), 2), dates: c.date < 0 ? 'none' : order === null ? 'day and month could not be told apart' : order ? 'day first' : 'month first', columns, tests: out, entries: rows };
}
