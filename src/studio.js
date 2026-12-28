// The studio: what is on the wall, the settings, one job at a time, and the check for new filings, which the owner may put on a daily clock.
import { execFile } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Box } from './box.js';
import { Mind, Purse } from './claude.js';
import { Clock, cron } from './clock.js';
import { discover } from './connectors.js';
import { Book, refsIn, unsupported } from './book.js';
import { Web } from './web.js';
import { TOOLSETS } from './crew.js';
import { crewOf, Examination, READERS } from './ottoline.js';
import { reportFiles } from './report.js';
import { plainWords } from './plain.js';
import { Sec } from './sec.js';

const DEFAULTS = { reader: 'investor', materiality: 0.5, quarters: 6, sisters: [], team: {}, own: [], rules: [], limit: 6, web: true, daily: 15, allowance: 50, guests: 0, box: true, porter: { on: false, begins: false, at: '09:00', zone: 'UTC' } };
export const RULINGS = ['Explained', 'Ask them', 'Keep watching', 'Not important'];
/** The most one visitor's question may cost, in dollars. */
const GUEST = 0.15;
const cut = (v, n) => String(v ?? '').trim().slice(0, n), num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
/** A Sprite sleeps after 30 quiet seconds, even in the middle of a job. This holds it awake and lets go at the end. */
const awake = (...a) => execFile('sprite-env', ['keep-awake', ...a], () => {});

