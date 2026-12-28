// The studio: what is on the wall, the settings, one job at a time, and the check for new filings, which the owner may put on a daily clock.
import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Box } from './box.js';
import { Mind, Purse } from './claude.js';
import { Clock, cron } from './clock.js';
import { discover } from './connectors.js';
import { Ear, saidAbout } from './ear.js';
import { Book, refsIn, unsupported } from './book.js';
import { Web } from './web.js';
import { TOOLSETS } from './crew.js';
import { crewOf, Examination, READERS } from './ottoline.js';
import { Bench } from './bench.js';
import { beside, rivalsOf } from './beside.js';
import { Case } from './case.js';
import { everyday } from './everyday.js';
import { Figures } from './figures.js';
import { Pockets } from './pocket.js';
import { caseFiles, reportFiles } from './report.js';
import { plainWords } from './plain.js';
import { Sec } from './sec.js';
import { method, START } from './method.js';
import { propose } from './propose.js';
import { Till } from './ottoline.js';

const DEFAULTS = { reader: 'investor', materiality: 0.5, quarters: 6, sisters: [], team: {}, own: [], rules: [], limit: 6, web: true, daily: 15, allowance: 50, guests: 0, listen: 3, box: true, porter: { on: false, begins: false, at: '09:00', zone: 'UTC' } };
export const RULINGS = ['Explained', 'Ask them', 'Keep watching', 'Not important'];
/** The most one visitor's question may cost, in dollars. */
const GUEST = 0.15;
/** The most one investigation may cost. Its result is kept, so the same case is paid for once. */
const CASE = 0.5;
const cut = (v, n) => String(v ?? '').trim().slice(0, n), num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
/** A Sprite sleeps after 30 quiet seconds, even in the middle of a job. This holds it awake and lets go at the end. */
const awake = (...a) => execFile('sprite-env', ['keep-awake', ...a], () => {});

/** The newest quarterly or yearly report on the SEC's list. */
const newest = (c) => { const f = c.filings.find((x) => /^10-[KQ]$/.test(x.form)); return f && { id: f.id, form: f.form, filed: f.filed, period: f.period, url: f.url }; };

