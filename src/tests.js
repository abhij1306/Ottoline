// Tests that code can run by itself: on a company's filed quarters, and on a ledger from the owner's own files.
// Each answers "stands out", "holds" or "could not run", with the figures it used. A test that stands out is a question, not a verdict.
import { amount, colName, dateOf } from './sheets.js';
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
    const r = run(); out.push({ test, asks, result: r.odd ? 'stands out' : 'holds', detail: r.detail, figures: r.figures?.filter(Boolean) });
  };
  const S = (label, exp, unit) => book.sum(label, exp, unit).id, at = (k, i) => ids[k][i], q = (i) => monthOf(ends[i]), val = (id) => book.get(id).value;
  const change = (k, i) => (m[k][i - 1] ? S(`${MEASURES[k][0]}, change in the quarter to ${q(i)}`, `(${at(k, i)} - ${at(k, i - 1)}) / abs(${at(k, i - 1)}) * 100`, '%') : null);
  const share = (label, a, b, i) => (m[a][i] !== null && m[b][i] ? S(`${label}, ${q(i)}`, `${at(a, i)} / ${at(b, i)} * 100`, '%') : null);
  const recent = [last - 3, last - 2, last - 1, last].filter((i) => i > 0);

  say('Profit against cash', 'Did profit arrive as cash over the last four quarters?', ['net_income', 'cash_from_operations', 'total_assets'], () => {
    const four = recent.filter((i) => m.net_income[i] !== null && m.cash_from_operations[i] !== null); if (four.length < 4) return { detail: 'Fewer than four quarters have both figures.' };
    const gap = S(`Profit less cash from operations, four quarters to ${q(last)}`, `(${four.map((i) => at('net_income', i)).join(' + ')}) - (${four.map((i) => at('cash_from_operations', i)).join(' + ')})`, 'USD'), part = S('That gap against total assets', `${gap} / ${at('total_assets', last)} * 100`, '%');
    return { odd: val(part) > 6, detail: `Profit was ahead of cash by ${round(val(part))}% of total assets.`, figures: [gap, part] };
  });
  for (const [k, name] of [['receivables', 'Customers owe more than sales explain'], ['inventory', 'Stock grows faster than sales']]) say(name, `Did ${MEASURES[k][0].toLowerCase()} outgrow sales over a year?`, [k, 'sales'], () => {
    if (last < 4 || !m[k][last - 4] || !m.sales[last - 4]) return { detail: 'No figure from a year earlier.' };
    const a = S(`${MEASURES[k][0]}, change over the year to ${q(last)}`, `(${at(k, last)} / ${at(k, last - 4)} - 1) * 100`, '%'), b = S(`Sales, change over the year to ${q(last)}`, `(${at('sales', last)} / ${at('sales', last - 4)} - 1) * 100`, '%');
    return { odd: val(a) - val(b) > 20, detail: `${MEASURES[k][0]} ${round(val(a))}%, sales ${round(val(b))}%.`, figures: [a, b] };
  });
  say('Margin jumps', 'Did gross margin move far more than it usually does (its largest move left out)?', ['gross_profit', 'sales'], () => {
    const g = ends.map((_, i) => share('Gross margin', 'gross_profit', 'sales', i)), moves = g.map((x, i) => (i && x && g[i - 1] ? S(`Gross margin, change in points, ${q(i)}`, `${x} - ${g[i - 1]}`, 'points') : null)), size = moves.filter(Boolean).map((x) => Math.abs(val(x))), usual = mid(size.length > 2 ? [...size].sort((x, y) => x - y).slice(0, -1) : [0]);
    const big = moves.filter((x, i) => x && recent.includes(i) && Math.abs(val(x)) > Math.max(3, 2 * usual)); return { odd: big.length > 0, detail: `A usual move is ${round(usual)} points. ${big.map((x) => `${book.get(x).label.split(', ').at(-1)}: ${round(val(x))}`).join('; ') || 'No recent move is much larger.'}`, figures: [...g.slice(-5), ...big] };
  });
  say('Wrong-way signs', 'Did a cost or charge turn into a gain?', [], () => {
    const bad = []; for (const k of ['inventory_write_down', 'research', 'overheads', 'share_pay', 'depreciation', 'capital_spending', 'tax']) for (const i of recent) if (m[k][i] !== null && m[k][i] < 0 && m.net_income[i] > 0) bad.push(at(k, i));
    return { odd: bad.length > 0, detail: bad.map((x) => `${book.get(x).label} is negative`).join('; ') || 'Every charge has its usual sign.', figures: bad };
  });
  say('A year in one quarter', 'Did one quarter carry an unusual part of the year?', ['net_income', 'cash_from_operations'], () => {
    const big = []; for (const k of ['net_income', 'cash_from_operations', 'operating_income']) { const v = recent.map((i) => m[k][i]); if (v.length < 4 || v.some((x) => x === null)) continue; const total = v.reduce((a, b) => a + b, 0), top = v.indexOf(Math.max(...v)); if (total > 0 && v[top] / total > 0.6) big.push(S(`${q(recent[top])} as a part of four quarters’ ${MEASURES[k][0].toLowerCase()}`, `${at(k, recent[top])} / (${recent.map((i) => at(k, i)).join(' + ')}) * 100`, '%')); }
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

/** Tests on a list of entries, such as a journal, payments or invoices. `map` names the columns by their heading. */
export function testLedger(sheet, map, book, { file, limit = 0, period } = {}) {
  const head = Math.max(0, sheet.rows.findIndex((r) => r.filter((c) => typeof c === 'string' && c.trim()).length >= 2)), names = sheet.rows[head].map((c) => String(c).trim()), col = (k) => { if (!map[k]) return -1; const i = names.indexOf(String(map[k]).trim()); if (i < 0) throw new Error(`There is no column called "${map[k]}". The headings are: ${names.join(', ')}`); return i; };
  const c = { amount: col('amount'), date: col('date'), who: col('who'), ref: col('reference'), text: col('description') }; if (c.amount < 0) throw new Error('Name the column that holds the amount.');
  const rows = sheet.rows.slice(head + 1).map((r, i) => ({ row: head + i + 2, r, amount: amount(r[c.amount]), date: c.date < 0 ? null : dateOf(r[c.date]), who: String(r[c.who] ?? '').trim(), ref: String(r[c.ref] ?? '').trim(), text: String(r[c.text] ?? '').trim() })).filter((x) => x.amount !== null && x.amount !== 0);
  const take = (x) => book.add('B', { key: `${file.id}|${sheet.name}|${colName(c.amount)}${x.row}`, label: `${file.name}, row ${x.row}${x.text ? `: ${x.text.slice(0, 80)}` : ''}`, value: x.amount, unit: 'amount', how: 'as written in the file', cell: `${sheet.name}!${colName(c.amount)}${x.row}`, end: x.date, url: `https://app.box.com/file/${file.id}` }).id;
  const out = [], put = (test, asks, bad, detail, sound = 'None found.') => out.push({ test, asks, result: bad.length ? 'stands out' : 'holds', detail: bad.length ? detail : sound, count: bad.length, figures: [...bad].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, 8).map(take) }), cannot = (test, asks, why) => out.push({ test, asks, result: 'could not run', why });
  const size = rows.map((x) => Math.abs(x.amount)), total = size.reduce((a, b) => a + b, 0), groups = new Map(); for (const x of rows) { const k = [x.amount, x.who.toLowerCase(), c.ref < 0 ? x.date : ''].join('|'); groups.set(k, [...(groups.get(k) ?? []), x]); }
  const twins = [...groups.values()].filter((g) => g.length > 1 && (g[0].who || g[0].date)); put('Entered twice', 'Is the same amount to the same party there more than once?', twins.flat(), `${twins.length} sets of matching entries.`);
  const typical = mid(size), whole = rows.filter((x) => Math.abs(x.amount) >= Math.max(1000, typical) && Math.abs(x.amount) % 1000 === 0); put('Round sums', 'Are there large, perfectly round amounts?', whole, `${whole.length} of ${rows.length} entries are round thousands of at least ${Math.round(Math.max(1000, typical))}.`);
  const top = rows.filter((x) => Math.abs(x.amount) > total * 0.05); put('A few carry the total', 'Does any one entry hold over 5% of the total?', rows.length >= 20 ? top : [], `${top.length} entries are each over 5% of everything recorded.`, rows.length < 20 ? 'Too few entries for this to mean anything.' : undefined);
  if (limit) { const near = rows.filter((x) => Math.abs(x.amount) < limit && Math.abs(x.amount) >= limit * 0.95), below = rows.filter((x) => Math.abs(x.amount) < limit * 0.95 && Math.abs(x.amount) >= limit * 0.9).length; put('Just under the limit', `Do entries gather just under the approval limit of ${limit}?`, near.length >= 3 && near.length > 1.5 * below ? near : [], `${near.length} entries lie within 5% under the limit, against ${below} in the next 5% down.`, `${near.length} entries lie within 5% under the limit, against ${below} in the next 5% down.`); } else cannot('Just under the limit', 'Do entries gather just under an approval limit?', 'No approval limit was given.');
  if (c.date < 0 || !rows.some((x) => x.date)) for (const t of ['Weekend entries', 'The last days of the period']) cannot(t, 'When were entries made?', 'No column with dates.');
  else {
    const dated = rows.filter((x) => x.date), we = dated.filter((x) => [0, 6].includes(new Date(x.date).getUTCDay())); put('Weekend entries', 'Were entries dated on a Saturday or Sunday?', we.length / dated.length < 0.2 ? we : [], `${we.length} of ${dated.length} entries.`, we.length ? 'Weekends are ordinary working days in this file.' : undefined);
    const end = period ?? dated.reduce((a, x) => (x.date > a ? x.date : a), ''), late = dated.filter((x) => x.date <= end && Date.parse(end) - Date.parse(x.date) < 3 * 864e5), days = new Set(dated.map((x) => x.date)).size, lateDays = new Set(late.map((x) => x.date)).size, part = late.reduce((a, x) => a + Math.abs(x.amount), 0) / total; put('The last days of the period', 'Did an unusual part land in the last three days?', part > Math.max(0.15, (3 * lateDays) / days) ? late : [], `${Math.round(part * 100)}% of the total is dated in the last three days.`, `${Math.round(part * 100)}% of the total is dated in the last three days.`);
  }
  if (rows.length < 300) cannot('First digits', 'Do first digits follow their usual pattern?', `It needs about 300 entries and this file has ${rows.length}.`);
  else { const n = Array(10).fill(0); for (const a of size) n[+a.toExponential()[0]]++; const mad = [1, 2, 3, 4, 5, 6, 7, 8, 9].reduce((s, d) => s + Math.abs(n[d] / rows.length - Math.log10(1 + 1 / d)), 0) / 9; out.push({ test: 'First digits', asks: 'Do first digits follow their usual pattern?', result: mad > 0.015 ? 'stands out' : 'holds', detail: `The average distance from the usual pattern is ${round(mad * 100, 2)} points; over 1.5 is unusual. Fixed prices and limits can also cause it.`, figures: [] }); }
  return { rows: rows.length, total: round(total, 2), columns: names, tests: out };
}