export class Studio {
  constructor({ root = process.env.DATA_DIR || 'data', connect = discover, mind, sec, box, clock = new Clock() } = {}) {
    Object.assign(this, { root, connect, clock, fixed: { mind, box }, job: null }); for (const d of ['companies', 'exams']) mkdirSync(join(root, d), { recursive: true });
    this.purse = new Purse(join(root, 'spent.json'), () => this.settings().allowance, () => this.settings().daily); this.sec = sec ?? new Sec({ dir: join(root, 'cache'), contact: () => this.read('contact.json')?.email });
    // A restart in the middle of a job leaves it half done. Say so instead of showing it as still running.
    for (const e of this.exams()) if (e.status === 'working') this.write(`exams/${e.id}.json`, { ...this.read(`exams/${e.id}.json`), status: 'stopped', problem: 'The studio restarted before this was finished.' });
  }
  read(f) { try { return JSON.parse(readFileSync(join(this.root, f), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } }
  write(f, v) { const p = join(this.root, f); writeFileSync(`${p}.new`, JSON.stringify(v)); renameSync(`${p}.new`, p); return v; }
  settings() { return { ...DEFAULTS, ...this.read('settings.json') }; }
  company(cik) { if (!/^(\d{10}|own\d{6,16})$/.test(cik ?? '')) throw new Error('Which company?'); const c = this.read(`companies/${cik}.json`); if (!c) throw new Error('That company is not on the wall.'); return c; }
  companies() { return readdirSync(join(this.root, 'companies')).filter((f) => f.endsWith('.json')).map((f) => this.read(`companies/${f}`)).sort((a, b) => (a.hung < b.hung ? 1 : -1)); }
  /** One line for each examination. A report runs to half a megabyte, so a file is read again only when it has changed. */
  exams() { this.index ??= new Map(); return readdirSync(join(this.root, 'exams')).filter((f) => f.endsWith('.json')).map((f) => { const at = statSync(join(this.root, 'exams', f)), stamp = `${at.mtimeMs}|${at.size}|${at.ino}`, old = this.index.get(f); if (old?.stamp === stamp) return old.line; const { id, company, started, status, problem, focus } = this.read(`exams/${f}`), line = { id, cik: company.cik, started, status, problem, focus }; this.index.set(f, { stamp, line }); return line; }).sort((a, b) => (a.started < b.started ? 1 : -1)); }
  exam(id) { if (!/^[\w-]{5,60}$/.test(id ?? '')) throw new Error('Which examination?'); const live = this.job?.state?.id === id ? this.job.state : this.read(`exams/${id}.json`); if (!live) throw new Error('There is no such examination.'); return live; }

  async tools() {
    const c = this.fixed.mind ? {} : await this.connect(), base = c.anthropic; if (!this.fixed.mind && !base) throw new Error('Ottoline has no mind yet. Connect Anthropic to this Sprite on Fly.io.');
    return { mind: this.fixed.mind ?? Mind.over(base, this.purse), box: this.settings().box ? (this.fixed.box ?? (c.box ? new Box({ base: c.box }) : null)) : null, web: this.settings().web && c.exa ? new Web({ base: c.exa, book: join(this.root, 'web.json') }) : null };
  }
  begin(kind, cik, work) {
    if (this.job) throw new Error('Ottoline is busy with one thing already. She will be free when it is done.'); const job = (this.job = { kind, cik, stop: false, started: new Date().toISOString() }); awake('--for', '45m');
    job.done = work(job).catch((e) => { job.problem = e.message; console.error(kind, e.code ?? '', e.message); }).finally(() => { this.job = null; if (this.next) { const n = this.next; this.next = null; n(); } else awake('--release'); }); return job;
  }
  async hang(ticker) { const [hit] = /^\d{10}$/.test(ticker) ? [{ cik: ticker }] : await this.sec.lookUp(ticker); if (!hit) throw new Error('The SEC has no company by that name.'); const old = this.read(`companies/${hit.cik}.json`); if (old) return old; const c = await this.sec.company(hit.cik); return this.write(`companies/${hit.cik}.json`, { cik: c.cik, name: c.name, ticker: c.ticker, trade: c.trade, hung: new Date().toISOString(), seen: c.filings[0]?.id, rulings: [], chat: [], news: [], open: false }); }

  /** The owner's own books: no public filings, only what they put in Box. */
  hangOwn(name, unit) { const n = cut(name, 60).replace(/[/\\]/g, ' ').trim(); if (n.length < 2) throw new Error('Give it a name.'); if (this.companies().some((c) => c.name.toLowerCase() === n.toLowerCase())) throw new Error('There is one with that name already.'); const cik = `own${Date.now()}`; return this.write(`companies/${cik}.json`, { cik, own: true, unit: ['USD', 'GBP', 'EUR', 'INR'].includes(unit) ? unit : 'amount', name: n, ticker: '', trade: 'Private books', hung: new Date().toISOString(), rulings: [], chat: [], news: [], open: false }); }
  async drawer(cik) { const { box } = await this.tools(); if (!box) throw new Error('Box is not connected.'); const d = await box.drawers(this.company(cik).name); return { url: `https://app.box.com/folder/${d.cases}` }; }
  /** The canvas and the standard tests, with no AI. Visitors may ask for any company, up to a number a day. */
  async easel(who, owner) {
    if (/^own\d/.test(who)) { const c = this.company(who); if (!owner && !c.open) throw new Error('That is not on show.'); const { box } = await this.tools(), x = new Examination({ sec: this.sec, box, settings: this.settings(), state: { company: { cik: c.cik, name: c.name, ticker: '', own: true, unit: c.unit } } }); await x.books(box ? await box.caseFiles(c.name) : []); return x.state; }
    const [hit] = /^\d{10}$/.test(who) ? [{ cik: who }] : await this.sec.lookUp(String(who ?? '').slice(0, 60)); if (!hit) throw new Error('The SEC has no company by that name.');
    this.quick ??= new Map(); const old = this.quick.get(hit.cik); if (old && Date.now() - old.at < 6 * 36e5) return old.x;
    if (!owner) { const day = new Date().toISOString().slice(0, 10); if (this.looks?.day !== day) this.looks = { day, n: 0 }; if (++this.looks.n > 150) throw new Error('Visitors have looked at 150 new companies today, which is my limit. Try one that is already on the wall.'); }
    const c = await this.sec.company(hit.cik), x = new Examination({ sec: this.sec, settings: { ...this.settings(), quarters: 6 }, state: { company: { cik: c.cik, name: c.name, ticker: c.ticker } } }); const dull = `${c.name} files no recent quarterly figures that I can read. Funds and most foreign companies don’t. Try a US company, such as NVDA or BA.`;
    try { await x.easel(); } catch (e) { throw / 404 /.test(e.message) ? new Error(dull) : e; } if (x.state.easel.lines.length < 6) throw new Error(dull);
    this.quick.set(hit.cik, { at: Date.now(), x: x.state }); if (this.quick.size > 40) this.quick.delete(this.quick.keys().next().value); return x.state;
  }
  /** The same check that every finding went through, open to anyone who wants to try it. */
  check(id, finding, text) { const e = this.exam(id), f = e.findings[finding]; if (!f) throw new Error('There is no such finding.'); const book = new Book(e.book); return { bad: unsupported(cut(text, 1500), [f.amount, ...f.evidence, ...refsIn(text)].filter((x) => e.book[x]).flatMap((x) => [...book.roots(x)]), book) }; }
  /** Starts an examination, or goes on with one that stopped. */
  examine(cik, focus = '', old = '') {
    const c = this.company(cik), settings = this.settings(), was = old ? this.exam(old) : null; if (was && (was.company.cik !== cik || was.status !== 'stopped')) throw new Error('That one can’t be carried on.');
    const id = was?.id ?? `${c.ticker.toLowerCase() || (c.own ? 'books' : 'co')}-${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}`, state = was ? { ...was, status: 'working', problem: undefined } : { id, company: { cik, name: c.name, ticker: c.ticker, ...(c.own && { own: true, unit: c.unit }) }, focus: cut(focus, 600), started: new Date().toISOString(), status: 'working', settings: { reader: settings.reader, materiality: settings.materiality, limit: settings.limit } }; let last = 0;
    const before = was?.spent?.usd ?? 0, tally = (t) => ({ usd: before + t.usd, by: t.by });
    const save = () => this.write(`exams/${id}.json`, state);
    this.begin('examination', cik, async (job) => {
      job.state = state; save();
      try {
        const x = new Examination({ ...(await this.tools()), sec: this.sec, settings, state, stop: () => job.stop, saved: () => { if (Date.now() - last > 1500) { last = Date.now(); state.spent = tally(x.till); save(); } } });
        try { await x.run({ focus: state.focus, past: c.rulings.slice(-20), resumed: !!was }); } finally { state.spent = tally(x.till); }
        state.status = 'done'; const now = this.company(cik); this.write(`companies/${cik}.json`, { ...now, news: [], seen: c.own ? undefined : ((await this.sec.company(cik)).filings[0]?.id ?? now.seen) }); save(); await this.fileInBox(state, x.box);
      } catch (e) { state.status = 'stopped'; state.problem = e.message; throw e; } finally { save(); }
    }); return { id };
  }
  async fileInBox(state, box) {
    if (!box || !state.report) return; try { state.filed = []; for (const f of reportFiles(state, state.rulings)) state.filed.push(await box.file(state.company.name, f.name, f.data, f.type)); state.log?.push({ at: new Date().toISOString(), who: 'ottoline', kind: 'does', text: 'files the report and its evidence in Box' }); } catch (e) { state.box_problem = e.message; }
  }
  /** The owner rules on a finding. Rulings are remembered and read at the next examination of the same company. */
  async rule(id, finding, ruling, why = '') {
    const s = this.exam(id), f = s.findings?.[finding]; if (!f || !s.report) throw new Error('There is no such finding.'); if (ruling && !RULINGS.includes(ruling)) throw new Error('Choose one of the four rulings.'); s.rulings ??= {};
    if (ruling) s.rulings[finding] = { ruling, why: cut(why, 400), at: new Date().toISOString() }; else delete s.rulings[finding]; this.write(`exams/${id}.json`, s);
    const c = this.company(s.company.cik); c.rulings = [...c.rulings.filter((r) => !(r.exam === id && r.finding === finding)), ...(ruling ? [{ exam: id, finding, title: f.title, ruling, why: cut(why, 400) }] : [])].slice(-60); this.write(`companies/${c.cik}.json`, c); return s.rulings;
  }
  async refile(id) { const s = this.exam(id), { box } = await this.tools(); if (!box) throw new Error('Box is not connected, or is switched off in Settings.'); delete s.box_problem; await this.fileInBox(s, box); this.write(`exams/${id}.json`, s); if (s.box_problem) throw new Error(s.box_problem); return s.filed; }

  /** Writes the plain version of a finished report that has none, such as when the money ran out on the last step. */
  explain(id) {
    const s = this.exam(id); if (s.status !== 'done' || !s.report) throw new Error('That report is not finished.');
    this.begin('plain words', s.company.cik, async (job) => { const x = new Examination({ ...(await this.tools()), sec: this.sec, settings: { ...this.settings(), limit: 1 }, state: s, stop: () => job.stop }); s.plain = await plainWords(s, { mind: x.mind, till: x.till, book: x.book, note: (k, t) => x.note('ottoline', k, t) }); s.spent.usd = (s.spent.usd ?? 0) + x.till.usd; x.note('ottoline', 'does', 'puts it in plain words'); this.write(`exams/${id}.json`, s); }); return { id };
  }

  talk(cik, words) {
    const c = this.company(cik), text = cut(words, 2000); if (!text) throw new Error('Say something first.'); const latest = this.exams().find((e) => e.cik === cik && e.status === 'done') ?? this.exams().find((e) => e.cik === cik), s = latest ? this.exam(latest.id) : { company: { cik, name: c.name, ticker: c.ticker, ...(c.own && { own: true, unit: c.unit }) } };
    const add = (who, t, more) => { const now = this.company(cik); now.chat = [...now.chat, { who, text: t, at: new Date().toISOString(), ...more }].slice(-80); this.write(`companies/${cik}.json`, now); }, chat = c.chat;
    const job = this.begin('talk', cik, async (job) => {
      add('owner', text); let again = null; job.state = undefined;
      try { const x = new Examination({ ...(await this.tools()), sec: this.sec, settings: { ...this.settings(), limit: 0.8 }, state: s, stop: () => job.stop, saved: () => { job.doing = s.log.at(-1)?.text; } }), before = s.log.length;
        const r = await x.talk(text, { chat, change: (i) => { const v = this.settings(), team = { ...v.team }; for (const [ks, on] of [[i.switch_on, true], [i.switch_off, false]]) for (const k of ks ?? []) team[k] = { ...team[k], on }; this.save({ ...(i.reader && { reader: i.reader }), ...(i.materiality !== undefined && { materiality: i.materiality }), ...(i.sisters && { sisters: i.sisters }), team, ...(i.add_rule && { rules: [...v.rules, i.add_rule] }) }); return 'Changed. It counts from the next examination.'; }, begin: ({ focus }) => { again = focus ?? ''; return 'It will start when this reply is sent.'; } });
        s.log.length = before; add('ottoline', r, { book: Object.fromEntries([...new Set([...r.matchAll(/[FSQB]\d+/g)].map((m) => m[0]))].map((k) => [k, s.book[k]])) }); if (latest) this.write(`exams/${latest.id}.json`, s); if (again !== null) this.next = () => { try { this.examine(cik, again); } catch (e) { console.error(e.message); } };
      } catch (e) { add('ottoline', `I could not answer that. ${e.message}`, { failed: true }); }
    }); return { started: job.started };
  }
  /** What visitors' questions have cost today, and whether there is room for another. Nothing, unless the owner sets an amount. */
  guestsLeft() { const day = new Date().toISOString().slice(0, 10), g = this.read('guests.json') ?? { days: {} }; return { day, g, left: this.settings().guests - (g.days[day] ?? 0) - (this.guestsIn ?? 0) * GUEST }; }
  /** A visitor's question about something on show. She may only read, nothing is kept, and it has its own small daily limit. */
  async guest(id, words, chat = []) {
    const e = this.exam(id), c = this.company(e.company.cik), text = cut(words, 400); if (!this.onShow(id)) throw new Error('That is not on show.'); if (text.length < 3) throw new Error('Ask something first.');
    if (this.guestsLeft().left < GUEST) throw new Error('I have answered all the questions the owner allows for today. Everything else here still works.'); if ((this.guestsIn ?? 0) >= 2) throw new Error('I am answering two other people. Try again in a minute.');
    this.guestsIn = (this.guestsIn ?? 0) + 1; awake('--for', '5m'); const s = structuredClone(e); delete s.rulings; delete s.focus; let x;
    try {
      x = new Examination({ ...(await this.tools()), web: null, sec: this.sec, settings: { ...this.settings(), rules: [], limit: GUEST, web: false }, state: s });
      const said = (Array.isArray(chat) ? chat : []).slice(-6).map((m) => ({ who: m?.who === 'ottoline' ? 'ottoline' : 'owner', text: cut(m?.text, 800) })), r = await x.talk(text, { chat: said, guest: true });
      return { text: r, book: Object.fromEntries([...new Set(r.match(/\b[FSQB]\d+/g) ?? [])].filter((k) => s.book[k]).map((k) => { const { url, ...v } = s.book[k]; return [k, c.own ? v : s.book[k]]; })) };
    } catch (err) { console.error('visitor', err.code ?? '', err.message); throw new Error(err.code === 'money' ? 'That question needs more work than a visitor’s question may cost. Try a narrower one.' : 'I could not answer that one with evidence. Try asking it another way.'); }
    finally { this.guestsIn--; const { day, g } = this.guestsLeft(), usd = x?.till.usd ?? 0; this.write('guests.json', { days: { ...g.days, [day]: (g.days[day] ?? 0) + usd } }); if (!this.job && !this.guestsIn) awake('--release'); }
  }
  stop() { if (this.job) this.job.stop = true; }

  save(v) {
    const s = this.settings(), n = { ...s }; if (v.reader in READERS) n.reader = v.reader; if ('materiality' in v) n.materiality = num(v.materiality, 0, 20, s.materiality); if ('quarters' in v) n.quarters = Math.round(num(v.quarters, 4, 12, s.quarters)); if ('limit' in v) n.limit = num(v.limit, 0.5, 20, s.limit); if ('daily' in v) n.daily = num(v.daily, 0, 100, s.daily); if ('guests' in v) n.guests = num(v.guests, 0, 10, s.guests); if ('allowance' in v) n.allowance = num(v.allowance, 0, 100, s.allowance);
    if (Array.isArray(v.sisters)) n.sisters = v.sisters.map((x) => cut(x, 12).toUpperCase()).filter(Boolean).slice(0, 4); if (Array.isArray(v.rules)) n.rules = v.rules.map((x) => cut(x, 300)).filter(Boolean).slice(0, 20); if (typeof v.box === 'boolean') n.box = v.box; if (typeof v.web === 'boolean') n.web = v.web; if (v.porter && 'begins' in v.porter) n.porter = { ...DEFAULTS.porter, ...s.porter, begins: !!v.porter.begins };
    if (Array.isArray(v.own)) n.own = v.own.slice(0, 6).map((o, i) => ({ key: /^own\d+$/.test(o.key) ? o.key : `own${Date.now() % 1e7}${i}`, name: cut(o.name, 40), does: cut(o.does, 160), brief: cut(o.brief, 1500), toolsets: (o.toolsets ?? []).filter((t) => t in TOOLSETS) })).filter((o) => o.name && o.brief);
    if (v.team) for (const k of Object.keys(crewOf(n))) if (v.team[k]) n.team = { ...n.team, [k]: { on: v.team[k].on !== false, extra: cut(v.team[k].extra, 600), effort: ['low', 'medium', 'high'].includes(v.team[k].effort) ? v.team[k].effort : 'medium', model: v.team[k].model === 'strong' ? 'strong' : 'light' } };
    if (typeof v.contact === 'string') { const email = v.contact.trim(); if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('That does not look like an email address.'); this.write('contact.json', { email }); } return this.write('settings.json', n);
  }
  show(cik, open) { const c = this.company(cik); c.open = !!open; return this.write(`companies/${cik}.json`, c); }
  take(cik) { const c = this.company(cik); if (this.job?.cik === cik) throw new Error('She is working on that one.'); renameSync(join(this.root, `companies/${c.cik}.json`), join(this.root, `companies/${c.cik}.taken`)); }

  /** Puts the check on a daily clock, or takes it off. Only the owner's own switch comes here: no start, deploy or conversation does. */
  async schedule({ on, at, zone }) {
    const p = { ...DEFAULTS.porter, ...this.settings().porter }; if (at) p.at = String(at); if (zone) p.zone = String(zone); cron(p.at, p.zone);
    if (on) await this.clock.on(p.at, p.zone); else await this.clock.off(); p.on = !!on; return this.write('settings.json', { ...this.settings(), porter: p });
  }
  /** Reads the list of new filings. It costs nothing. Only the daily clock may go on to an examination, and only if the owner said so. */
  async porter(daily = false) {
    const s = this.settings(), out = []; if (daily && !s.porter.on) return ['The daily check is off.'];
    for (const c of this.companies()) { if (c.own) continue; const { filings } = await this.sec.company(c.cik, 0), n = filings.findIndex((f) => f.id === c.seen), fresh = filings.slice(0, n < 0 ? 0 : n).filter((f) => /^(10-[KQ]|NT |DEF 14A)/.test(f.form) || (f.form.startsWith('8-K') && /2\.02|4\.0[12]|5\.02|1\.0[35]|2\.0[56]/.test(f.items)));
      if (filings[0] && filings[0].id !== c.seen) this.write(`companies/${c.cik}.json`, { ...this.company(c.cik), seen: filings[0].id, news: [...fresh.map(({ id, form, filed, items, url }) => ({ id, form, filed, items, url })), ...(c.news ?? [])].slice(0, 12) }); out.push(`${c.name}: ${fresh.length} new`);
      if (daily && s.porter.begins && fresh.some((f) => /^10-[KQ]/.test(f.form)) && !this.job) { this.examine(c.cik, `A new ${fresh.find((f) => /^10-/.test(f.form)).form} has arrived. What changed since the last one, and what became of what the owner wanted watched?`); await this.job?.done; } }
    this.write('porter.json', { at: new Date().toISOString(), result: out }); return out;
  }
  /** Visitors see the newest finished examination of each company the owner opened. An older one may say something since corrected. */
  onShow(id, cik = this.exam(id).company.cik) { return !!this.company(cik).open && this.exams().find((e) => e.cik === cik && e.status === 'done')?.id === id; }
  async view(owner) {
    const s = this.settings(), all = this.companies().filter((c) => owner || c.open), cik = new Set(all.map((c) => c.cik)), shown = this.exams().filter((e) => cik.has(e.cik) && (owner || this.onShow(e.id, e.cik))), j = this.job && cik.has(this.job.cik) ? { kind: this.job.kind, cik: this.job.cik, id: this.job.state?.id, started: this.job.started, doing: owner ? this.job.doing : undefined } : null;
    return { owner, companies: all.map(({ chat, rulings, seen, ...c }) => ({ ...c, ...(owner ? { chat, rulings: rulings.length } : { chat: [], news: [] }) })), exams: shown, job: j, crew: Object.fromEntries(Object.entries(crewOf(s)).map(([k, m]) => [k, { name: m.name, does: m.does, own: m.own, needs: m.needs, private: m.private, ...(owner && m.own ? { brief: m.brief } : {}) }])), readers: Object.keys(READERS), toolsets: Object.keys(TOOLSETS), rulings: RULINGS, answers: this.guestsLeft().left >= GUEST, ...(owner ? { settings: { ...s, contact: !!this.read('contact.json')?.email }, spent: await this.purse.read(), left: await this.purse.left(), porter: this.read('porter.json') } : {}) };
  }
}
