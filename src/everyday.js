// The questions people really ask about a company, answered from its filed figures by code, in seconds and without AI:
// is it healthy, where does its profit come from, what changed in a year, and can it pay what it owes.
// Each answer names the figures it rests on and says what it cannot know. It never says whether to buy or sell anything.
import { MEASURES, MORE, monthOf } from './figures.js';
import { LENDER, spoken, testQuarters } from './quick.js';
import { Book } from './book.js';
import { sentences } from './notices.js';

const LABEL = (k) => (MEASURES[k] ?? MORE[k])[0], LINES = [...Object.keys(MEASURES), ...Object.keys(MORE)];
export const LIMITS = 'This comes from its own reports to the SEC. It is general information, not advice on whether to buy, sell or lend.';

/** The filed lines of three years, with small helpers to add them up. Every number it gives is an entry in the evidence book. */
class Lines {
  constructor(figs, book, trade = '') {
    const ends = figs.quarters(13); Object.assign(this, { figs, book, ends, last: ends.length - 1, lender: LENDER.test(trade), at: {}, unit: 'USD' });
    for (const k of LINES) { const l = figs.measure(k, ends); this.at[k] = l?.values.map((v) => v && book.filed(figs.name, `${l.label}, ${v.months ? 'quarter to ' : 'at end of '}${monthOf(v.end)}`, v, { cik: figs.cik, tag: l.tag }).id) ?? []; if (k === 'total_assets' && l) this.unit = l.values.find(Boolean).unit; }
  }
  v(id) { return this.book.get(id).value; } say(id) { return spoken(Math.abs(this.v(id)), this.book.get(id).unit); }
  when(back = 0) { return monthOf(this.ends[this.last - back]); }
  /** A balance at the end of a quarter. The newest report may leave a line out, so the one before it may stand in. */
  now(k, back = 0) { return this.at[k][this.last - back] ?? null; }
  sum(label, exp, unit = this.unit) { return this.book.sum(label, exp, unit).id; }
  year(k, back = 0) { const ids = [3, 2, 1, 0].map((d) => this.at[k][this.last - back - d]); return ids.every(Boolean) ? this.sum(`${LABEL(k)}, year to ${this.when(back)}`, ids.join(' + ')) : null; }
  grew(a, b) { return a && b && this.v(b) > 0 ? this.sum('Change over a year', `(${a} / ${b} - 1) * 100`, '%') : null; }
  spare(back = 0) { const c = this.year('cash_from_operations', back), x = this.year('capital_spending', back); return c && x ? this.sum(`Cash left after buying equipment, year to ${this.when(back)}`, `${c} - ${x}`) : c; }
  purse(back = 0) { const c = this.now('cash', back), s = this.now('short_investments', back); return c && s ? this.sum(`Cash and short-term savings, ${this.when(back)}`, `${c} + ${s}`) : c; }
  owed(back = 0) { const d = this.now('debt', back), s = this.now('debt_due', back); return d && s && this.v(d) !== this.v(s) ? this.sum(`Borrowed money, ${this.when(back)}`, `${d} + ${s}`) : d ?? s; }
}
const pct = (x, L) => `${Math.abs(L.v(x)).toFixed(Math.abs(L.v(x)) < 10 ? 1 : 0)}%`, ref = (...ids) => `[${ids.filter(Boolean).join(', ')}]`, joined = (a) => (a.length < 2 ? a[0] ?? '' : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

/** What the newest report says in its own words about its own future and its own checks. */
export function admits(passages) {
  const all = passages.flatMap((p) => sentences(p.text).filter((s) => s.length > 50 && s.length < 700).map((s) => ({ s, n: p.n, url: p.url })));
  const settled = all.some(({ s }) => /alleviat\w*.{0,120}substantial doubt|substantial doubt.{0,160}alleviat/i.test(s)), if1 = /\b(?:no|never|whether|if|could|may|might|would|cannot|initially|unless)\b/i;
  const doubt = settled ? null : all.find(({ s }) => /substantial doubt (?:about|regarding|as to|exists)/i.test(s) && !if1.test(s) && !/\bnot (?:raise|have|give)/i.test(s));
  const weak = all.find(({ s }) => /(?:disclosure controls|internal controls?|procedures|financial reporting)\b.{0,200}\b(?:were|was|are|is) (?:not (?:operating )?effective|ineffective)\b/i.test(s) && !if1.test(s));
  return { doubt, weak };
}

/** Five plain readings. `good` is true, false, or null when it could go either way. */
export function health(L, said = {}) {
  const rows = [], add = (ask, good, short, text, ids, word) => rows.push({ ask, good, short, text, ids: ids.filter(Boolean), word: word ?? (good === null ? 'Partly' : good ? 'Yes' : 'No') }), missing = [];
  const p = L.year('net_income'), p0 = L.year('net_income', 4), s = L.year('sales'), s0 = L.year('sales', 4), free = L.spare(), purse = L.purse(), owed = L.owed(), ca = L.now('current_assets'), cl = L.now('current_debts'), eq = L.now('equity');
  if (p) { const up = L.v(p) > 0, small = up && s && L.v(p) / L.v(s) < 0.01, less = up && p0 && L.v(p) < 0.75 * L.v(p0) ? L.sum('Profit, change over a year', `(${p} / ${p0} - 1) * 100`, '%') : null; const op = L.year('operating_income'), apart = up && op && L.v(op) < 0 && !L.lender; const good1 = apart ? 'Not from its business' : small ? 'Barely' : less ? 'Less than before' : undefined; add('Does it make money?', apart || small || less ? null : up, up ? apart ? 'its profit did not come from the business' : small ? 'it only just makes money' : less ? `its profit fell by ${pct(less, L)}` : 'it makes money' : 'it loses money', `${up ? 'It made' : 'It lost'} ${L.say(p)} in the year to ${L.when()} ${ref(p)}.${p0 ? ` The year before it ${L.v(p0) < 0 ? 'lost' : 'made'} ${L.say(p0)} ${ref(p0)}.` : ''}${apart ? ` But the business itself lost ${L.say(op)} ${ref(op)}. The profit came from something else, such as a sale or a debt that was forgiven.` : ''}`, [p, p0, apart && op], good1); } else missing.push('a full year of profit');
  if (free && !L.lender) {
    const in1 = L.v(free) > 0; let text = in1 ? `After paying for equipment, the business left ${L.say(free)} of cash over the year ${ref(free)}.` : `The business used ${L.say(free)} more cash than it brought in over the year ${ref(free)}.`, months = null;
    if (!in1 && purse && L.v(purse) > 0) { months = L.sum('Months the cash lasts at this pace', `${purse} / (0 - ${free}) * 12`, 'months'); const m = L.v(months); text += m > 60 ? ` Its savings of ${L.say(purse)} would last more than five years at that pace ${ref(purse, months)}.` : ` At that pace its savings of ${L.say(purse)} last about ${m < 2 ? 'a month' : `${Math.round(m)} months`} ${ref(purse, months)}.`; }
    add('Does cash come in?', in1 ? true : months && L.v(months) > 36 ? null : false, in1 ? 'cash comes in' : months && L.v(months) < 24 ? `its cash lasts about ${Math.max(1, Math.round(L.v(months)))} months` : 'it uses more cash than it brings in', text, [free, purse, months]);
  } else if (!L.lender) missing.push('a full year of cash flow');
  if (s && s0 && L.v(s0) > 0) { const g = L.grew(s, s0), x = L.v(g); add('Is it growing?', x > 1 ? true : x < -5 ? false : null, x > 1 ? 'it is growing' : x < -5 ? 'its sales are falling' : 'its sales stand still', `Sales were ${L.say(s)} in the year to ${L.when()} ${ref(s)}, ${Math.abs(x) < 0.5 ? 'the same as' : `${pct(g, L)} ${x < 0 ? 'less' : 'more'} than`} the year before ${ref(g)}.`, [s, s0, g], x > 1 || x < -5 ? undefined : 'Hardly'); } else missing.push('two years of sales');
  if (ca && cl && L.v(cl) > 0 && !L.lender) { const r = L.sum(`For each $1 due within a year, ${L.when()}`, `${ca} / ${cl}`, 'times'), x = L.v(r), ops = L.year('cash_from_operations'), covered = ops && L.v(ops) > 0 && L.v(ca) + L.v(ops) > L.v(cl); add('Can it pay what falls due within a year?', x >= 1.1 ? true : covered ? null : false, x >= 1.1 ? 'it can pay what is due soon' : 'more falls due this year than it has at hand', `${L.say(cl)} falls due within a year ${ref(cl)}. Against that it has ${L.say(ca)} in cash, unpaid bills, stock and the like ${ref(ca)}.${x < 1.1 && covered ? ` The cash the business brings in over a year would close that gap.` : ''}`, [cl, ca, r]); } else if (!L.lender) missing.push('what falls due within a year');
  if (owed && !L.lender) {
    const net = purse ? L.sum(`Borrowed money less cash, ${L.when()}`, `${owed} - ${purse}`) : owed, c = L.year('cash_from_operations'); let good, short, tail;
    if (L.v(net) <= 0) { good = true; short = 'it has more cash than debt'; tail = `and it holds ${L.say(purse)} in cash and savings, which is more ${ref(purse)}.`; } else if (c && L.v(c) > 0) { const y = L.sum('Years of cash from the business to pay back what it borrowed', `${net} / ${c}`, 'years'), n = L.v(y); good = n < 3 ? true : n > 6 ? false : null; short = n < 3 ? 'its debt is light' : `its debt equals ${n > 20 ? 'over 20' : Math.round(n)} years of its cash`; tail = `Less the cash it holds, that is ${n < 1 ? 'less than one year' : `about ${n.toFixed(n < 10 ? 1 : 0)} years`} of the cash its business brings in ${ref(y)}.`; } else { good = false; short = 'it owes money and its business brings in no cash'; tail = 'and its business brings in no cash to pay it back.'; }
    add('Is its debt light?', good, short, `It has borrowed ${L.say(owed)} ${ref(owed)}${/^and/.test(tail) ? ', ' : '. '}${tail}`, [owed, net], good === null ? 'Middling' : undefined);
  }
  if (eq && L.v(eq) < 0) add('Does it own more than it owes?', null, 'on paper it owes more than it owns', `On paper it owes ${L.say(eq)} more than everything it owns ${ref(eq)}. Large share buybacks can cause that, and so can years of losses.`, [eq], 'Not on paper');
  if (said.doubt) add('Is it sure that it can go on?', false, 'it doubts that it can go on', `Its own report says: “${said.doubt.s}” ${ref(said.doubt.id)}`, [said.doubt.id]);
  if (said.weak) add('Does it trust its own checks?', false, 'its own checks on its accounts fell short', `Its own report says: “${said.weak.s}” ${ref(said.weak.id)}`, [said.weak.id]);
  const good = rows.filter((r) => r.good === true), bad = rows.filter((r) => r.good === false).sort((a, b) => rank(a) - rank(b)), so = rows.filter((r) => r.good === null), cap = (t) => t.replace(/^./, (c) => c.toUpperCase());
  const first = good.length ? cap(joined(good.slice(0, 2).map((r) => r.short))) : cap((bad.shift() ?? so.shift())?.short ?? 'I can’t tell from its figures'), second = bad.length ? `${good.length ? 'but' : 'and'} ${bad[0].short}` : so.length ? `${good.length ? 'but' : 'and'} ${so[0].short}` : good.length > 3 ? 'and nothing in these figures looks weak' : 'and nothing else I can check looks weak';
  return { first, second, rows, missing, note: `${L.lender ? 'Banks, insurers and property companies report cash and debt by other rules, so I leave those out. ' : ''}${missing.length ? `I could not find ${joined(missing)}. ` : ''}${LIMITS}` };
}
const rank = (r) => ['it doubts', 'its cash lasts', 'it owes money and', 'more falls due', 'it loses', 'its debt', 'its own checks', 'it uses', 'its sales'].findIndex((x) => r.short.startsWith(x)) + (/^its cash lasts about \d\d/.test(r.short) ? 1 : 0);

/** What becomes of each 100 of sales, this year and the year before. */
export function profit(L) {
  const s = L.year('sales'), p = L.year('net_income'), s0 = L.year('sales', 4), p0 = L.year('net_income', 4); if (!s || !p || L.v(s) <= 0) return { cannot: 'I need four quarters of sales and profit, and its reports do not give me both.' }; const old = s0 && p0 && L.v(s0) > 0, rows = [], cur = L.unit === 'USD' ? '$' : '';
  const part = (label, f, note) => { const [a, b] = [f(0), old ? f(4) : null]; if (!a) return; const x = L.sum(`${label}, of each ${cur}100 sold, year to ${L.when()}`, `(${a}) / ${s} * 100`, 'of each 100'), y = b ? L.sum(`${label}, of each ${cur}100 sold, year to ${L.when(4)}`, `(${b}) / ${s0} * 100`, 'of each 100') : null; if (Math.abs(L.v(x)) < 0.5 && (!y || Math.abs(L.v(y)) < 0.5)) return; rows.push({ label, now: x, then: y, money: L.sum(`${label}, year to ${L.when()}`, a), note }); };
  const y = (k) => (b) => L.year(k, b), gross = (b) => { const g = L.year('gross_profit', b); return g ? `${L.year('sales', b)} - ${g}` : L.year('cost_of_sales', b); }, costs = ['overheads', 'research'].filter((k) => L.year(k) && (!old || L.year(k, 4)));
  if (gross(0) && (!old || gross(4))) part('Making or buying what it sells', gross); const has = rows.length > 0; if (costs.includes('overheads')) part('Selling and running the company', y('overheads')); if (costs.includes('research')) part('Research', y('research'));
  const op = (b) => L.year('operating_income', b), pre = (b) => { const t = L.year('tax', b); return t ? `${L.year('net_income', b)} + ${t}` : null; };
  if (op(0) && (!old || op(4))) part(has || costs.length ? 'Other running costs' : 'Running the business', (b) => [L.year('sales', b), op(b), ...(has ? [`(${gross(b)})`] : []), ...costs.map((k) => L.year(k, b))].join(' - '));
  if (op(0) && pre(0) && (!old || (op(4) && pre(4)))) part('Interest and anything outside the business', (b) => `${op(b)} - (${pre(b)})`); if (pre(0) && (!old || pre(4))) part('Tax', y('tax'));
  const keep = L.sum(`Kept as profit, of each ${cur}100 sold, year to ${L.when()}`, `${p} / ${s} * 100`, 'of each 100'), keep0 = old ? L.sum(`Kept as profit, of each ${cur}100 sold, year to ${L.when(4)}`, `${p0} / ${s0} * 100`, 'of each 100') : null; rows.push({ label: L.v(p) < 0 ? 'Lost' : 'Left as profit', now: keep, then: keep0, money: p, total: true });
  // Which part moved the profit most, and whether the profit turned into cash.
  const moves = old ? rows.slice(0, -1).filter((r) => r.then).map((r) => ({ r, by: L.v(r.then) - L.v(r.now) })).sort((a, b) => Math.abs(b.by) - Math.abs(a.by)) : [], c = L.year('cash_from_operations'), d = L.v(keep) - (keep0 ? L.v(keep0) : 0), top = moves.find((m) => Math.sign(m.by) === Math.sign(d)), n = (x) => `${x < 0 ? '−' : ''}${cur}${Math.abs(x).toFixed(Math.abs(x) < 10 ? 2 : 0)}`;
  const says = [`Out of each ${cur}100 it sold in the year to ${L.when()}, ${L.v(p) < 0 ? `it lost ${n(-L.v(keep))}` : `it kept ${n(L.v(keep))}`} ${ref(keep)}.${keep0 ? ` The year before it ${L.v(keep0) < 0 ? `lost ${n(-L.v(keep0))}` : `kept ${n(L.v(keep0))}`} ${ref(keep0)}.` : ''}`];
  if (top && Math.abs(d) > 1 && Math.abs(top.by) > 0.5) says.push(/outside/.test(top.r.label) ? `The largest reason for the change lies outside the business: that ${L.v(top.r.now) < 0 ? 'added' : 'took'} ${n(Math.abs(L.v(top.r.now)))} of each ${cur}100, and the year before it ${L.v(top.r.then) < 0 ? 'added' : 'took'} ${n(Math.abs(L.v(top.r.then)))} ${ref(top.r.now, top.r.then)}.` : `The largest reason for the change: “${top.r.label}” took ${n(Math.abs(top.by))} ${top.by > 0 ? 'less' : 'more'} of each ${cur}100 ${ref(top.r.now, top.r.then)}.`);
  const out = rows.find((r) => /outside/.test(r.label)); if (out && L.v(out.now) < -0.25 * Math.max(1, L.v(keep)) && L.v(out.now) < -1 && L.v(p) > 0) says.push(`Part of the profit did not come from the business: ${spoken(-L.v(out.money), L.unit)} came from outside it ${ref(out.money)}.`);
  if (c && !L.lender) says.push(L.v(p) > 0 ? `${L.v(c) >= L.v(p) ? `The profit arrived as cash: the business brought in ${L.say(c)}` : L.v(c) > 0 ? `Not all of it arrived as cash: the business brought in ${L.say(c)}` : `None of it arrived as cash: the business used ${L.say(c)}`} ${ref(c)}, against ${L.say(p)} of profit ${ref(p)}.` : `The business ${L.v(c) < 0 ? 'used' : 'brought in'} ${L.say(c)} of cash ${ref(c)}.`);
  return { first: `It sold ${L.say(s)}`, second: L.v(p) < 0 ? `and lost ${L.say(p)}` : `and kept ${L.say(p)}`, rows, text: says.join(' '), cur, left: old ? `Year to ${L.when(4)}` : '', right: `Year to ${L.when()}`, note: LIMITS };
}

const WORDS = { sales: 'Sales', net_income: 'Profit', cash_from_operations: 'Cash from the business', capital_spending: 'Spent on equipment', buybacks: 'Spent on its own shares', bought: 'Spent on buying businesses', impairment: 'Value written off', interest: 'Interest on debt', overheads: 'Selling and running costs', research: 'Research', dividends: 'Paid to shareholders', receivables: 'Owed by customers', inventory: 'Unsold stock', purse: 'Cash and short-term savings', owed: 'Borrowed money', goodwill: 'Paid above value for businesses', fixed_assets: 'Buildings and equipment', payables: 'Owed to suppliers', deferred_revenue: 'Paid ahead by customers', other_assets: 'Other assets', intangibles: 'Rights and brands' };
/** The figures that moved most in a year, by how much money it is for a company of this size, and which checks turned. */
export function changed(L, { trade, filings, today }) {
  if (L.last < 4) return { cannot: 'I need figures from a year earlier, and its reports do not go back that far.' }; const size = L.now('total_assets') ? Math.abs(L.v(L.now('total_assets'))) : 0, rows = [];
  for (const k of Object.keys(WORDS)) { const flow = (MEASURES[k] ?? MORE[k])?.[1] === 'flow', of = (back) => (k === 'purse' || k === 'owed' ? L[k](back) : flow ? L.year(k, back) : L.now(k, back)), a = of(4), b = of(0); if (!a || !b) continue; const d = L.v(b) - L.v(a), rel = Math.abs(d) / Math.max(Math.abs(L.v(a)), 1); if (rel < (['sales', 'net_income'].includes(k) ? 0.03 : 0.08) || (!['sales', 'net_income'].includes(k) && Math.abs(d) < size * 0.004) || (L.lender && !['sales', 'net_income', 'dividends', 'buybacks', 'goodwill'].includes(k))) continue; rows.push({ k, label: WORDS[k], left: a, right: b, by: L.sum(`${WORDS[k]}, change over a year`, `${b} - ${a}`), weight: Math.abs(d) * (['sales', 'net_income', 'cash_from_operations'].includes(k) ? 4 : 1) * Math.min(2, 0.5 + rel) }); }
  rows.sort((a, b) => b.weight - a.weight); const top = rows.slice(0, 5);
  // The very same checks, run on the figures as they stood four quarters ago.
  const then = Object.assign(Object.create(L.figs), { quarters: (n) => L.figs.quarters(n + 4).slice(0, -4).slice(-n) }), run = (f, day) => testQuarters(f, new Book({}), { trade, filings: filings.filter((x) => x.filed <= day), today: day }), day = today ?? new Date().toISOString().slice(0, 10), ago = `${+day.slice(0, 4) - 1}${day.slice(4)}`, odd = (t) => t.filter((x) => x.result === 'stands out' && x.test !== 'Figures changed later'), now = odd(run(L.figs, day)), was = odd(run(then, ago)), fresh = now.filter((t) => !was.some((w) => w.test === t.test)), gone = was.filter((t) => !now.some((w) => w.test === t.test));
  const word = (r) => { const [a, b] = [L.v(r.left), L.v(r.right)]; if (r.k === 'net_income' && Math.sign(a) !== Math.sign(b)) return b < 0 ? `A profit of ${L.say(r.left)} became a loss of ${L.say(r.right)}` : `A loss of ${L.say(r.left)} became a profit of ${L.say(r.right)}`; if (a <= 0 || b < 0) return `${r.label} went from ${spoken(a, L.unit)} to ${spoken(b, L.unit)}`; const p = (b / a - 1) * 100; return `${r.label} ${p > 0 ? 'rose' : 'fell'} by ${p > 200 ? `${spoken(b - a, L.unit)}, to ${L.say(r.right)}` : `${Math.abs(p).toFixed(0)}%`}`; }, head = top[0] && word(top[0]), next = top[1] && word(top[1]);
  const lowered = (t) => t.replace(/^[A-Z](?=[a-z ])/, (c) => c.toLowerCase());
  return { first: head ?? 'Little changed', second: next ? `and ${lowered(next)}` : 'in its main figures', rows: top, left: `Year to ${L.when(4)}`, right: `Year to ${L.when()}`, fresh: fresh.map((t) => `${t.sides.first} ${t.sides.second}`), freshOf: fresh.map((t) => t.test), gone: gone.map((t) => `${t.sides.first} ${t.sides.second}`), note: LIMITS };
}
export { Lines };

/** One question about one company. `read` fetches the newest report, for the parts that only its words can answer. */
export async function everyday(what, { figs, company, book = new Book({}), read }) {
  const L = new Lines(figs, book, company.trade ?? ''); let r;
  if (what === 'profit') r = profit(L); else if (what === 'changed') r = changed(L, company); else {
    const said = {}; const doc = await read?.().catch(() => null); if (doc) for (const [k, x] of Object.entries(admits(doc.passages))) if (x) said[k] = { ...x, id: book.add('Q', { key: `${doc.id}|${x.n}|${x.s}`, label: `${company.name}, ${doc.form} filed ${doc.filed}`, text: x.s, end: doc.period, how: `passage ${x.n}`, filing: doc.id, form: doc.form, filed: doc.filed, url: `${doc.url}#:~:text=${encodeURIComponent(x.s.split(' ').slice(0, 8).join(' ')).replace(/-/g, '%2D')}` }).id };
    r = health(L, said);
  }
  return { ...r, what: 'plain', of: what, book };
}
