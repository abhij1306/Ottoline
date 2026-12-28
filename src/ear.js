// Ottoline's ear. She finds the recording a company itself offers of its earnings call, has Deepgram turn it into words through
// the Sprite's connector, and keeps the result, so that no call is paid for twice. A company that says its calls may not be
// transcribed is left alone. Every word keeps its moment in the recording and how clearly it was heard.
import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Dollars a minute, with the names of the company given as hints. */
const RATE = 0.0056, OPENING = 240, LONGEST = 150;
const SOUND = /\.(?:mp3|m4a|wav|aac|ogg|flac)(?:$|\?)/i, AGENT = 'Mozilla/5.0 (compatible; Ottoline/1.0)';
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const idOf = (where) => createHash('sha1').update(where).digest('hex').slice(0, 14);

/** Only public addresses, so that a link can’t be used to reach the machine itself. */
async function open(url, init = {}, get = fetch) {
  for (let i = 0; i < 4; i++) {
    const u = new URL(url); if (u.protocol !== 'https:' || u.port) throw new Error('Give the full address of the recording, starting with https.');
    if (get === fetch && !process.env.HTTPS_PROXY) for (const { address: a } of await lookup(u.hostname, { all: true })) if (/^(?:0|10|127|169\.254|192\.168|172\.(?:1[6-9]|2\d|3[01])|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\.|^(?:::1?$|::ffff:|f[cd]|fe80)/i.test(a)) throw new Error('That address is not on the public internet.');
    const r = await get(u, { ...init, redirect: 'manual', headers: { 'user-agent': AGENT, ...init.headers }, signal: AbortSignal.timeout(40_000) }); if (r.status < 300 || r.status > 399) return r; url = new URL(r.headers.get('location'), u).href;
  } throw new Error('That address keeps sending me elsewhere.');
}

/** Kilobits a second, read from the first frame of an MP3, and where the sound begins. */
export function mp3(b) {
  let i = b.length > 10 && b.toString('latin1', 0, 3) === 'ID3' ? 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | (b[9] & 127)) : 0; const from = i;
  for (const end = Math.min(b.length - 4, i + 8000); i < end; i++) if (b[i] === 255 && (b[i + 1] & 0xe6) === 0xe2) { const v1 = (b[i + 1] & 0x18) === 0x18, k = (v1 ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320] : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160])[b[i + 2] >> 4]; if (k) return { kbps: k, from }; }
  return null;
}

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'], FIRSTS = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'];
/** Puts small numbers and years back the way people say and write them. */
export function tidy(words) {
  const out = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i], next = words[i + 1], t = w.punctuated_word ?? w.word, before = out.at(-1)?.t ?? ''; let text = t, end = w.end, sure = w.confidence;
    if (/^20$/.test(t) && /^[1-4]\d\D*$/.test(next?.punctuated_word ?? '') && next.speaker === w.speaker) { text = `20${next.punctuated_word}`; end = next.end; sure = Math.min(sure, next.confidence); i++; }
    else { const m = /^([1-9])(st|nd|rd|th)?([.,?]*)$/.exec(t); if (m && !/^(?:star|press|q|form|item|phase|level|tier|series|page|slide|section|\$)$/i.test(before)) { const x = (m[2] ? FIRSTS : ONES)[m[1]]; text = (!before || /[.?!]$/.test(before) ? x[0].toUpperCase() + x.slice(1) : x) + m[3]; } }
    out.push({ t: text, s: +w.start.toFixed(2), e: +end.toFixed(2), c: +sure.toFixed(2), who: w.speaker ?? 0 });
  }
  return out;
}
/** Cuts the call into numbered pieces, each by one speaker and short enough to read. */
export function cutTurns(words) {
  const out = []; let now = null, size = 0;
  for (const w of words) { const full = now && /[.?!]$/.test(now.words.at(-1)[0]) && size > 420; if (!now || now.who !== w.who || full) { now = { n: out.length + 1, who: w.who, words: [] }; out.push(now); size = 0; } now.words.push([w.t, w.s, w.e, w.c]); size += w.t.length + 1; }
  return out;
}
export const textOf = (t) => t.words.map((w) => w[0]).join(' ');
const ROLES = [[/\bC\.?E\.?O\b|chief executive/i, 'the chief executive'], [/\bC\.?F\.?O\b|chief financial|finance director/i, 'the finance chief'], [/investor relations/i, 'the head of investor relations'], [/chief operating|\bC\.?O\.?O\b/i, 'the operating chief'], [/chair(?:man|woman|person)?\b/i, 'the chair'], [/president/i, 'the president'], [/analyst/i, 'an analyst']];
const roleIn = (s) => ROLES.find(([re]) => re.test(s))?.[1];
/** Says who speaks by the part they have on the call. A recording gets names wrong too often to print one. */
export function whoSpeaks(turns) {
  const role = {}, met = {}, first = (who) => turns.find((t) => t.who === who), all = turns.slice(0, 14).map(textOf).join(' ');
  for (const m of all.matchAll(/\b([A-Z][a-z'’-]+) ([A-Z][a-z'’-]+),? (?:who is |our |the |and )?((?:[\w-]+ ){0,3}(?:officer|CEO|CFO|COO|president|relations|chairman|chair)[^.,]{0,30})/g)) met[m[1]] ??= roleIn(m[3]); for (const m of all.matchAll(/\b(?:our|the) ((?:chief [\w ]{4,22}officer|C[EFO]O|president|finance director)[^.,]{0,20}),? ([A-Z][a-z'’-]+)/g)) met[m[2]] = roleIn(m[1]) ?? met[m[2]];
  for (const who of new Set(turns.map((t) => t.who))) {
    const at = turns.indexOf(first(who)), mine = turns.filter((t) => t.who === who).slice(0, 3).map(textOf).join(' '), self = /\b(?:I['’]m|I am|my name is|this is) ([A-Z][\w'’-]+)[^.]{0,70}/.exec(mine), hand = at > 0 && /\b(?:turn|hand|pass|over)\b[^.]{0,60}\bto ([A-Z][\w'’-]+)/.exec(textOf(turns[at - 1]).slice(-400));
    if (/listen[- ]only|press star|star (?:one|1)\b|your conference operator|question[- ]and[- ]answer session/i.test(mine) && (at < 2 || /operator|star/i.test(mine))) role[who] = 'the operator'; else role[who] = (self && (roleIn(self[0]) ?? met[self[1]])) ?? (hand && met[hand[1]]) ?? (/\bmy question|thanks for taking|congrat/i.test(mine) ? 'an analyst' : 'a speaker');
  }
  return role;
}
/** Words that keep others from writing down what is said, such as “may not be transcribed without our consent”. */
export function forbids(text) {
  return text.split(/(?<=[.?!])\s+/).find((s) => /\b(?:transcrib|re-?produc|re-?broadcast|re-?transmi|re-?distribut|record(?:ed|ing)\b)/i.test(s) && /\b(?:can(?:no|['’])t|can ?not|may not|must not|not be|prohibited|forbidden|not permitted|without (?:[\w']+ ){0,4}(?:consent|permission|authori[sz]ation))/i.test(s)) ?? null;
}
/** Links to sound on a page, each with the words that stand before it. */
export function soundsOn(html, page) {
  const out = new Map(), plain = (s) => s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&[#\w]+;/g, ' ').replace(/\s+/g, ' ').trim();
  for (const m of html.matchAll(/(?:href|src)\s*=\s*["']([^"']+)["']/gi)) { const raw = m[1].replace(/&amp;/g, '&'); if (!SOUND.test(raw)) continue; let u; try { u = new URL(raw, page); } catch { continue; } if (u.protocol !== 'https:') continue; u.hash = ''; u.searchParams.delete('hsLang'); if (out.has(u.href)) continue; const file = decodeURIComponent(u.pathname.split('/').slice(-2).join(' / ')); out.set(u.href, { url: u.href, page, label: `${plain(html.slice(Math.max(0, m.index - 900), m.index).replace(/^[^>]*>/, '')).slice(-90)} ${plain(html.slice(m.index, m.index + 200).replace(/^[^>]*>/, '')).slice(0, 60)}`.trim(), file }); }
  return [...out.values()];
}

export class Ear {
  constructor({ base, dir, web, limit = () => 3, get = fetch }) { Object.assign(this, { base, dir, web, limit, get }); mkdirSync(dir, { recursive: true }); }
  spent() { const f = join(this.dir, 'spent.json'); return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')).usd : 0; }
  paid(seconds) { const usd = (seconds / 60) * RATE; writeFileSync(join(this.dir, 'spent.json'), JSON.stringify({ usd: this.spent() + usd })); return usd; }
  static load(dir, id) { const f = join(dir, `${id}.json`); return /^[0-9a-f]{14}$/.test(id) && existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null; }
  /** The calls already heard for one company, newest first. */
  static of(dir, cik) { return existsSync(dir) ? readdirSync(dir).filter((f) => /^[0-9a-f]{14}\.json$/.test(f)).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8'))).filter((c) => c.cik === cik && c.turns).sort((a, b) => (`${a.date}` < `${b.date}` ? 1 : -1)) : []; }

  /** Recordings that the company offers on its own site for anyone to open. Pages that ask for a name first are left alone. */
  async find({ name, ticker = '' }) {
    if (!this.web) throw new Error('Looking for recordings needs the web search, which is switched off or not connected. Give me the address of a recording instead.');
    const words = name.toLowerCase().replace(/\b(?:inc|corp|corporation|company|co|ltd|plc|holdings?|group|the|international|technologies|systems)\b/g, ' ').match(/[a-z0-9]{4,}/g) ?? [], mine = (u) => { const host = new URL(u).hostname.replace(/^www\./, ''); return words.some((w) => host.includes(w)) || (ticker.length > 2 && host.split(/[.-]/).includes(ticker.toLowerCase())); };
    const { results = [] } = await this.web.ask('search', { query: `${name} investor relations page with audio recordings of its quarterly earnings calls`, numResults: 10 }), pages = [...new Set(results.map((r) => r.url).filter((u) => /^https:/.test(u) && !/\.pdf($|\?)/i.test(u) && mine(u)))].slice(0, 5);
    const found = new Map(); await Promise.all(pages.map(async (p) => { try { const r = await open(p, {}, this.get); if (r.ok && /html/.test(r.headers.get('content-type') ?? '')) for (const s of soundsOn((await r.text()).slice(0, 3e6), p)) found.set(s.url, found.get(s.url) ?? s); } catch { /* A page that does not open is passed over. */ } }));
    const list = [...found.values()].slice(0, 24); await Promise.all(list.map(async (s) => { try { const r = await open(s.url, { method: 'HEAD' }, this.get); if (r.ok) s.put_up = new Date(r.headers.get('last-modified') ?? 0).toISOString().slice(0, 10); } catch { /* Its date stays unknown. */ } }));
    return { looked_at: pages, recordings: list.sort((a, b) => ((a.put_up ?? '') < (b.put_up ?? '') ? 1 : -1)).slice(0, 12) };
  }
  async words(body, type, hints, seconds) {
    const q = new URLSearchParams({ model: 'nova-3', smart_format: 'true', numerals: 'true', diarize: 'true', language: 'en' }); for (const k of hints) q.append('keyterm', k);
    const r = await this.get(`${this.base}/v1/listen?${q}`, { method: 'POST', headers: { 'content-type': type }, body, signal: AbortSignal.timeout(118_000) }); if (!r.ok) { const why = await r.text().catch(() => ''); throw new Error(r.status === 402 ? 'The Deepgram credit is used up.' : `The recording could not be turned into words (${r.status}${/"err_msg":"([^"]{0,140})/.exec(why)?.[1] ? `: ${/"err_msg":"([^"]{0,140})/.exec(why)[1]}` : ''}).`); }
    const j = await r.json(), usd = this.paid(j.metadata?.duration ?? seconds); return { usd, length: j.metadata?.duration ?? seconds, words: tidy(j.results?.channels?.[0]?.alternatives?.[0]?.words ?? []) };
  }
  /**
   * Listens to one recording, once. A public one is `url`; the owner’s own comes as `file` with its bytes.
   * The first minutes are heard alone, because that is where a company says what may not be done with its call.
   */
  async listen({ url, page, file, cik, name, note = () => {} }) {
    const where = url ?? `box:${file.id}`, id = idOf(where), old = Ear.load(this.dir, id); if (old?.turns) return { ...old, again: true }; if (old?.forbids) throw new Error(`This company says of its call: “${old.forbids}” So I do not listen to it.`);
    const hints = [name.replace(/,? (?:Inc|Corp|Corporation|Ltd|PLC|N\.?V|S\.?A)\.?$/i, '')], full = this.limit() - this.spent(), save = (c) => { writeFileSync(join(this.dir, `${id}.json`), JSON.stringify(c)); return c; };
    const room = (minutes) => { if (minutes > LONGEST) throw new Error('That recording is over two and a half hours. I listen to calls, not whole days.'); if (minutes * RATE > full) throw new Error(`Listening to this would cost about $${(minutes * RATE).toFixed(2)}, and $${Math.max(0, full).toFixed(2)} is left of what I may spend on listening. You can raise it in Settings.`); };
    let usd = 0, heard, type = 'audio/mpeg';
    if (url) {
      const head = await open(url, { headers: { range: 'bytes=0-65535' } }, this.get); type = head.headers.get('content-type') ?? ''; if (!head.ok) throw new Error(`The recording did not open (${head.status}).`); if (!/^audio\/|octet-stream/.test(type)) throw new Error('That address is not a sound file that anyone may open. I need the recording itself, not the page around it.');
      const size = +(/\/(\d+)$/.exec(head.headers.get('content-range') ?? '')?.[1] ?? head.headers.get('content-length') ?? 0), part = Buffer.from(await head.arrayBuffer()).subarray(0, 65536), m = mp3(part), minutes = m && size ? size / (m.kbps * 125) / 60 : size ? size / 4000 / 60 : LONGEST; room(Math.min(minutes, m ? Infinity : LONGEST));
      if (!m) throw new Error('I can only take recordings from the web as MP3 files. Give me this one with the + button instead, if you may use it.');
      note('listens to the first four minutes, for anything the company says about using its call'); const r = await open(url, { headers: { range: `bytes=0-${m.from + m.kbps * 125 * OPENING}` } }, this.get), start = Buffer.from(await r.arrayBuffer()).subarray(0, m.from + m.kbps * 125 * OPENING), first = await this.words(start, 'audio/mpeg', hints, OPENING); usd += first.usd;
      const stop = forbids(first.words.map((w) => w.t).join(' ')); if (stop) { save({ id, url, cik, forbids: stop }); throw new Error(`I stopped after four minutes and kept nothing. The company says: “${stop}”`); }
      note(`listens to the whole call, ${Math.round(minutes)} minutes`); heard = minutes * 60 <= OPENING ? first : await this.words(JSON.stringify({ url }), 'application/json', hints, minutes * 60); if (heard !== first) usd += heard.usd;
    } else { const m = mp3(file.data); type = { m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac', aac: 'audio/aac' }[file.name.split('.').pop().toLowerCase()] ?? type; const minutes = file.data.length / (m ? m.kbps * 125 : type === 'audio/wav' ? 32000 : 8000) / 60; room(minutes); note(`listens to ${file.name}`); heard = await this.words(file.data, type, hints, minutes * 60); usd = heard.usd; }
    if (heard.words.length < 20) throw new Error('I heard almost no speech in that recording.');
    const turns = cutTurns(heard.words), open4 = turns.slice(0, 6).map(textOf).join(' '), period = /\b(first|second|third|fourth)[- ]quarter(?: (?:of )?(?:the )?(?:fiscal |full )?(?:year )?(?:fiscal )?(20\d\d))?/i.exec(open4); return save({ id, cik, url: url ?? null, page: page ?? url ?? null, file: file ? { id: file.id, name: file.name } : null, title: file ? file.name : `${period ? `${period[1].toLowerCase()} quarter${period[2] ? ` ${period[2]}` : ''} ` : ''}earnings call`, date: new Date().toISOString(), length: Math.round(heard.length), usd: +usd.toFixed(4), who: whoSpeaks(turns), turns });
  }
}

// ---------- taking exact words, with the moment they were said
const flat = (s) => s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[‐‑–—]/g, '-').replace(/\s+/g, ' ').trim(), bareWord = (s) => flat(s).toLowerCase().replace(/^[^\w$]+|[^\w%]+$/g, '');
/** Finds words in one piece of a call. Punctuation may differ, because a recording has none. */
export function within(turn, words) {
  const want = words.split(/\s+/).map(bareWord).filter(Boolean), have = turn.words.map((w) => bareWord(w[0])); if (want.length < 3) throw new Error('Give at least three words in a row.');
  for (let i = 0; i + want.length <= have.length; i++) if (want.every((w, j) => have[i + j] === w)) return turn.words.slice(i, i + want.length); return null;
}
const heardAt = (call, turn, words) => ({ call: call.id, src: call.url ?? `/api/sound?id=${call.id}`, start: words[0][1], end: words.at(-1)[2], words: words.map(([t, s]) => [t, s]) });
/** Spoken fractions and names that came back as stray figures, such as “approximately 0.75 indicate” or “three 60 l”. */
const GARBLED = /(?<![$\d.])\b0\.(?:25|5|75|33|67)\b(?!\s?(?:%|percent|million|billion))|\b\d+ [b-z]\b(?!\.)/;
/** “12, 12%” said twice comes back as 1212%, and sounds quite sure of itself. */
const STUTTER = /^\D*(\d{2,3})\1%/;
/** Enters words from a call in the evidence book. A number must have been heard clearly, or stand in a filing. */
export function quoteCall(book, call, n, words, { filed = [] } = {}) {
  const turn = call.turns[n - 1]; if (!turn) throw new Error(`There is no piece ${n} in that call.`); if (words.split(/\s+/).length > 70) throw new Error('That is too long. Quote only the part that proves the point.'); const hit = within(turn, words); if (!hit) throw new Error('Those words are not in that piece of the call. Copy them as they stand.');
  const known = filed.map((id) => book.get(id)).filter((e) => typeof e.value === 'number').map((e) => Math.abs(e.value)), dim = hit.filter((w) => /\d/.test(w[0]) && (w[3] < 0.85 || STUTTER.test(w[0])) && !known.some((v) => amountsIn(w[0]).some((a) => Math.abs(a.value - v) <= a.slack))); if (dim.length) throw new Error(`The recording is not clear at “${dim.map((w) => w[0]).join('”, “')}”. Quote words without that number, or give the filed reference that confirms it in confirmed_by.`);
  const who = call.who[turn.who] ?? 'a speaker', at = clock(hit[0][1]); return book.add('Q', { key: `call|${call.id}|${n}|${hit[0][1]}|${hit.length}`, label: `${who[0].toUpperCase()}${who.slice(1)}, ${call.file ? call.file.name : `on the ${call.title}`}, at ${at}`, text: hit.map((w) => w[0]).join(' '), how: `heard at ${at} in ${call.file ? 'your recording' : 'the company’s own recording'}`, outside: true, url: call.page ?? undefined, heard: heardAt(call, turn, hit), ...(hit.some((w) => w[3] < 0.6) && { unsure: true }) });
}

// ---------- what was said, held against what was filed. This is code, and needs no AI.
const NUMBER = /(\$)?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(%)?(?: (million|billion|thousand|percent))?/g;
/** Amounts in a sentence, each with how far its rounding reaches. */
export function amountsIn(text) {
  return [...text.matchAll(NUMBER)].map((m) => { const unit = { million: 1e6, billion: 1e9, thousand: 1e3 }[m[5]] ?? 1, pc = !!m[4] || m[5] === 'percent', v = +(m[2].replaceAll(',', '') + (m[3] ?? '')) * unit, zeros = m[3] || unit > 1 ? 0 : /0*$/.exec(m[2].replaceAll(',', ''))[0].length; return { at: m.index, end: m.index + m[0].length, text: m[0], value: v, percent: pc, slack: (m[3] ? 0.51 * 10 ** -(m[3].length - 1) : 0.51 * 10 ** (pc ? 0 : zeros)) * unit }; }).filter((a) => a.percent || a.value >= 10_000);
}
const MINE = [
  ['sales', /\b(?:revenues?|net sales|total sales)\b/i, /\b(?:services?|data|licen[sc]\w+|product|recurring|subscription|segment|cloud|deferred|incremental|backlog|other|hardware|software|\w+ business) (?:revenues?|sales)\b/i], ['net_income', /\bnet (?:income|loss|earnings|profit)\b/i], ['gross_margin', /\bgross margins?\b/i], ['gross_profit', /\bgross profit\b/i], ['operating_income', /\b(?:operating (?:income|loss|profit)|(?:loss|income) from operations)\b/i],
  ['cash_from_operations', /\b(?:operating cash (?:flow)?|cash flows? (?:from|used in|provided by)(?: our)? operat\w+|cash (?:used in|generated (?:by|from)|from|provided by)(?: our)? operat\w+|cash burn\w*|burn rate|cash (?:used|usage|consum\w+|outflows?)|(?:used|burned|consumed) (?:[\w,.$]+ ){0,4}(?:in|of) cash)\b/i], ['capital_spending', /\b(?:capital expenditures?|capex)\b/i], ['inventory', /\binventor(?:y|ies)\b/i], ['receivables', /\b(?:accounts )?receivables?\b/i], ['cash', /\b(?:in cash\b|cash and cash equivalents|cash balance|cash position)/i],
];
const NAMES = { sales: 'sales', net_income: 'net profit', gross_margin: 'gross margin', gross_profit: 'gross profit', operating_income: 'operating profit', cash_from_operations: 'cash from operations', capital_spending: 'capital spending', inventory: 'inventory', receivables: 'customer bills', cash: 'cash' };
/** Sentences of a call, each with its place. */
const spokenIn = (call) => call.turns.filter((t) => call.who[t.who] !== 'the operator').flatMap((t) => { const out = []; let part = []; for (const w of t.words) { part.push(w); if (/[.?!]$/.test(w[0]) && !/^(?:Mr|Ms|Dr|Inc|vs|U\.S)\.$/.test(w[0])) { out.push({ n: t.n, words: part }); part = []; } } if (part.length) out.push({ n: t.n, words: part }); return out.map((s) => ({ ...s, text: s.words.map((w) => w[0]).join(' ') })); });

/** What a listener would mean by a subject, in the words people use on calls. */
const TOPICS = [[/^(?:cash|money|liquidity)$/, /\bcash\b|\bliquidity\b/i], [/^(?:debts?|borrowings?|loans?)$/, /\bdebts?\b|\bborrow|\bloans?\b|\bcredit (?:line|facility)\b/i], [/^(?:profits?|losses|loss|earnings|net (?:income|loss))$/, /\bprofit|\bnet (?:income|loss|earnings)\b|\bEBITDA\b|\bloss(?:es)?\b/i], [/^(?:sales|revenues?)$/, /\bsales\b|\brevenues?\b/i], [/^(?:margins?|profit on each sale)$/, /\bmargins?\b/i], [/^(?:costs?|expenses?|spending)$/, /\bcosts?\b|\bexpenses?\b|\bspending\b/i], [/^(?:the )?(?:year ahead|next (?:year|quarter)|future|outlook|guidance|forecasts?|plans?)$/, /\b(?:we|I) (?:\w+ )?(?:expect|anticipate|plan)|\boutlook\b|\bguidance\b|\blooking ahead\b|\bnext (?:fiscal )?(?:year|quarter)\b/i], [/^(?:risks?|problems?|challenges?)$/, /\brisks?\b|\bchalleng|\bheadwinds?\b|\buncertain|\bpressures?\b|\bdelay/i], [/^(?:customers?|clients?|orders?|bookings?)$/, /\bcustomers?\b|\bclients?\b|\borders?\b|\bbookings?\b/i]];
/** Every sentence of a call about one subject, by code: the plainest few, in the order they were said, each ready to play. A number that was not heard clearly keeps its sentence out. */
export function saidAbout(call, subject, book, most = 5) {
  const about = subject.toLowerCase().replace(/[^\w\s$%-]/g, ' ').replace(/^\s*(?:the|their|its|any|a|an) /, '').replace(/\s+/g, ' ').trim(), words = about.split(' ').filter((w) => w.length > 2 && !/^(?:and|the|for|with|about|their|this|that)$/.test(w)).map((w) => w.replace(/(?:ies|es|s)$/, '').replace(/[^\w]/g, '')).filter((w) => w.length > 1), re = TOPICS.find(([k]) => k.test(about) || k.test(`the ${about}`))?.[1]; if (!re && !words.length) return { about, found: 0, rows: [] };
  const hits = spokenIn(call).filter((s) => !/forward[- ]looking|actual results (?:may|could)|undue reliance|safe harbor|SEC filings/i.test(s.text) && s.words.length > 5 && !GARBLED.test(s.text) && (re ? re.test(s.text) : words.every((w) => new RegExp(`\\b${w}`, 'i').test(s.text)))), rows = [];
  for (const s of hits.map((s) => ({ ...s, worth: (amountsIn(s.text).length ? 2 : 0) + (s.words.length < 45 ? 1 : 0) })).sort((a, b) => b.worth - a.worth || a.words[0][1] - b.words[0][1])) { if (rows.length >= most) break; try { const e = quoteCall(book, call, s.n, s.words.slice(0, 60).map((w) => w[0]).join(' ')); rows.push({ id: e.id, who: call.who[call.turns[s.n - 1].who] ?? 'a speaker', at: clock(e.heard.start), t: e.heard.start }); } catch { /* not heard clearly enough to print */ } }
  return { about, found: hits.length, rows: rows.sort((a, b) => a.t - b.t) };
}
export function holdCall(call, figs, book) {
  const ends = figs.quarters(9), span = (v) => `${v.months === 3 || !v.months ? '' : `${v.months} months to `}`, filed = [];
  const enter = (l, v, view) => book.filed(figs.name, `${l.label}, ${v.months ? `${v.months === 3 ? 'quarter' : `${v.months} months`} to` : 'at end of'} ${new Date(v.end).toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })}`, v, { cik: figs.cik, tag: l.tag, view }).id;
  for (const [key] of MINE) if (key !== 'gross_margin') for (const view of ['quarter', 'filed']) { const l = figs.measure(key, ends, view); for (const v of l?.values ?? []) if (v && !(view === 'filed' && (v.months ?? 0) <= 3)) filed.push({ key, v, months: v.months ?? 0, value: v.value, id: () => enter(l, v, view) }); }
  for (const g of filed.filter((x) => x.key === 'gross_profit')) { const s = filed.find((x) => x.key === 'sales' && x.v.end === g.v.end && x.months === g.months); if (s?.value) filed.push({ key: 'gross_margin', v: g.v, months: g.months, percent: true, value: (g.value / s.value) * 100, id: () => book.sum(`Gross margin, ${span(g.v)}${new Date(g.v.end).toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })}`, `${g.id()} / ${s.id()} * 100`, '%').id }); }
  const same = [], given = new Set(), named = {}, all = spokenIn(call);
  for (const s of all) {
    const marks = MINE.flatMap(([key, re, not]) => [...s.text.matchAll(new RegExp(re.source, 'gi'))].filter((m) => !(not && [...s.text.matchAll(new RegExp(not.source, 'gi'))].some((x) => x.index <= m.index && x.index + x[0].length >= m.index + m[0].length))).map((m) => ({ key, at: m.index, end: m.index + m[0].length }))).sort((a, b) => a.at - b.at); if (!marks.length) continue;
    for (const m of marks) (named[m.key] ??= []).push(s);
    for (const a of amountsIn(s.text)) {
      const mark = marks.filter((m) => m.end <= a.at).at(-1) ?? marks.find((m) => m.at - a.end < 25); if (!mark || a.percent !== (mark.key === 'gross_margin')) continue; const near = s.text.slice(Math.max(0, a.at - 90), a.end + 40); given.add(mark.key); if (/\badjusted\b|non[- ]?GAAP|constant currency|guidance|expect|outlook|forecast/i.test(near)) continue;
      const fits = filed.filter((f) => f.key === mark.key && Math.abs(Math.abs(f.value) - a.value) <= a.slack), year = /\byear\b|annual/i.test(near.slice(0, 95)) && !/quarter[^.]{0,30}$/i.test(near.slice(0, 90)); if (fits.length) same.push({ key: mark.key, s, a, fits, year });
    }
  }
  if (!same.length) return { same: [], silent: [], unknown: true };
  // The call is about the period that most of its own figures fit.
  const votes = {}; for (const x of same) for (const e of new Set(x.fits.map((f) => f.v.end))) votes[e] = (votes[e] ?? 0) + (['sales', 'cash'].includes(x.key) ? 3 : 1); const end = Object.keys(votes).sort((a, b) => votes[b] - votes[a] || (a < b ? 1 : -1))[0];
  for (const x of same) x.best = x.fits.sort((a, b) => (b.v.end === end) - (a.v.end === end) || (x.year ? Math.abs(a.months - 12) - Math.abs(b.months - 12) : 0) || (a.v.end < b.v.end ? 1 : -1))[0];
  const months = same.some((x) => x.best.v.end === end && x.best.months === 12) ? 12 : 3, short = (s, a) => { let i = 0, j = s.words.length; if (s.words.length > 34 && a) { let at = 0; const k = s.words.findIndex((w) => { at += w[0].length + 1; return at > a.at; }); const cut = (n) => /[,;]$/.test(s.words[n]?.[0] ?? ''); i = Math.max(0, k - 16); while (i > 0 && i < k && !cut(i - 1)) i++; if (i >= k) i = Math.max(0, k - 12); j = Math.min(s.words.length, k + 12); } else if (s.words.length > 45) j = 45; return s.words.slice(i, j).map((w) => w[0]).join(' '); };
  const quote = (s, a, id) => { try { return quoteCall(book, call, s.n, short(s, a), { filed: id ? [id] : [] }).id; } catch { return null; } };
  const rows = []; for (const x of same) { if (rows.some((r) => r.key === x.key && r.f === x.best)) continue; const id = x.best.id(), said = quote(x.s, x.a, id); if (said) rows.push({ key: x.key, f: x.best, filed: id, said, label: book.get(id).label }); }
  const silent = ['net_income', 'cash_from_operations'].filter((k) => !given.has(k)).map((key) => { const f = filed.find((x) => x.key === key && x.v.end === end && x.months === months) ?? filed.find((x) => x.key === key && x.v.end === end); if (!f) return null; const s = named[key]?.[0]; return { key, value: f.value, months: f.months, filed: f.id(), said: s ? quote(s, null) : null }; }).filter(Boolean);
  const points = /(?:results|details|figures|statements|reconciliation\w*)[^.]{0,60}(?:10[- ]?[kq]|filing|press release|earnings release)|(?:10[- ]?[kq]|filing|press release|earnings release)[^.]{0,80}(?:results|details|figures)/i.exec(all.map((s) => s.text).join(' '));
  return { end, months, same: rows, silent, adjusted: all.filter((s) => /\badjusted\b|non[- ]?GAAP/i.test(s.text) && amountsIn(s.text).length).length, points: !!points };
}
const money = (v, unit = 'USD') => { const a = Math.abs(v), m = { USD: '$', GBP: '£', EUR: '€', INR: '₹' }[unit] ?? '$'; return a >= 1e9 ? `${m}${(a / 1e9).toFixed(a < 1e10 ? 2 : 1)} billion` : a >= 1e6 ? `${m}${(a / 1e6).toFixed(1)} million` : `${m}${Math.round(a).toLocaleString('en-US')}`; };
const TENS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'], many = (n) => TENS[n] ?? String(n);

/** The same comparison as a check with two sides, shown like any other. */
export function callTest(call, figs, book) {
  const r = holdCall(call, figs, book), base = { test: 'The earnings call', asks: 'Did management say on the call what the filing says?', call: call.id }; if (r.unknown) return { ...base, result: 'could not run', why: 'No figure said on the call matches a filed one, so I can’t tell which report it belongs to.' };
  const span = r.months === 12 ? 'year' : 'quarter', n = r.same.length, mins = Math.round(call.length / 60), pairs = r.same.slice(0, 6).map((x) => ({ left: x.filed, left_is: x.label, right: x.said, right_is: `Said at ${clock(book.get(x.said).heard.start)}` })), loss = r.silent.find((x) => x.key === 'net_income' && x.value < 0), used = r.silent.find((x) => x.key === 'cash_from_operations' && x.value < 0), gap = used && !used.said ? used : loss && !loss.said ? loss : (loss ?? used), figures = [...r.silent.map((x) => x.filed), ...r.same.map((x) => x.filed)], own = r.adjusted ? ` ${many(r.adjusted)} ${r.adjusted === 1 ? 'sentence gives' : 'sentences give'} “adjusted” figures, which are the company’s own measure.` : '';
  const detail = `${many(n)} figures said on the call match the filings.${r.silent.length ? ` Not given on the call: ${r.silent.map((x) => NAMES[x.key]).join(' and ')}.` : ''}`;
  const absent = (x) => x.said ?? book.add('Q', { key: `silent|${call.id}|${x.key}`, label: `The whole ${call.title}, ${mins} minutes`, text: `Nobody mentions it in ${mins} minutes.`, note: true, how: `searched every sentence for ${x.key === 'net_income' ? 'net income, net loss, net earnings and net profit' : 'cash from operations, operating cash flow, cash used and cash burn'}`, url: call.page ?? undefined }).id;
  const left = r.same.find((x) => x.key === 'cash'), gaps = [gap, gap === loss ? used : loss].filter(Boolean).map((x) => ({ left: x.filed, left_is: x === loss ? `Lost in the ${x.months === 12 ? 'year' : 'quarter'}, as filed` : `Cash the business used in the ${x.months === 12 ? 'year' : x.months === 3 ? 'quarter' : `${x.months} months`}, as filed`, right: absent(x), right_is: x.said ? `Said at ${clock(book.get(x.said).heard.start)}, without the amount` : 'On the call' })); if (used && left) gaps.push({ left: left.filed, left_is: left.label, right: left.said, right_is: `Said at ${clock(book.get(left.said).heard.start)}` });
  if (!gap) return { ...base, result: 'holds', detail, figures, same: pairs, sides: { first: `${many(n)} figures were said`, second: `and ${n === 1 ? 'it matches' : 'they match'} the filing`, left: 'What was filed', right: 'What was said on the call', pairs, what: `I listened to all ${mins} minutes of the ${call.title}. ${detail}${own}`, matters: 'When the spoken and the filed figures agree, you can lean on the call for the story behind them.', innocent: null, question: `Which figure in this ${span}’s report did you leave out of the call, and why?` } };
  return { ...base, result: 'stands out', detail, figures, same: pairs, sides: {
    first: gap === loss ? `It lost ${money(loss.value, book.get(loss.filed).unit)} in the ${span}` : `The business used ${money(used.value, book.get(used.filed).unit)} of cash`, second: gap.said ? 'and the call never says how much' : 'and the call never mentions it', left: 'What was filed', right: 'What was said on the call', pairs: gaps,
    what: `I listened to all ${mins} minutes of the ${call.title}. ${n ? `${many(n)} other ${n === 1 ? 'figure was' : 'figures were'} said aloud and ${n === 1 ? 'matches' : 'match'} the filings.` : ''}${own}`, matters: gap === loss ? 'The size of a loss is the plainest thing in a report. Someone who only heard the call would not know it.' : 'Cash going out is what a company can run short of. A listener would not know it from the call.',
    innocent: r.points ? 'The call tells listeners that the full results are in the filing, where the figure stands in plain sight.' : 'The figure is in the filing and usually in the results release, so nothing was hidden.', question: gap === loss ? `Why did you not give the size of the ${span}’s loss on the call, and what would have to change for the company to make a profit?` : `Why did the call not mention the cash the business used, and how long does the cash you hold last at that pace?` } };
}
/** What she is told after listening, in a few lines. */
export const callText = (call, t, book) => `Heard: ${call.title}, ${Math.round(call.length / 60)} minutes, ${call.turns.length} numbered pieces. Speakers: ${[...new Set(Object.values(call.who))].join(', ')}.${t ? `\nHeld against the filings by code: ${t.detail ?? t.why}${(t.same ?? []).map((p) => `\n${p.left} ${p.left_is}: ${book.get(p.left).value}. ${p.right}: “${book.get(p.right).text}”`).join('')}${(t.sides?.pairs ?? []).filter((p) => !(t.same ?? []).some((x) => x.right === p.right)).map((p) => `\n${p.left} ${p.left_is}: ${book.get(p.left).value}. ${p.right}: “${book.get(p.right).text}”`).join('')}` : ''}`;
