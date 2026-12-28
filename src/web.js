// What was said outside the filings: earnings calls, announcements, reporting. Found with Exa through the Sprite's connector.
// Only for words. Figures that a company files are always taken from its filings.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const day = (s) => String(s ?? '').slice(0, 10), site = (u) => new URL(u).hostname.replace(/^www\./, '');

export class Web {
  constructor({ base, book, limit = 3, get = fetch }) { Object.assign(this, { base, book, limit, get, pages: new Map() }); }
  spent() { return existsSync(this.book) ? JSON.parse(readFileSync(this.book, 'utf8')).usd : 0; }
  async ask(path, body) {
    if (this.spent() >= this.limit) throw new Error('The web search allowance is used up. Work from the filings.');
    const res = await this.get(`${this.base}/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(45_000) }); if (!res.ok) throw new Error(`The web search answered ${res.status}.`);
    const j = await res.json(); writeFileSync(this.book, JSON.stringify({ usd: this.spent() + (j.costDollars?.total ?? 0.007) })); return j;
  }
  async search({ query, since, until }) {
    const { results = [] } = await this.ask('search', { query, numResults: 6, ...(since && { startPublishedDate: since }), ...(until && { endPublishedDate: until }), contents: { highlights: { maxCharacters: 500 } } });
    return results.map((r) => ({ page: r.url, title: r.title, site: site(r.url), published: day(r.publishedDate), glimpse: (r.highlights ?? []).join(' … ').slice(0, 600) }));
  }
  /** Fetches a page once and cuts it into numbered passages. */
  async page(url) {
    if (this.pages.has(url)) return this.pages.get(url); if (!/^https:\/\//.test(url)) throw new Error('Give the page address as the search returned it.');
    const { results = [] } = await this.ask('contents', { urls: [url], text: { maxCharacters: 120_000 } }), r = results[0]; if (!r?.text) throw new Error('That page could not be read.');
    const passages = []; let part = ''; for (const p of r.text.split(/\n+/).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean)) { if (part && part.length + p.length > 1400) { passages.push(part); part = ''; } part += `${part ? '\n' : ''}${p}`; } if (part) passages.push(part);
    const page = { url, title: r.title ?? site(url), site: site(url), published: day(r.publishedDate), passages }; this.pages.set(url, page); return page;
  }
}
