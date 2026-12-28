// Writes src/trades.json: the largest US-listed companies by line of business, so that a rival can be offered without a search.
// SEC_CONTACT=you@example.com node scripts/trades.js CACHE_DIR 1200
import { writeFileSync } from 'node:fs';
import { Sec } from '../src/sec.js';

const [dir, many = '1200'] = process.argv.slice(2), sec = new Sec({ dir }), out = {}, seen = new Set();
// The SEC lists the largest companies first. A company with two kinds of shares is there twice.
const all = Object.values(JSON.parse(await sec.fetch('https://www.sec.gov/files/company_tickers.json', 864e5))).filter((c) => !seen.has(c.cik_str) && seen.add(c.cik_str)).slice(0, +many);
let place = 0;
for (const c of all) {
  place++;
  const s = JSON.parse(await sec.fetch(`https://data.sec.gov/submissions/CIK${String(c.cik_str).padStart(10, '0')}.json`, 30 * 864e5).catch(() => 'null'));
  if (!s?.sic || !s.filings.recent.form.slice(0, 400).includes('10-Q')) continue;
  (out[s.sic] ??= []).push([c.ticker, s.name, place]);
}
writeFileSync(new URL('../src/trades.json', import.meta.url), JSON.stringify(out));
console.log(Object.keys(out).length, 'lines of business');
