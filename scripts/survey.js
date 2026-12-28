// Runs the quick checks on a sample of US companies and counts how often each stands out, for src/usual.json.
// Usage: SEC_CONTACT=you@example.com node scripts/survey.js CACHE_DIR [HOW_MANY]
import { writeFileSync } from 'node:fs';
import { Book } from '../src/book.js';
import { Figures } from '../src/figures.js';
import { testQuarters } from '../src/quick.js';
import { Sec } from '../src/sec.js';
const [dir, many = 200] = process.argv.slice(2), sec = new Sec({ dir }), FRESH = 7 * 864e5, tests = {}, odd = {}; let read = 0, dull = 0;
// The SEC lists companies from the largest down, so every nth of them gives large and small ones alike.
const all = [...new Map(Object.values(JSON.parse(await sec.fetch('https://www.sec.gov/files/company_tickers.json', FRESH))).map((c) => [c.cik_str, c])).values()].slice(0, 2400), step = Math.max(1, Math.floor(all.length / +many)), queue = all.filter((_, i) => i % step === 3 % step);
await Promise.all([1, 2, 3, 4].map(async () => { for (let c; (c = queue.shift());) {
  try {
    const cik = String(c.cik_str).padStart(10, '0'), company = await sec.company(cik, FRESH), facts = JSON.parse(await sec.fetch(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, FRESH)), figs = new Figures(facts, company), ends = figs.quarters(9);
    if (ends.length < 8 || !figs.measure('net_income', ends) || Date.now() - Date.parse(ends.at(-1)) > 250 * 864e5) { dull++; continue; }
    read++; for (const t of testQuarters(figs, new Book({}), { trade: company.trade, filings: company.filings })) if (t.result !== 'could not run') { const x = (tests[t.test] ??= { ran: 0, odd: 0 }); x.ran++; if (t.result === 'stands out') { x.odd++; (odd[t.test] ??= []).push(`${c.ticker}: ${t.sides?.first} | ${t.sides?.second}`); } }
  } catch (e) { if (!/ 404 /.test(e.message)) console.error(c.ticker, e.message); dull++; }
} }));
if (process.env.SHOW) for (const [k, v] of Object.entries(odd)) console.log(`\n${k} ${tests[k].odd}/${tests[k].ran}\n  ${v.slice(0, 7).join('\n  ')}`);
if (!process.env.DRY) writeFileSync(new URL('../src/usual.json', import.meta.url), `${JSON.stringify({ made: new Date().toISOString().slice(0, 10), companies: read, tests }, null, 1)}\n`);
console.log(`${read} companies read, ${dull} without recent quarterly figures.`, Object.entries(tests).map(([k, v]) => `${k} ${v.odd}/${v.ran}`).join(', '));
