// Cases with a known ending. Each is a company as it stood on one day, seen only through what it had filed by then:
// some later told the SEC that those accounts should not be relied on, the others did not. Ottoline is marked on them.
import { MEASURES, MORE, Figures } from './figures.js';

/** A company as anyone could have seen it on that day. Nothing filed later is let through. */
export function asOf(facts, company, day) {
  const seen = structuredClone({ cik: facts.cik, entityName: facts.entityName, facts: {} });
  for (const [book, tags] of Object.entries(facts.facts)) { const out = (seen.facts[book] = {}); for (const [tag, c] of Object.entries(tags)) { const units = {}; for (const [u, rows] of Object.entries(c.units)) { const r = rows.filter((x) => x.filed <= day); if (r.length) units[u] = r; } if (Object.keys(units).length) out[tag] = { label: c.label, units }; } }
  return new Figures(seen, { ...company, filings: company.filings.filter((f) => f.filed <= day) });
}
const slim = (f) => ({ concept: f.concept, filing: f.filing, form: f.form, filed: f.filed });
/** The same company, small enough to keep: only the lines the checks read, and the list of filings of three years. */
export function freeze(figs, { trade, filings }, day, n = 13) {
  const ends = figs.quarters(n), from = `${+day.slice(0, 4) - 3}${day.slice(4)}`, lines = {};
  for (const k of [...Object.keys(MEASURES), ...Object.keys(MORE)]) { const l = figs.measure(k, ends); if (l) lines[k] = { tag: l.tag, unit: l.values.find(Boolean)?.unit, values: l.values.map((v) => v && [v.value, v.months ?? 0]) }; }
  const again = figs.repainted({ since: ends.at(-9) ?? ends[0], least: 0.02 }).map((x) => ({ ...x, first: { value: x.first.value, from: x.first.from.map(slim) }, later: { value: x.later.value, from: x.later.from.map(slim) } }));
  return { cik: figs.cik, name: figs.name, trade, day, ends, lines, again, filings: filings.filter((f) => f.filed <= day && f.filed >= from && /^(10-[KQ]|NT 10|8-K)/.test(f.form)).map(({ id, form, filed, period, items }) => [id, form, filed, period, items ?? '']) };
}
/** Stands in for Figures, so that the very same checks read a kept case and a live company. */
export class Kept {
  constructor(k) { Object.assign(this, { k, name: k.name, cik: k.cik }); this.filings = k.filings.map(([id, form, filed, period, items]) => ({ id, form, filed, period, items, url: '' })); }
  quarters(n) { return this.k.ends.slice(-n); }
  measure(key, ends) { const l = this.k.lines[key]; if (!l) return null; const values = ends.map((e) => { const v = l.values[this.k.ends.indexOf(e)]; return v ? { end: e, value: v[0], unit: l.unit, ...(v[1] && { months: v[1] }), how: 'as filed', from: [] } : null; }); return values.some(Boolean) ? { key, label: (MEASURES[key] ?? MORE[key])[0], tag: l.tag, values, n: values.filter(Boolean).length } : null; }
  repainted({ since }) { return this.k.again.filter((x) => x.end >= since); }
}
