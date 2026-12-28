// Sets a company beside a rival, or beside itself a year ago, on measures that mean the same for both. Code only.
import { readFileSync } from 'node:fs';
import { monthOf } from './figures.js';
import { spoken } from './quick.js';

const TRADES = (() => { try { return JSON.parse(readFileSync(new URL('./trades.json', import.meta.url))); } catch { return {}; } })();
/** The name people use, without the legal ending. */
export const short = (name) => {
  const n = /[a-z]/.test(name) ? name : name.replace(/[A-Z']{4,}|\b(?:AIR|BAY|BIG|BOX|BUY|CAR|GAS|ICE|KEY|NEW|OIL|OLD|ONE|RED|SEA|SKY|SUN|TOP|THE|AND)\b/g, (w) => w[0] + w.slice(1).toLowerCase());
  return n.replace(/ \/[A-Z]{2,3}\/?$/i, '').replace(/,? (Inc|Corp|Corporation|Co|Company|Ltd|PLC|Technologies|Enterprise Co|Holdings?)\.?(?= |$)/gi, '').replace(/,$/, '').trim();
};
/** The listed companies nearest in size in the same line of business, or in the one next to it. */
export function rivalsOf(sic, ticker, most = 4) {
  if (!sic || +sic === 7389) return []; // 7389 is “business services, other”: a marketplace and a payments bank share it, and are no rivals.
  const all = Object.entries(TRADES).flatMap(([s, list]) => list.map(([t, name, place]) => ({ s, ticker: t, name, place }))), me = all.find((c) => c.ticker === ticker)?.place ?? 900, out = [], apart = (c) => Math.abs(Math.log(c.place / me));
  for (const n of [4, 3]) for (const c of all.filter((x) => x.s.slice(0, n) === String(sic).slice(0, n) && x.ticker !== ticker).sort((a, b) => apart(a) - apart(b))) if (out.length < most && !out.some((o) => o.ticker === c.ticker)) out.push({ ticker: c.ticker, name: short(c.name) });
  return out;
}

const d = (v) => `${Math.round(v)} days`, p = (v) => spoken(v, '%'), money = (v) => `${v < 0 ? '−' : ''}$${Math.abs(v).toFixed(2)}`;
/** Each measure: what it tells, how to work it out, how far apart starts to count, and how to say it about a company, now and a year ago. */
const MEASURED = [
  { label: 'Kept from each sale', hint: 'What is left of sales after paying for the goods, over four quarters.', unit: '%', work: (m) => m.years('gross_profit', 'sales', 100), far: 6,
    say: (n, v) => `${n} keeps ${p(v)} of each sale`, was: (v) => `It kept ${p(v)} of each sale`, now: (v) => `now it keeps ${p(v)}`,
    innocent: 'They may sell different things. A company that also sells services or software keeps more of each sale.', before: 'A different mix of products or customers can do this, and so can one large order.', ask: (a, b) => `What does ${b} sell that ${a} does not, and how much of the gap is price?` },
  { label: 'Days to get paid', hint: 'How long customers take to pay, from unpaid bills and the last quarter’s sales.', unit: 'days', work: (m) => m.days('receivables', 'sales'), far: 14,
    say: (n, v) => `${n} waits ${d(v)} to be paid`, was: (v) => `It waited ${d(v)} to be paid`, now: (v) => `now it waits ${d(v)}`,
    innocent: 'Large customers often get longer to pay, and a strong last month leaves bills that are not due yet.', ask: () => 'What payment terms do the largest customers get, and how much is overdue?' },
  { label: 'Days of stock', hint: 'How long the stock would last at the last quarter’s pace.', unit: 'days', work: (m) => m.days('inventory', 'cost_of_sales'), far: 20,
    say: (n, v) => `${n} holds ${d(v)} of stock`, was: (v) => `It held ${d(v)} of stock`, now: (v) => `now it holds ${d(v)}`,
    innocent: 'One may make its own parts while the other buys finished goods, or may be stocking up for large orders.', before: 'It may be stocking up for large orders, or may have cleared old goods.', ask: () => 'How much of the stock already has a buyer, and how old is the rest?' },
  { label: 'Cash for each $1 of profit', hint: 'Cash the business brought in for each dollar of profit, over four quarters. Under $1 means profit is ahead of cash.', unit: 'USD', work: (m) => m.years('cash_from_operations', 'net_income', 1), far: 0.7, most: 3,
    say: (n, v) => (v < 0 ? `${n} used ${money(-v)} of cash for each $1 of profit` : `${n} got ${money(v)} of cash for each $1 of profit`), was: (v) => (v < 0 ? `It used ${money(-v)} of cash for each $1 of profit` : `It got ${money(v)} of cash for each $1 of profit`), now: (v) => (v < 0 ? `now it uses ${money(-v)}` : `now it gets ${money(v)}`),
    innocent: 'Fast growth uses cash first and brings it in later. Costs that use no cash, such as wear and tear, push the figure up.', ask: () => 'What will turn the profit into cash, and when?' },
  { label: 'Growth in sales', hint: 'The last quarter against the same quarter a year before.', unit: '%', work: (m) => m.growth('sales'), far: 25, most: 2.5,
    say: (n, v) => (v < 0 ? `${n}’s sales fell ${p(-v)}` : `${n}’s sales grew ${p(v)}`), was: (v) => (v < 0 ? `Its sales were falling ${p(-v)} a year` : `Its sales were growing ${p(v)} a year`), now: (v) => (v < 0 ? `now they are falling ${p(-v)}` : `now they are growing ${p(v)}`),
    innocent: 'One may have bought a business, or had a weak quarter to compare with.', before: 'It may have bought a business, or have had a weak quarter to compare with.', ask: () => 'How much of the growth came from new customers, and how much from higher prices or businesses bought?' },
  { label: 'Days to pay suppliers', hint: 'How long the company takes to pay, from what it owes suppliers and the last quarter’s cost of goods.', unit: 'days', work: (m) => m.days('payables', 'cost_of_sales'), far: 25,
    say: (n, v) => `${n} takes ${d(v)} to pay suppliers`, was: (v) => `It took ${d(v)} to pay suppliers`, now: (v) => `now it takes ${d(v)}`,
    innocent: 'Large buyers can ask for longer terms.', before: 'It may have agreed new terms, or bought a lot at the end of one of the quarters.', ask: () => 'Did payment terms change, and does a bank pay suppliers early on the company’s behalf?' },
  { label: 'Customers’ money held', hint: 'Money customers paid ahead, as a part of a quarter’s sales.', unit: '%', work: (m) => m.part('deferred_revenue', 'sales'), far: 25,
    say: (n, v) => `${n} holds ${p(v)} of a quarter’s sales, paid ahead`, was: (v) => `It held ${p(v)} of a quarter’s sales, paid ahead`, now: (v) => `now it holds ${p(v)}`,
    innocent: 'Service contracts are usually paid a year ahead.', ask: () => 'What has to be delivered for this money, and when?' },
  { label: 'Debt', hint: 'Borrowing as a part of everything the company owns.', unit: '%', work: (m) => m.part('debt', 'total_assets'), far: 15,
    say: (n, v) => `${n} owes ${p(v)} of what it owns`, was: (v) => `It owed ${p(v)} of what it owned`, now: (v) => `now it owes ${p(v)}`,
    innocent: 'Steady businesses can carry more debt safely.', before: 'It may have borrowed to buy a business or to build something.', ask: () => 'What falls due in the next two years, and what will pay for it?' },
];

/** Works out every measure for one company, `back` quarters before its newest. */
function measured({ figs }, book, back) {
  const ends = figs.quarters(9), i = ends.length - 1 - back, lines = {}, who = short(figs.name); if (i < 0) return { end: null, ids: MEASURED.map(() => null) };
  const at = (k, j) => { if (j < 0) return null; const l = (lines[k] ??= figs.measure(k, ends)), v = l?.values[j]; return v ? book.filed(figs.name, `${who}: ${l.label}, ${v.months ? 'quarter to' : 'at end of'} ${monthOf(v.end)}`, v, { cik: figs.cik, tag: l.tag }).id : null; };
  const val = (id) => book.get(id).value, sum = (label, how, unit) => book.sum(`${who}: ${label}, ${monthOf(ends[i])}`, how, unit).id;
  const four = (k) => { const x = [3, 2, 1, 0].map((n) => at(k, i - n)); return x.every(Boolean) ? sum(`${k.replaceAll('_', ' ')}, four quarters`, x.join(' + '), book.get(x[0]).unit) : null; };
  return { end: ends[i], ids: MEASURED.map(({ label, unit, work }) => {
    const over = (a, b, how) => (a && b && val(b) > 0 ? sum(label, how(a, b), unit) : null);
    return work({ years: (a, b, times) => over(four(a), four(b), (x, y) => `${x} / ${y}${times === 1 ? '' : ` * ${times}`}`), days: (a, b) => over(at(a, i), at(b, i), (x, y) => `${x} / ${y} * 91`), part: (a, b) => over(at(a, i), at(b, i), (x, y) => `${x} / ${y} * 100`),
      growth: (a) => over(at(a, i), at(a, i - 4), (x, y) => `(${x} / ${y} - 1) * 100`) });
  }) };
}

/** `other` is a rival, on the right. Without one, the company is set beside itself a year ago, and the older side is on the left. */
export function beside(me, other, book) {
  const A = short(me.figs.name), B = other ? short(other.figs.name) : 'a year ago', mine = measured(me, book, 0), its = other ? measured(other, book, 0) : measured(me, book, 4), val = (id) => book.get(id).value; if (!its.end) throw new Error('There are not enough quarters filed to go a year back.');
  const rows = MEASURED.map((m, i) => { const x = mine.ids[i], y = its.ids[i]; return x && y ? { ...m, x, y, gap: Math.min(m.most ?? 9, Math.abs(val(x) - val(y)) / m.far) } : null; }).filter(Boolean);
  if (rows.length < 3) throw new Error(`Too few figures mean the same for ${A} and ${B}. Banks and insurers can’t be set beside other companies this way.`);
  rows.sort((a, b) => b.gap - a.gap); const [top] = rows, line = ({ label, hint, x, y, gap }) => ({ label, hint, left: other ? x : y, right: other ? y : x, far: gap >= 1 }), quarter = (m) => `quarter to ${monthOf(m.end)}`;
  return { who: other ? [A, B] : ['A year ago', 'Now'], company: A, apart: rows.filter((r) => r.gap >= 1).length, rival: other ? { cik: other.company.cik, ticker: other.company.ticker, name: B } : null, rows: rows.map(line), top: top.label,
    first: other ? top.say(A, val(top.x)) : top.was(val(top.y)), second: other ? top.say(B, val(top.y)) : top.now(val(top.x)), left: other ? `${A}, ${quarter(mine)}` : `A year ago, ${quarter(its)}`, right: other ? `${B}, ${quarter(its)}` : `Now, ${quarter(mine)}`,
    innocent: (other ? null : top.before) ?? top.innocent, question: top.ask(A, B) };
}
export const sayAny = (e) => (e.unit === '%' ? p(e.value) : e.unit === 'days' ? d(e.value) : money(e.value));
/** The same, for a model to read. */
export const besideText = (r, book) => `${r.who.join(' | ')}\n${r.rows.map((x) => `${x.label}: ${sayAny(book.get(x.left))} [${x.left}] | ${sayAny(book.get(x.right))} [${x.right}]${x.far ? ' (far apart)' : ''}`).join('\n')}`;
