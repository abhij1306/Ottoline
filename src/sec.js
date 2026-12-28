// Reads the SEC's public records: a company's filed figures, its list of filings, and the text of each filing.
// The SEC asks automated readers to name a contact. The owner sets it; it is sent to the SEC and shown nowhere.
import { createHash } from 'node:crypto';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { toPassages } from './passages.js';

const HOUR = 3_600_000, GAP = 130; // The SEC allows ten requests a second. This stays under eight.
const pad = (cik) => String(+cik).padStart(10, '0');

export class Sec {
  constructor({ dir = 'data/cache', contact = () => process.env.SEC_CONTACT, get = fetch } = {}) {
    Object.assign(this, { dir, contact, get, line: Promise.resolve(), texts: new Map() });
  }

  /** One request at a time, with a copy kept on disk. `keep` is how long the copy stays good. */
  async fetch(url, keep = Infinity) {
    const file = join(this.dir, createHash('sha1').update(url).digest('hex') + '.gz');
    const age = await stat(file).then((s) => Date.now() - s.mtimeMs, () => Infinity);
    if (age < keep) return gunzipSync(await readFile(file)).toString();
    const contact = await this.contact();
    if (!contact) throw new Error('The SEC wants a contact address from automated readers. Add one in Settings.');
    const turn = this.line.then(() => new Promise((r) => setTimeout(r, GAP)));
    this.line = turn;
    await turn;
    const res = await this.get(url, { headers: { 'user-agent': `Ottoline ${contact}` }, signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw Object.assign(new Error(`The SEC answered ${res.status} for ${new URL(url).pathname}`), { status: res.status });
    const text = await res.text();
    await mkdir(this.dir, { recursive: true });
    await writeFile(file, gzipSync(text));
    return text;
  }

  async lookUp(words) {
    const all = Object.values(JSON.parse(await this.fetch('https://www.sec.gov/files/company_tickers.json', 24 * HOUR)));
    const q = String(words).trim().toLowerCase(), bare = (t) => t.toLowerCase().replace(/[^a-z0-9]/g, ''), b = bare(q);
    if (!b) return [];
    const rank = (c) => (c.ticker.toLowerCase() === q ? 0 : c.title.toLowerCase().startsWith(q) ? 1 : c.title.toLowerCase().includes(q) ? 2 : b.length > 3 && bare(c.title).startsWith(b) ? 3 : 9);
    return all.filter((c) => rank(c) < 9).sort((a, b) => rank(a) - rank(b)).slice(0, 8)
      .map((c) => ({ cik: pad(c.cik_str), ticker: c.ticker, name: c.title }));
  }

  async facts(cik) { return JSON.parse(await this.fetch(`https://data.sec.gov/api/xbrl/companyfacts/CIK${pad(cik)}.json`, 12 * HOUR)); }

  async company(cik, fresh = 6 * HOUR) {
    const s = JSON.parse(await this.fetch(`https://data.sec.gov/submissions/CIK${pad(cik)}.json`, fresh)), r = s.filings.recent;
    return {
      cik: pad(cik), name: s.name, ticker: s.tickers?.[0] ?? '', trade: s.sicDescription, sic: s.sic, yearEnd: s.fiscalYearEnd,
      filings: r.form.map((form, i) => ({
        id: r.accessionNumber[i], form, filed: r.filingDate[i], period: r.reportDate[i], items: r.items[i],
        url: `https://www.sec.gov/Archives/edgar/data/${+cik}/${r.accessionNumber[i].replaceAll('-', '')}/${r.primaryDocument[i]}`,
      })),
    };
  }

  async filing(cik, id) {
    const f = (await this.company(cik)).filings.find((x) => x.id === id);
    if (!f) throw new Error(`There is no filing ${id} in this company's recent list.`);
    return f;
  }

  /** A filing as numbered passages. News releases come as attachments to an 8-K, so those are read too. */
  async text(cik, id) {
    if (this.texts.has(id)) return this.texts.get(id);
    const f = await this.filing(cik, id), base = f.url.slice(0, f.url.lastIndexOf('/')), urls = [f.url];
    if (f.form.startsWith('8-K')) {
      const { directory } = JSON.parse(await this.fetch(`${base}/index.json`));
      urls.push(...directory.item.map((i) => i.name).filter((n) => /\.htm$/i.test(n) && !/^R\d+\.htm$|index/i.test(n) && !f.url.endsWith(`/${n}`)).slice(0, 4).map((n) => `${base}/${n}`));
    }
    const passages = [];
    for (const url of urls) passages.push(...toPassages(await this.fetch(url)).map((p) => ({ ...p, url })));
    passages.forEach((p, i) => (p.n = i + 1));
    const out = { ...f, passages };
    this.texts.set(id, out);
    if (this.texts.size > 12) this.texts.delete(this.texts.keys().next().value);
    return out;
  }
}