export class Studio {
  constructor({ root = process.env.DATA_DIR || 'data', connect = discover, mind, sec, box, ear, clock = new Clock() } = {}) {
    Object.assign(this, { root, connect, clock, fixed: { mind, box, ear }, job: null, hears: !!ear, pockets: new Pockets(), running: new Map(), lately: new Map(), held: 0 }); if (!mind && !ear) this.ears().catch(() => {}); for (const d of ['companies', 'exams', 'cases']) mkdirSync(join(root, d), { recursive: true });
    this.purse = new Purse(join(root, 'spent.json'), () => this.settings().allowance, () => this.settings().daily); this.sec = sec ?? new Sec({ dir: join(root, 'cache'), contact: () => this.read('contact.json')?.email });
    const own = this.read('method.json'); method.now = own && own.version >= START.version ? own : START;
    // A restart in the middle of a job leaves it half done. Say so instead of showing it as still running.
    for (const e of this.exams()) if (e.status === 'working') this.write(`exams/${e.id}.json`, { ...this.read(`exams/${e.id}.json`), status: 'stopped', problem: 'The studio restarted before this was finished.' });
  }
  /** Each agent's own conversation in an examination, kept until the report is done. */
  minds(id) { return (key) => { const f = `minds/${id}/${key.replace(/\W/g, '')}.json`; return { load: () => this.read(f), keep: (m) => { mkdirSync(join(this.root, 'minds', id), { recursive: true }); this.write(f, m); } }; }; }
  read(f) { try { return JSON.parse(readFileSync(join(this.root, f), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } }
  write(f, v) { const p = join(this.root, f); writeFileSync(`${p}.new`, JSON.stringify(v)); renameSync(`${p}.new`, p); return v; }
  settings() { return { ...DEFAULTS, ...this.read('settings.json') }; }
  company(cik) { if (!/^(\d{10}|own\d{6,16})$/.test(cik ?? '')) throw new Error('Which company?'); const c = this.read(`companies/${cik}.json`); if (!c) throw new Error('That company is not on the wall.'); return c; }
  companies() { return readdirSync(join(this.root, 'companies')).filter((f) => f.endsWith('.json')).map((f) => this.read(`companies/${f}`)).sort((a, b) => (a.hung < b.hung ? 1 : -1)); }
  /** One line for each examination. A report runs to half a megabyte, so a file is read again only when it has changed. */
  exams() { this.index ??= new Map(); return readdirSync(join(this.root, 'exams')).filter((f) => f.endsWith('.json')).map((f) => { const at = statSync(join(this.root, 'exams', f)), stamp = `${at.mtimeMs}|${at.size}|${at.ino}`, old = this.index.get(f); if (old?.stamp === stamp) return old.line; const { id, company, started, status, problem, focus } = this.read(`exams/${f}`), line = { id, cik: company.cik, started, status, problem, focus }; this.index.set(f, { stamp, line }); return line; }).sort((a, b) => (a.started < b.started ? 1 : -1)); }
  exam(id) { if (!/^[\w-]{5,60}$/.test(id ?? '')) throw new Error('Which examination?'); const live = this.job?.state?.id === id ? this.job.state : this.read(`exams/${id}.json`); if (!live) throw new Error('There is no such examination.'); return live; }

  /** Box by itself, for work that needs no AI. */
  async cabinet() { return this.settings().box ? (this.fixed.box ?? (this.fixed.mind ? null : ((c) => (c.box ? new Box({ base: c.box }) : null))(await this.connect()))) : null; }
  /** What listening needs. It uses no AI model of hers, only Deepgram and the search for the recording. */
  async ears(c) { c ??= this.fixed.ear || this.fixed.mind ? {} : await this.connect(); const web = this.settings().web && c.exa ? new Web({ base: c.exa, book: join(this.root, 'web.json') }) : null, ear = this.fixed.ear ?? (c.deepgram ? new Ear({ base: c.deepgram, dir: join(this.root, 'calls'), web, limit: () => this.settings().listen }) : null); this.hears = !!ear; return { ear, web }; }
  /** The calls she has listened to for a company. */
  calls(cik, owner = true) { return Ear.of(join(this.root, 'calls'), cik).filter((c) => owner || !c.file); }
  /** An examination as a visitor may see it: nothing from a recording the owner gave her, no link into their Box, no costs and no private wishes. */
  open(e) {
    const mine = new Set(Ear.of(join(this.root, 'calls'), e.company.cik).filter((c) => c.file).map((c) => c.id)), book = Object.entries(e.book ?? {}).filter(([, v]) => !mine.has(v.heard?.call)).map(([k, v]) => { if (!e.company.own && !/box\.com/.test(v.url ?? '')) return [k, v]; const { url, ...rest } = v; return [k, rest]; }), { spent, focus, settings, notes, filed, box_problem, ...rest } = e; return { ...rest, tests: e.tests?.filter((t) => !mine.has(t.call)), book: Object.fromEntries(book) };
  }
  async tools() {
    const c = this.fixed.mind ? {} : await this.connect(), base = c.anthropic; if (!this.fixed.mind && !base) throw new Error('Ottoline has no mind yet. Connect Anthropic to this Sprite on Fly.io.');
    return { mind: this.fixed.mind ?? Mind.over(base, this.purse), box: this.settings().box ? (this.fixed.box ?? (c.box ? new Box({ base: c.box }) : null)) : null, ...(await this.ears(c)) };
  }
  begin(kind, cik, work) {
    if (this.job) throw new Error('Ottoline is busy with one thing already. She will be free when it is done.'); const job = (this.job = { kind, cik, stop: false, words: [], started: new Date().toISOString() }); awake('--for', '45m');
    job.done = work(job).catch((e) => { job.problem = e.message; console.error(kind, e.code ?? '', e.message); }).finally(() => { this.job = null; if (this.next) { const n = this.next; this.next = null; n(); } else this.rest(); }); return job;
  }
  async hang(ticker) { const [hit] = /^\d{10}$/.test(ticker) ? [{ cik: ticker }] : await this.sec.lookUp(ticker); if (!hit) throw new Error('The SEC has no company by that name.'); const old = this.read(`companies/${hit.cik}.json`); if (old) return old; const c = await this.sec.company(hit.cik); return this.write(`companies/${hit.cik}.json`, { cik: c.cik, name: c.name, ticker: c.ticker, trade: c.trade, hung: new Date().toISOString(), seen: c.filings[0]?.id, rulings: [], chat: [], news: [], open: false }); }

  /** The owner's own books: no public filings, only what they put in Box. */
  hangOwn(name, unit) { const n = cut(name, 60).replace(/[/\\]/g, ' ').trim(); if (n.length < 2) throw new Error('Give it a name.'); if (this.companies().some((c) => c.name.toLowerCase() === n.toLowerCase())) throw new Error('There is one with that name already.'); const cik = `own${Date.now()}`; return this.write(`companies/${cik}.json`, { cik, own: true, unit: ['USD', 'GBP', 'EUR', 'INR'].includes(unit) ? unit : 'amount', name: n, ticker: '', trade: 'Private books', hung: new Date().toISOString(), rulings: [], chat: [], news: [], open: false }); }
  async drawer(cik) { const box = await this.cabinet(); if (!box) throw new Error('Box is not connected.'); const d = await box.drawers(this.company(cik).name); return { url: `https://app.box.com/folder/${d.cases}` }; }
  /** The canvas and the standard tests, with no AI. Visitors may ask for any company, up to a number a day. */
  async easel(who, owner, from) {
    if (/^own\d/.test(who)) { const c = this.company(who); if (!owner && !c.open) throw new Error('That is not on show.'); if (!owner) this.count(from); const box = await this.cabinet(), x = new Examination({ sec: this.sec, box, settings: this.settings(), state: { company: { cik: c.cik, name: c.name, ticker: '', own: true, unit: c.unit } }, rules: c.keeps, calls: this.calls(c.cik, owner) }); await x.books(box ? await box.caseFiles(c.name) : []); return owner ? x.state : this.open(x.state); }
    const [hit] = /^\d{10}$/.test(who) ? [{ cik: who }] : await this.sec.lookUp(String(who ?? '').slice(0, 60)); if (!hit) throw new Error('The SEC has no company by that name.');
    this.quick ??= new Map(); const old = this.quick.get(hit.cik); if (old && Date.now() - old.at < 6 * 36e5) return owner ? old.x : this.open(old.x);
    if (!owner) this.count(from);
    const c = await this.sec.company(hit.cik), x = new Examination({ sec: this.sec, calls: this.calls(hit.cik), settings: { ...this.settings(), quarters: 6 }, state: { company: { cik: c.cik, name: c.name, ticker: c.ticker } } }); const dull = `${c.name} files no recent quarterly figures that I can read. Funds and most foreign companies don’t. Try a US company, such as NVDA or BA.`;
    try { await x.easel(); } catch (e) { throw / 404 /.test(e.message) ? new Error(dull) : e; } if (x.state.easel.lines.length < 6) throw new Error(dull);
    x.state.newest = newest(c); this.quick.set(hit.cik, { at: Date.now(), x: x.state }); if (this.quick.size > 40) this.quick.delete(this.quick.keys().next().value); return owner ? x.state : this.open(x.state);
  }
  /** An everyday question about a company, answered by code from its filed figures. The same answer holds until a new report comes. */
  async plain(cik, what, owner, from) {
    if (!/^\d{10}$/.test(cik ?? '') || !['health', 'profit', 'changed'].includes(what)) throw new Error('Ask me that about a company listed in the US.');
    const c = await this.sec.company(cik), k = `${cik}|${what}|${newest(c)?.id}`; this.answers ??= new Map(); if (this.answers.has(k)) return this.answers.get(k); if (!owner && !this.quick?.has(cik)) this.count(from);
    const { book, ...r } = await everyday(what, { figs: new Figures(await this.sec.facts(cik), c), company: c, read: what === 'health' ? async () => { const f = newest(c); return f && this.sec.text(cik, f.id); } : null }); if (r.cannot) return { cannot: r.cannot };
    const ids = [...JSON.stringify(r).matchAll(/\b[FSQ]\d+\b/g)].map((m) => m[0]), got = { ...r, name: c.name, book: Studio.proof(book.entries, ids.join(' ')) }; this.answers.set(k, got); if (this.answers.size > 200) this.answers.delete(this.answers.keys().next().value); return got;
  }
  /** Which companies have filed a report since a visitor last looked. The visitor's own browser remembers what they saw; nothing about them is kept here. */
  async since(ciks) { return Promise.all(ciks.filter((x) => /^\d{10}$/.test(x)).slice(0, 8).map(async (cik) => { try { const c = await this.sec.company(cik); return { cik, name: c.name, ticker: c.ticker, newest: newest(c) }; } catch { return { cik }; } })); }
  /** One visitor's share of the day, so that a script can't use up what is meant for everyone. The address is scrambled, held in memory and forgotten at midnight. Without an address only the limits for all visitors count. */
  share(from, what, most, words, add = 1) {
    if (!from) return; const day = new Date().toISOString().slice(0, 10); if (this.shares?.day !== day) this.shares = { day, salt: randomUUID(), of: new Map() };
    const k = createHash('sha256').update(this.shares.salt + from).digest('hex').slice(0, 20), n = this.shares.of.get(k) ?? {}; if ((n[what] ?? 0) + (add || 1e-9) > most) throw new Error(words); if (this.shares.of.size > 5000) this.shares.of.clear(); this.shares.of.set(k, { ...n, [what]: (n[what] ?? 0) + add });
  }
  /** Visitors may look at a number of new companies a day. */
  count(from) { this.share(from, 'looks', 60, 'You have looked at 60 new companies today, which is one visitor’s share. The ones here stay open.'); const day = new Date().toISOString().slice(0, 10); if (this.looks?.day !== day) this.looks = { day, n: 0 }; if (++this.looks.n > 300) throw new Error('Visitors have looked at 300 new companies today, which is my limit. Try one that is already here.'); }
  /** The same check that every finding went through, open to anyone who wants to try it. */
  check(id, finding, text) { const e = this.exam(id), f = e.findings[finding]; if (!f) throw new Error('There is no such finding.'); const book = new Book(e.book); return { bad: unsupported(cut(text, 1500), [f.amount, ...f.evidence, ...refsIn(text)].filter((x) => e.book[x]).flatMap((x) => [...book.roots(x)]), book) }; }
  /** Starts an examination, or goes on with one that stopped. */
  examine(cik, focus = '', old = '') {
    const c = this.company(cik), settings = this.settings(), was = old ? this.exam(old) : null; if (was && (was.company.cik !== cik || was.status !== 'stopped')) throw new Error('That one can’t be carried on.');
    const id = was?.id ?? `${c.ticker.toLowerCase() || (c.own ? 'books' : 'co')}-${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}`, state = was ? { ...was, status: 'working', problem: undefined } : { id, company: { cik, name: c.name, ticker: c.ticker, ...(c.own && { own: true, unit: c.unit }) }, focus: cut(focus, 600), started: new Date().toISOString(), status: 'working', settings: { reader: settings.reader, materiality: settings.materiality, limit: settings.limit } }; let last = 0; state.notes = c.notes;
    const before = was?.spent?.usd ?? 0, tally = (t) => ({ usd: before + t.usd, by: t.by });
    const save = () => this.write(`exams/${id}.json`, state);
    this.begin('examination', cik, async (job) => {
      job.state = state; save();
      try {
        const x = new Examination({ ...(await this.tools()), sec: this.sec, settings, state, calls: this.calls(cik), rules: c.keeps, minds: this.minds(id), stop: () => job.stop, hear: () => job.words.splice(0), saved: () => { if (Date.now() - last > 1500) { last = Date.now(); state.spent = tally(x.till); save(); } } });
        try { await x.run({ focus: state.focus, past: c.rulings.slice(-20), resumed: !!was }); } finally { state.spent = tally(x.till); }
        state.status = 'done'; rmSync(join(this.root, 'minds', id), { recursive: true, force: true }); const now = this.company(cik); this.write(`companies/${cik}.json`, { ...now, news: [], seen: c.own ? undefined : ((await this.sec.company(cik)).filings[0]?.id ?? now.seen) }); save(); await this.fileInBox(state, x.box); if (job.words.length) { const left = job.words.splice(0).join('\n'); this.next = () => { try { this.talk(cik, left, true); } catch (e) { console.error(e.message); } }; }
      } catch (e) { state.status = 'stopped'; state.problem = e.message; throw e; } finally { save(); }
    }); return { id };
  }
  async fileInBox(state, box) {
    if (!box || !state.report) return; try { state.filed = []; for (const f of reportFiles(state, state.rulings)) state.filed.push(await box.file(state.company.name, f.name, f.data, f.type)); state.log?.push({ at: new Date().toISOString(), who: 'ottoline', kind: 'does', text: 'files the report and its evidence in Box' }); } catch (e) { state.box_problem = e.message; }
  }
  /** The owner rules on a finding. Rulings are remembered and read at the next examination of the same company. */
  async rule(id, finding, ruling, why = '', s = this.exam(id)) {
    const f = s.findings?.[finding]; if (!f || !s.report) throw new Error('There is no such finding.'); if (ruling && !RULINGS.includes(ruling)) throw new Error('Choose one of the four rulings.'); s.rulings ??= {};
    if (ruling) s.rulings[finding] = { ruling, why: cut(why, 400), at: new Date().toISOString() }; else delete s.rulings[finding]; this.write(`exams/${id}.json`, s);
    const c = this.company(s.company.cik); c.rulings = [...c.rulings.filter((r) => !(r.exam === id && r.finding === finding)), ...(ruling ? [{ exam: id, finding, title: f.title, ruling, why: cut(why, 400) }] : [])].slice(-60); this.write(`companies/${c.cik}.json`, c); return s.rulings;
  }
  async refile(id) { const s = this.exam(id), box = await this.cabinet(); if (!box) throw new Error('Box is not connected, or is switched off in Settings.'); delete s.box_problem; await this.fileInBox(s, box); this.write(`exams/${id}.json`, s); if (s.box_problem) throw new Error(s.box_problem); return s.filed; }

  /** Writes the plain version of a finished report that has none, such as when the money ran out on the last step. */
  explain(id) {
    const s = this.exam(id); if (s.status !== 'done' || !s.report) throw new Error('That report is not finished.');
    this.begin('plain words', s.company.cik, async (job) => { const x = new Examination({ ...(await this.tools()), sec: this.sec, settings: { ...this.settings(), limit: 1 }, state: s, stop: () => job.stop }); s.plain = await plainWords(s, { mind: x.mind, till: x.till, book: x.book, note: (k, t) => x.note('ottoline', k, t) }); s.spent.usd = (s.spent.usd ?? 0) + x.till.usd; x.note('ottoline', 'does', 'puts it in plain words'); this.write(`exams/${id}.json`, s); }); return { id };
  }
  /** Adds a line to the conversation kept with a company. */
  add(cik, who, text, more) { const now = this.company(cik); now.chat = [...now.chat, { who, text, at: new Date().toISOString(), ...more }].slice(-80); this.write(`companies/${cik}.json`, now); }
  /** The evidence that a text and what is laid under it rest on. */
  static proof(book, text, show = []) { const ids = [...(text.match(/\b[FSQB]\d+/g) ?? []), ...show.flatMap((x) => [...[x.beside?.rows, x.call?.sides?.pairs, x.call?.same].flatMap((l) => l ?? []).flatMap((r) => [r.left, r.right]), ...(x.what === 'because' ? [x.left, x.right] : []), ...(x.rule ? [x.rule.rule, x.rule.total, ...x.rule.figures] : [])])], all = new Set(), walk = (id) => { if (all.has(id) || !book[id]) return; all.add(id); for (const f of book[id].from ?? []) if (typeof f === 'string') walk(f); }; ids.forEach(walk); return Object.fromEntries([...all].map((id) => [id, book[id]])); }
  /** `kept`: words said during an examination that ended before she could read them. They are in the conversation already. */
  talk(cik, words, kept = false) {
    const c = this.company(cik), text = cut(words, 2000); if (!text) throw new Error('Say something first.');
    // While she examines this company, what the owner says goes to her there, and she reads it before her next step.
    if (this.job?.kind === 'examination' && this.job.cik === cik) { this.add(cik, 'owner', text, { during: this.job.state?.id }); this.job.words.push(text); return { heard: true }; }
    const latest = this.exams().find((e) => e.cik === cik && e.status === 'done') ?? this.exams().find((e) => e.cik === cik), s = latest ? this.exam(latest.id) : { company: { cik, name: c.name, ticker: c.ticker, ...(c.own && { own: true, unit: c.unit }) } }, chat = c.chat;
    const job = this.begin('talk', cik, async (job) => {
      if (!kept) this.add(cik, 'owner', text); job.steps = [];
      try {
        const all = this.settings(), x = new Examination({ ...(await this.tools()), sec: this.sec, settings: { ...all, run: all.limit, limit: 1.2 }, state: s, calls: this.calls(cik), rules: c.keeps, stop: () => job.stop, saved: () => { const l = s.log.at(-1); if (l && l.kind !== 'snag') job.steps = [...job.steps, { who: l.who, text: l.text }].slice(-6); } }), before = s.log.length;
        const r = await x.talk(text, { chat, desk: {
          notes: c.notes, rulings: RULINGS, check: (name) => this.glance(name), change: (i) => this.change(i, cik), rule: async ({ finding, ruling, why }) => { await this.rule(latest.id, finding, ruling, why, s); return 'Written down.'; },
          remember: (fact) => { const now = this.company(cik); now.notes = [...(now.notes ?? []), cut(fact, 300)].slice(-20); this.write(`companies/${cik}.json`, now); return 'Noted.'; },
          keepRule: (r) => { const now = this.company(cik), k = (x) => [x.file, x.words, x.breaks, x.per, x.party, x.contains, x.column, x.columns].join('|'), { rule, ...spec } = r; now.keeps = [...(now.keeps ?? []).filter((x) => k(x) !== k(spec)), spec].slice(-12); this.write(`companies/${cik}.json`, now); },
          forgetRule: (n) => { const now = this.company(cik); if (!now.keeps?.[n - 1]) throw new Error('There is no rule with that number.'); now.keeps.splice(n - 1, 1); this.write(`companies/${cik}.json`, now); return 'I no longer test it.'; },
          correct: ({ finding, outcome, why }) => { const f = s.findings[finding]; f.after = { outcome, why, at: new Date().toISOString() }; if (outcome === 'withdrawn') { s.report.keep = s.report.keep.filter((k) => k.finding !== finding); s.report.set_aside.push({ finding, why }); } const now = this.company(cik); now.notes = [...(now.notes ?? []), cut(`“${f.title}” was looked at again and ${outcome === 'stands' ? 'still stands' : `was ${outcome}`}: ${why.replace(/\s?\[[^\]]*\]/g, '')}`, 300)].slice(-20); this.write(`companies/${cik}.json`, now); return 'Recorded.'; },
        } });
        s.log.length = before; if (latest) this.write(`exams/${latest.id}.json`, s); this.add(cik, 'ottoline', r.text, { book: Studio.proof(s.book, r.text, r.show), ...(r.show.length && { show: r.show }), ...(r.ask.length && { ask: r.ask[0] }) });
      } catch (e) { this.add(cik, 'ottoline', `I could not answer that. ${e.message}`, { failed: true }); }
    }); return { started: job.started };
  }
  /** Listens to one recording: the newest the company offers, an address the owner gives, or a file in their Box. Code does all of it. */
  hear(cik, { words = 'Listen to their latest call', url, file } = {}) {
    const c = this.company(cik), latest = this.exams().find((e) => e.cik === cik && e.status === 'done'), s = latest ? this.exam(latest.id) : { company: { cik, name: c.name, ticker: c.ticker, ...(c.own && { own: true, unit: c.unit }) } }; if (!this.hears) throw new Error('Listening needs the Deepgram connector. Connect it to this Sprite on Fly.io.');
    const job = this.begin('talk', cik, async (job) => {
      this.add(cik, 'owner', cut(words, 400)); job.steps = [];
      try {
        const { ear, web } = await this.ears(), x = new Examination({ ear, web, box: file ? await this.cabinet() : null, sec: this.sec, settings: this.settings(), state: s, calls: this.calls(cik), saved: () => { const l = s.log.at(-1); if (l) job.steps = [...job.steps, { who: l.who, text: l.text }].slice(-6); } }), before = s.log.length; let page;
        if (!url && !file) { x.note('ottoline', 'does', 'looks for a recording the company offers of its own call'); const r = await ear.find(c); ({ url, page } = r.recordings[0] ?? {}); if (!url) { s.log.length = before; return this.add(cik, 'ottoline', `I found no recording on ${c.name}’s own site that anyone may open. Many companies keep theirs behind a form, and I don’t go round that. If you have one you may use, give it to me with the + button, or send me its address.`); } }
        const { call, test } = await x.bench.hear({ url, page, file }), mins = Math.round(call.length / 60) || 1, cost = call.again ? 'I had heard it already, so it cost nothing.' : `It cost $${call.usd.toFixed(2)}.`; s.log.length = before;
        if (test) { s.tests = [...(s.tests ?? []).filter((t) => t.test !== test.test), test]; if (latest) this.write(`exams/${latest.id}.json`, s); this.quick?.delete(cik); }
        const show = test?.sides ? [{ what: 'call', call: test }] : [], text = test ? `I listened to the ${call.title}, ${mins} minutes. ${test.detail ?? test.why} ${cost}` : `I listened to ${call.file?.name ?? call.title}, ${mins} minutes. Ask me what was said about anything, or have me hold it against your papers and payments. ${cost}`; this.add(cik, 'ottoline', text, { book: Studio.proof(x.book.entries, text, show), ...(show.length && { show }) });
      } catch (e) { this.add(cik, 'ottoline', e.message, { failed: true }); }
    }); return { started: job.started };
  }
  /** What was said about one subject on the call she heard last. No AI, so visitors may ask as well. */
  said(cik, subject, owner = true) {
    if (!/^(\d{10}|own\d{6,16})$/.test(cik ?? '') || (!owner && /^own/.test(cik) && !this.company(cik).open)) throw new Error('Which company?'); const call = this.calls(cik, owner)[0]; if (!call) return { none: true };
    const book = new Book(), asked = cut(subject, 60), r = saidAbout(call, asked, book), n = r.rows.length, where = `the ${call.file ? 'recording' : call.title}`; return { text: !r.found ? `Nobody says “${asked}” in ${where}. I looked through all ${Math.round(call.length / 60) || 1} minutes.` : !n ? `It comes up, but I did not hear it clearly enough to quote. Listen to ${where} yourself.` : r.found > n ? `It comes up in ${r.found} sentences of ${where}. These ${n} say the most.` : n === 1 ? `It comes up once in ${where}.` : `It comes up in ${n} sentences of ${where}.`, show: n ? [{ what: 'said', about: asked, rows: r.rows }] : [], book: book.entries };
  }
  /** The owner’s own recording, for playing a moment of it. Public ones play from the company’s site. */
  async sound(id) { const c = Ear.load(join(this.root, 'calls'), id); if (!c?.file) throw new Error('There is no such recording.'); return (await (await this.cabinet()).open(this.company(c.cik).name, c.file.id)).data; }
  /** Settings changed by asking for it. */
  change(i, cik) {
    const v = this.settings(), team = { ...v.team }; for (const [ks, on] of [[i.switch_on, true], [i.switch_off, false]]) for (const k of ks ?? []) team[k] = { ...team[k], on }; if (i.instruct?.specialist) { if (!crewOf(v)[i.instruct.specialist]) throw new Error(`There is no specialist ${i.instruct.specialist}.`); team[i.instruct.specialist] = { ...team[i.instruct.specialist], extra: i.instruct.extra ?? '' }; }
    const rules = [...v.rules.filter((r) => r !== i.drop_rule), ...(i.add_rule ? [i.add_rule] : [])]; if (i.show_visitors !== undefined) this.show(cik, i.show_visitors);
    this.save({ ...(i.reader && { reader: i.reader }), ...(i.materiality !== undefined && { materiality: i.materiality }), ...(i.quarters && { quarters: i.quarters }), ...(i.sisters && { sisters: i.sisters }), ...(i.read_calls !== undefined && { web: i.read_calls }), ...(i.use_box !== undefined && { box: i.use_box }), ...(i.new_specialist && { own: [...(v.own ?? []), i.new_specialist] }), team, rules }); return 'Changed. It counts from the next examination.';
  }
  /** What the quick checks say about a company, in a few lines. */
  async glance(name, owner = true) { const e = await this.easel(name, owner), odd = e.tests.filter((t) => t.result === 'stands out' && t.sides); return { cik: e.company.cik, name: e.company.name, ticker: e.company.ticker, ran: e.tests.filter((t) => t.result !== 'could not run').length, odd: odd.map((t) => `${t.sides.first} ${t.sides.second}`) }; }
  /** A company beside a rival, or beside itself a year ago. No AI. */
  async beside(who, rival, owner, from) {
    this.pairs ??= new Map(); const key = `${who}|${String(rival ?? '').toUpperCase()}`, old = this.pairs.get(key); if (old && Date.now() - old.at < 6 * 36e5) return old.x; if (!owner) this.count(from);
    const book = new Book(), bench = new Bench({ sec: this.sec, subject: { cik: who }, book }), r = beside(await bench.who(), rival ? await bench.who(rival) : null, book), x = { what: 'beside', beside: r, book: Studio.proof(book.entries, '', [{ beside: r }]) }; this.pairs.set(key, { at: Date.now(), x }); if (this.pairs.size > 60) this.pairs.delete(this.pairs.keys().next().value); return x;
  }
  async rivals(cik) { const c = await this.sec.company(cik); return rivalsOf(c.sic, c.ticker); }
  /** Puts a file from the owner into the company's case folder in Box, where she and only she reads it. */
  async give(cik, name, data) { const box = await this.cabinet(); if (!box) throw new Error('Box is not connected, or is switched off in Settings.'); if (!/\.(xlsx|csv|tsv|pdf|docx|txt|md|json|html?|mp3|m4a|wav)$/i.test(name)) throw new Error('I can read spreadsheets, PDFs, Word files and text, and listen to MP3, M4A and WAV.'); const f = await box.give(this.company(cik).name, name, data); this.quick?.delete(cik); return { id: f.id, name: f.name, url: f.url }; }
  /** What visitors' questions have cost today, and whether there is room for another. Nothing, unless the owner sets an amount. */
  guestsLeft() { const day = new Date().toISOString().slice(0, 10), g = this.read('guests.json') ?? { days: {} }; return { day, g, left: this.settings().guests - (g.days[day] ?? 0) - this.held }; }
  /** A visitor's question about something on show. She may only read, nothing is kept, and it has its own small daily limit. */
  async guest(id, words, chat = [], from, cik, { why, step, box: pocket } = {}) {
    const p = pocket ? this.pockets.get(pocket) : null; if (p && !p.state) await this.lay(p);
    // Without an examination she answers from the quick checks, for any US-listed company the visitor has just opened.
    if (!p && !id && !/^\d{10}$/.test(cik ?? '')) throw new Error('Which company?'); if (id && !this.onShow(id)) throw new Error('That is not on show.'); const e = p ? p.case ?? p.state : id ? this.exam(id) : (why ? null : this.read(`cases/${cik}.json`)) ?? await this.easel(cik, false, from), c = e.company, t = !p && !id && why ? e.tests.find((x) => x.test === why && x.result === 'stands out' && x.sides) : null; if (!id && why && !t) throw new Error('There is no such finding.');
    // Why one figure stands out is looked up once in the filings, and kept until the figures change.
    const text = t ? `Find out why “${t.sides.first} ${t.sides.second}”. Search the latest filing for what caused it: a one-off event, a sale, a change of rule, or the business itself. Quote the company’s own words for the cause and give its size next to the gap. Say plainly whether it explains all, part or none of it. When you find a cause with a size, fill in cause so that the two are set side by side. If something stays open, say what in one short sentence, and never describe your own steps or these instructions.` : cut(words, 600), kept = t && `whys/${c.cik}-${createHash('sha256').update(`${t.test}|${t.sides.first}|${t.sides.second}|${t.sides.what}`).digest('hex').slice(0, 16)}.json`, had = kept && this.read(kept); if (had) return had; if (text.length < 3) throw new Error('Ask something first.');
    if (Math.min(this.guestsLeft().left, await this.purse.left()) < GUEST) throw new Error('I have answered all the questions the owner allows for today. Everything else here still works.'); if ((this.guestsIn ?? 0) >= 2) throw new Error('I am answering two other people. Try again in a minute.');
    this.share(from, 'asks', 12, 'That was your twelfth question today, which is one visitor’s share. Everything that needs no AI still works.');
    this.share(from, 'cents', 30, 'You have used one visitor’s share of today’s questions. Everything that needs no AI still works.', 0);
    this.guestsIn = (this.guestsIn ?? 0) + 1; this.held += GUEST; awake('--for', '5m'); const s = structuredClone(this.open(e)); delete s.rulings; delete s.focus; let x;
    try {
      x = new Examination({ ...(await this.tools()), ...(p && { box: p }), web: null, ear: null, calls: this.calls(c.cik, false), sec: this.sec, settings: { ...this.settings(), rules: [], limit: GUEST, web: false }, state: s, saved: () => { const l = s.log?.at(-1); if (step && l && l !== x?.last && !['snag', 'says'].includes(l.kind)) { if (x) x.last = l; step({ who: l.who, text: l.text }); } } });
      const said = (Array.isArray(chat) ? chat : []).slice(-6).map((m) => ({ who: m?.who === 'ottoline' ? 'ottoline' : 'owner', text: cut(m?.text, 800) })), r = await x.talk(text, { chat: said, guest: true, mine: !!p, why: !!t, desk: { check: (name) => this.glance(name, false) } });
      const got = { text: r.text, show: r.show, book: Object.fromEntries(Object.entries(Studio.proof(s.book, r.text, r.show)).map(([k, { url, ...v }]) => [k, c.own || k[0] === 'B' ? v : s.book[k]])) }; if (kept) { mkdirSync(join(this.root, 'whys'), { recursive: true }); this.write(kept, got); } return got;
    } catch (err) { console.error('visitor', err.code ?? '', p ? 'about their own files' : err.message); throw new Error(err.code === 'money' ? 'That question needs more work than a visitor’s question may cost. Try a narrower one.' : 'I could not answer that one with evidence. Try asking it another way.'); }
    finally { this.guestsIn--; this.held -= GUEST; const { day, g } = this.guestsLeft(), usd = x?.till.usd ?? 0; this.share(from, 'cents', Infinity, '', usd * 100); this.write('guests.json', { days: { ...g.days, [day]: (g.days[day] ?? 0) + usd } }); this.rest(); }
  }
  /** One round of learning, when the owner asks for it. The marking runs beside the studio, so that nobody waits for it. With `ideas`, Claude reads what she missed and proposes checks, which costs up to 60 cents. */
  learn(ideas = false) {
    if (this.learning?.on) throw new Error('I am learning already. It takes about a minute.'); const run = (...a) => new Promise((ok, no) => execFile(process.execPath, [fileURLToPath(new URL('../scripts/learn.js', import.meta.url)), ...a], { timeout: 300_000, maxBuffer: 4e6 }, (e) => (e ? no(e) : ok()))), at = (f) => join(this.root, f), was = method.now; this.learning = { on: true, doing: 'I am marking myself on cases with a known ending.' }; awake('--for', '10m');
    this.learning.done = (async () => {
      this.write('learn-from.json', was); let more = [];
      if (ideas) { await run('--from', at('learn-from.json'), '--misses', at('learn-misses.txt')); this.learning.doing = 'I am looking for what the cases I missed have in common.'; const t = await this.tools(); more = await propose({ mind: t.mind, till: new Till(0.6), misses: readFileSync(at('learn-misses.txt'), 'utf8'), method: was }); }
      this.write('learn-ideas.json', more); this.learning.doing = 'I am trying each idea on cases I have not seen.'; await run('--from', at('learn-from.json'), '--ideas', at('learn-ideas.json'), '--keep', at('learn-new.json'));
      if (method.now !== was) throw new Error('My method changed while I was learning, so I left it as it is.'); const next = this.read('learn-new.json'), told = next.rounds.at(-1);
      // A round that kept nothing is written down too, and changes nothing else.
      method.now = told.kept || told.first ? next : { ...was, rounds: next.rounds }; this.write('method.json', method.now); this.renew(); this.learning = null;
    })().catch((e) => { console.error('learning', e.message.slice(0, 300)); this.learning = { on: false, problem: e.code === 'money' ? e.message : 'That round did not finish, so nothing changed.' }; }).finally(() => { for (const f of ['learn-from.json', 'learn-ideas.json', 'learn-new.json', 'learn-misses.txt']) rmSync(at(f), { force: true }); this.rest(); }); return this.learned(true);
  }
  /** Takes the last change back. The record keeps the round and says that it was undone. */
  unlearn() { const m = method.now, last = m.last; if (!last) throw new Error('There is nothing to take back.'); method.now = { ...last, rounds: (m.rounds ?? []).map((r, i, all) => (i === all.findLastIndex((x) => !x.undone && (x.kept || x.first)) ? { ...r, undone: new Date().toISOString() } : r)) }; this.write('method.json', { ...method.now, version: Math.max(method.now.version, START.version) }); method.now = this.read('method.json'); this.renew(); return this.learned(true); }
  /** Answers that were worked out with the old method are worked out again. */
  renew() { this.quick?.clear(); this.answers?.clear(); }
  /** What she has learned, as anyone may read it. */
  learned(owner) { const m = method.now; return { version: m.version, checks: m.checks.map(({ name, asks, by }) => ({ name, asks, by })), rounds: [...(m.rounds ?? [])].reverse(), told: Object.entries(m.counts ?? {}).filter(([, c]) => c.bad[1] >= 20).map(([name, c]) => ({ name, ...c, weight: m.weights[name] ?? 0 })).sort((a, b) => b.weight - a.weight), ...(owner && { undo: !!m.last, now: this.learning ?? null }) }; }
  stop() { if (this.job) this.job.stop = true; }

  save(v) {
    const s = this.settings(), n = { ...s }; if (v.reader in READERS) n.reader = v.reader; if ('materiality' in v) n.materiality = num(v.materiality, 0, 20, s.materiality); if ('quarters' in v) n.quarters = Math.round(num(v.quarters, 4, 12, s.quarters)); if ('limit' in v) n.limit = num(v.limit, 0.5, 20, s.limit); if ('daily' in v) n.daily = num(v.daily, 0, 100, s.daily); if ('guests' in v) n.guests = num(v.guests, 0, 10, s.guests); if ('listen' in v) n.listen = num(v.listen, 0, 50, s.listen); if ('allowance' in v) n.allowance = num(v.allowance, 0, 100, s.allowance);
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
  /** Lets the Sprite sleep once nobody is at work. */
  rest() { if (!this.job && !this.guestsIn && !this.running.size) awake('--release'); }

  /** A visitor's own file. It goes into a pocket in memory, where code tests it at once. Nothing is written down. */
  async pocket(id, name, data) { const p = id ? this.pockets.get(id) : this.pockets.make(); if (p.busy) throw new Error('My agents are reading these files. Add another when they are done.'); try { p.add(name, data); } catch (e) { if (!p.files.size) this.pockets.forget(p.id); throw e; } p.case = null; this.lately.delete(p.id); return this.lay(p); }
  async lay(p) { const x = new Examination({ sec: this.sec, box: p, settings: this.settings(), state: { company: { cik: p.id, name: 'Your files', own: true, dropped: true, unit: p.unit } } }); await x.books(await p.caseFiles()); p.state = x.state; return this.open(p.state); }
  forget(id) { this.running.get(id)?.halt?.(); this.lately.delete(id); return { gone: this.pockets.forget(id) }; }

  /** The books visitors may try her on when they have no files at hand: real papers, from the owner's Box, that the owner has opened. */
  sample() { return this.companies().find((c) => c.own && c.open); }
  /** What an investigation is kept under: a company, a visitor's pocket or the books on show. */
  whose({ cik, box, sample }) {
    if (box) { const p = this.pockets.get(box); return { id: p.id, p, company: p.state.company, had: p.case }; }
    const own = sample ? this.sample() : /^own\d{6,16}$/.test(cik ?? '') ? this.company(cik) : null; if (sample && !own) throw new Error('There are no real papers to try just now.'); if (own) { if (!own.open) throw new Error('That is not on show.'); return { id: own.cik, own, company: { cik: own.cik, name: own.name, called: own.called, ticker: '', own: true, unit: own.unit }, had: this.read(`cases/${own.cik}.json`) }; }
    if (!/^\d{10}$/.test(cik ?? '')) throw new Error('Which company?'); return { id: cik, had: this.read(`cases/${cik}.json`) };
  }
  /** Starts an investigation, or gives the one already made. `again` looks once more when a new report has been filed since. */
  async investigate(what, from, owner) {
    const { id, p, own, had, ...w } = this.whose(what), on = this.running.get(id); if (on) return this.caseView(on);
    const newer = had?.basis ? (await this.sec.company(id).catch(() => null))?.filings.find((f) => /^10-[KQ]/.test(f.form))?.id : null, stale = !!newer && newer !== had.basis; if (had && !(what.again && stale)) return { ...this.caseView(had), stale };
    if (p && !(p.state.ledger || p.state.papers.length)) throw new Error('Give me a file first.'); const company = w.company ?? (await this.easel(id, false, owner ? '' : from)).company, rivals = own || p ? [] : await this.rivals(id).catch(() => []);
    if (Math.min(owner ? Infinity : this.guestsLeft().left, await this.purse.left()) < CASE) throw new Error('My agents have used up what they may spend today. The cases I have already worked are open, and so is everything that needs no AI.'); if (this.running.size >= 2) throw new Error('My agents are on two other cases. Try again in a minute or two.');
    if (this.running.get(id)) return this.caseView(this.running.get(id)); if (!owner) this.share(from, 'cases', 3, 'That is three investigations today, which is one visitor’s share. The cases I have already worked stay open.');
    const state = { id, company, started: new Date().toISOString(), status: 'working', log: [], leads: [] }; let stop = false, job; Object.defineProperty(state, 'halt', { value: () => { stop = true; }, enumerable: false }); this.running.set(id, state); if (p) p.busy = true; this.held += CASE; awake('--for', '15m');
    this.work = (async () => {
      try {
        const t = await this.tools(); job = new Case({ mind: t.mind, box: p ?? (own ? t.box : null), sec: this.sec, calls: own || p ? [] : this.calls(id, false), settings: { ...this.settings(), limit: CASE, quarters: 12, rules: [], team: {}, sisters: [] }, state, rivals, before: had, stop: () => stop }); await job.run();
        if (p) p.case = state; else { this.write(`cases/${id}.json`, state); if (t.box) try { for (const f of caseFiles(this.open(state))) (state.boxed ??= []).push((await t.box.file(company.name, f.name, f.data, f.type)).name); this.write(`cases/${id}.json`, state); } catch (e) { console.error('case, Box', e.status ?? '', e.message.slice(0, 120)); } }
      } catch (e) { console.error('case', e.code ?? '', p ? 'on a visitor’s own files' : e.message); state.status = 'stopped'; state.problem = e.code === 'money' ? 'My agents reached what one case may cost before they could finish.' : /^(?:My agents|I |There is nothing)/.test(e.message) ? e.message : 'Something went wrong on the way. Try it once more.'; }
      finally { this.held -= CASE; this.running.delete(id); if (p) p.busy = false; const usd = job?.x.till.usd ?? 0; if (!owner) { const { day, g } = this.guestsLeft(); this.write('guests.json', { days: { ...g.days, [day]: (g.days[day] ?? 0) + usd } }); } if (state.status !== 'done') { this.lately.set(id, state); if (this.lately.size > 20) this.lately.delete(this.lately.keys().next().value); } else this.lately.delete(id); this.rest(); }
    })(); return this.caseView(state);
  }
  caseOf(id, from = 0) { const on = this.running.get(id); if (on) return this.caseView(on, from); const { had } = this.whose(/^\d{10}$|^own/.test(id ?? '') ? { cik: id } : { box: id }), s = had ?? this.lately.get(id); if (!s) throw new Error('There is no such case.'); return this.caseView(s, from); }
  /** A case as anyone may see it: her steps, but not what they cost, nor a step that a check refused. */
  caseView(s, from = 0) { const { basis, findings, team, log, ...rest } = this.open(s); return { ...rest, log: log.slice(from).filter((l) => ['does', 'sends', 'proof'].includes(l.kind)), logged: log.length, refused: log.filter((l) => l.kind === 'snag').length }; }
  /** The cases she has worked, one line each. */
  worked() { return readdirSync(join(this.root, 'cases')).filter((f) => f.endsWith('.json')).map((f) => { const k = `cases/${f}`, at = statSync(join(this.root, k)).mtimeMs, old = this.index?.get(k); if (old?.at === at) return old.line; const c = this.read(k), line = { id: c.id, own: !!c.company.own, name: c.company.called ?? c.company.name, ticker: c.company.ticker, at: c.at, first: c.close.first, second: c.close.second }; (this.index ??= new Map()).set(k, { at, line }); return line; }).filter((c) => !c.own || this.read(`companies/${c.id}.json`)?.open).sort((a, b) => (a.at < b.at ? 1 : -1)); }
  /** A report or a case as a file to take away. */
  download({ exam, of, kind }, owner) {
    let files; if (exam) { const e = this.exam(exam); if (!owner && !this.onShow(e.id)) throw new Error('That is not on show.'); if (!e.report) throw new Error('That report is not finished.'); files = reportFiles(owner ? e : this.open(e), owner ? e.rulings : {}); }
    else { const { had } = this.whose(/^\d{10}$|^own/.test(of ?? '') ? { cik: of } : { box: of }); if (!had) throw new Error('That case is not finished.'); files = caseFiles(this.open(had)); }
    return files[kind === 'csv' ? 1 : 0];
  }
  onShow(id, cik = this.exam(id).company.cik) { return !!this.company(cik).open && this.exams().find((e) => e.cik === cik && e.status === 'done')?.id === id; }
  async view(owner) {
    const s = this.settings(), all = this.companies().filter((c) => owner || c.open), cik = new Set(all.map((c) => c.cik)), shown = this.exams().filter((e) => cik.has(e.cik) && (owner || this.onShow(e.id, e.cik))), j = this.job && cik.has(this.job.cik) ? { kind: this.job.kind, cik: this.job.cik, id: this.job.state?.id, started: this.job.started, steps: owner ? this.job.steps : undefined } : null;
    const lead = (c) => shown.find((e) => e.cik === c.cik)?.started ?? ''; if (!owner) all.sort((a, b) => (lead(a) < lead(b) ? 1 : -1)); // A visitor first sees the newest finished examination.
    return { owner, companies: all.map(({ chat, rulings, seen, notes, keeps, ...c }) => ({ ...c, ...(owner ? { chat, notes, keeps, rulings: rulings.length } : { chat: [], news: [] }) })), exams: owner ? shown : shown.map(({ focus, problem, ...e }) => e), job: j, crew: Object.fromEntries(Object.entries(crewOf(s)).map(([k, m]) => [k, { name: m.name, does: m.does, own: m.own, needs: m.needs, private: m.private, ...(owner && m.own ? { brief: m.brief } : {}) }])), readers: Object.keys(READERS), toolsets: Object.keys(TOOLSETS), rulings: RULINGS, answers: Math.min(this.guestsLeft().left, await this.purse.left()) >= GUEST, investigates: Math.min(owner ? 99 : this.guestsLeft().left, await this.purse.left()) >= CASE, cases: this.worked(), sample: !!this.sample(), hears: owner && this.hears, ...(owner ? { settings: { ...s, contact: !!this.read('contact.json')?.email }, spent: await this.purse.read(), left: await this.purse.left(), porter: this.read('porter.json') } : {}) };
  }
}
