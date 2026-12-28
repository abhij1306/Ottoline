// An investigation anyone can start. Code reads the figures and runs the checks. Ottoline picks at most three things worth
// following and gives each to a specialist, who follows it back through the filings, or through the visitor's own papers.
// What comes back is a case file: for each thing a verdict, a dated trail, and the one question that would settle it.
import { Agent } from './claude.js';
import { int, list, obj, str } from './bench.js';
import { beside, besideText } from './beside.js';
import { refsIn } from './book.js';
import { ACCUSES, checkText, PRIVATE, RULES, TOOLSETS } from './crew.js';
import { crewOf, Examination, Till } from './ottoline.js';
import { proofread } from './proof.js';
import { dated, rarest } from './quick.js';

/** What a specialist may conclude. */
export const VERDICTS = ['explained', 'partly', 'open'];
const PUBLIC = ['raking', 'scales', 'plumb', 'provenance', 'ultraviolet', 'sister'], OWN = ['archivist', 'paymaster', 'ledger'];
const calm = (t, where) => { const m = ACCUSES.exec(String(t).replace(/“[^”]*”|"[^"]*"/g, '')); if (m) throw new Error(`${where} says "${m[0]}". State what the figures show.`); };
const id = (x) => String(x ?? '').replace(/[^A-Z\d]/g, '');
/** Two halves of one sentence, short enough to stand side by side. */
const halves = (r, near, book, where) => { for (const k of ['first', 'second']) { if (r[k].trim().length < 3) throw new Error(`${where}: ${k} is empty.`); if (r[k].length > 52) throw new Error(`${where}: make ${k} shorter, at most 52 letters.`); r[k] = r[k].replace(/\s*\[[^\]]*\]/g, '').replace(/[.;,]\s*$/, ''); checkText(r[k], near, book, `${where}, ${k}`); calm(r[k], where); } };
/** Dates as people write them, no word about how the work went, and no longer than a person reads in one go. */
const tidy = (t, where, most = 90) => { const m = /evidence book|ran out|out of time|not (?:done|finished|checked|found|covered):|\b(?:did|could|can) ?n[o’']t (?:enter|read|search|open)|passages? (?:I |we )?(?:have )?read|\bI read\b|hand(?:ed)? in|\b\d{10}-\d\d-\d{6}\b/i.exec(t); if (m) throw new Error(`${where} speaks of the work itself (“${m[0]}”). Tell the reader only what the reports show and what they leave open.`); const n = t.replace(/\[[^\]]*\]/g, '').split(/\s+/).length; if (n > most * 1.35) throw new Error(`${where} has ${n} words. Say it in at most ${most}.`); return t.replace(/\b(20\d\d-\d\d-\d\d)\b/g, (d) => dated(d)); };
/** When a piece of evidence is from: the day a report was filed, or the end of the period a figure is for. */
export const whenOf = (book, x) => { const e = book.entries[x]; if (!e) return null; if (e.filed || e.end) return e.filed ?? e.end; const all = [...book.roots(x)].filter((y) => y !== x).map((y) => book.entries[y]).map((y) => y?.filed ?? y?.end).filter(Boolean).sort(); return all.at(-1) ?? null; };

export class Case {
  constructor({ sec, box, mind, calls, settings, state, saved, stop, rivals = [], before }) {
    const limit = settings.limit; Object.assign(this, { state, rivals, before, each: limit * 0.3 }); Object.assign(state, { leads: [], status: 'working' });
    this.x = new Examination({ sec, box, mind, calls, web: null, ear: null, settings, state, saved, stop, rules: [] }); this.x.till = new Till(limit, stop, { each: 0.015, help: 0.95 });
  }
  note(...a) { this.x.note(...a); }
  get own() { return !!this.state.company.own; }

  async run() {
    const { x, state } = this, own = this.own; let w = null, files = [];
    if (own) { files = await x.box.caseFiles(state.company.name); this.note('ottoline', 'does', `opens ${files.length === 1 ? files[0].name : `${files.length} files`}`); await x.books(files); x.bench.ruled = (t) => { if (t.sides) this.broken = [...(this.broken ?? []).filter((y) => y.sides.first !== t.sides.first || y.sides.second !== t.sides.second), t]; state.tests = [...state.tests.filter((y) => y.test !== t.test || y.rule !== t.rule), t]; }; }
    else { this.note('ottoline', 'does', 'reads three years of filed figures'); w = await x.easel(); await this.set(w); }
    const ran = state.tests.filter((t) => t.result !== 'could not run'); this.note('ottoline', 'does', `runs ${ran.length} checks. ${ran.filter((t) => t.result === 'stands out').length} stand out`);
    const plan = await this.plan(w, files); for (const [i, l] of plan.leads.entries()) state.leads.push({ k: `lead-${i + 1}`, by: l.specialist, ask: l.question.trim(), task: l.task, doing: 'working' }); x.saved();
    await Promise.all(state.leads.map((l) => this.follow(l, w).catch((e) => { l.doing = 'stopped'; l.note = e.message; this.note(l.by, 'snag', e.message, { lead: l.k }); if (['fatal', 'stopped'].includes(e.code)) throw e; })));
    const done = state.leads.filter((l) => l.verdict); if (!done.length) throw new Error('My agents came back without anything they could show.');
    await this.proof(done); state.close = await this.close(done, w).catch((e) => { if (['fatal', 'stopped'].includes(e.code)) throw e; this.note('ottoline', 'snag', e.message); return this.plainly(done); });
    state.at = new Date().toISOString(); state.basis = w?.company.filings.find((f) => /^10-[KQ]/.test(f.form))?.id; state.status = 'done'; state.spent = { usd: x.till.usd, by: x.till.by }; this.note('ottoline', 'does', 'closes the case file'); return state;
  }

  /** The nearest rival whose figures can be compared. It is code, so it is free. */
  async set(w) { for (const r of this.rivals.slice(0, 3)) try { const other = await this.x.bench.who(r.ticker); this.state.beside = beside(w, other, this.x.book); this.note('ottoline', 'does', `sets it beside ${this.state.beside.rival.name}`); return; } catch { /* the next one */ } }

  about(w) {
    const { state } = this, x = this.x, out = this.own ? [] : rarest(state.tests);
    return `${x.context(w)}\n\n${this.own ? '' : `The filed figures by quarter, in millions of dollars:\n${x.table()}\n\n`}What the checks, run by code, say:\n${(this.own ? state.tests : [...out, ...state.tests.filter((t) => !out.includes(t) && t.result !== 'could not run')]).map((t) => `${t.test}: ${t.result}. ${t.detail ?? t.why ?? ''}${t.result === 'stands out' && t.usual ? ` The same check stands out in ${t.usual.odd} of ${t.usual.ran} other companies.` : ''}${t.result === 'stands out' && t.figures?.length ? ` ${t.figures.slice(0, 6).filter(Boolean).map((y) => x.line(y)).join('; ')}` : ''}`).join('\n')}${state.beside ? `\n\nBeside a rival, worked out by code:\n${besideText(state.beside, x.book)}` : ''}${w ? `\n\nThe latest filings:\n${x.latest(w)}` : ''}`;
  }

  async plan(w, files) {
    const { x, state } = this, crew = crewOf(x.settings), own = this.own, papers = own ? (await Promise.all(files.map((f) => x.bench.caseFile(f.id).catch(() => null)))).filter((f) => f?.pages) : [], able = (own ? OWN : PUBLIC).filter((k) => k !== 'archivist' || papers.length);
    const least = own && !state.ledger ? 1 : 2, tool = {
      name: 'choose', description: 'Chooses what to follow, strongest first, and who follows it.', say: () => 'chooses what to follow',
      input_schema: obj({ leads: { type: 'array', items: obj({ specialist: { type: 'string', enum: able }, question: str('What we want to know, as one everyday question of at most 12 words, such as: Where did the profit come from?'), task: str('The brief, two to four sentences: which figures puzzle you, with their references, which periods and which filings to look in, and what would answer it') }, ['specialist', 'question', 'task']) } }, ['leads']),
      run: (r) => { if (r.leads.length < least || r.leads.length > 3) throw new Error(`Choose ${least} to 3.`); if (new Set(r.leads.map((l) => l.specialist)).size < r.leads.length) throw new Error('Give each to a different specialist.'); r.leads.forEach((l) => { calm(l.question, 'a question'); if (l.question.length > 100) throw new Error('Make the questions shorter.'); checkText(l.question, refsIn(l.task), x.book, 'a question'); l.question = l.question.replace(/\s*\[[^\]]*\]/g, ''); }); return r; },
    };
    this.share(tool, w, papers); return this.agent('Ottoline', tool, 'ottoline', 2)
      .work(`You are Ottoline, who leads the team. You open an investigation and choose at most three things worth following, each of which a specialist can trace in a few minutes. ${own ? 'A rule or a promise in the papers comes first, if there is one, because it can be held against every payment. Then what the checks marked, and where the money goes.' : 'Prefer what is rare in other companies, large, and not explained by the figures themselves. Two checks that come from one cause are one thing. Leave out what one glance explains. A good trail runs through several quarters or years: when it began, what the company said then, and what became of it.'}\n\nThe specialists:\n${able.map((k) => `${k}: ${crew[k].does}`).join('\n')}${this.before ? `\n\nYou looked at this before, on ${this.before.at.slice(0, 10)}. You asked then:\n${this.before.leads.map((l) => `- ${l.ask} ${l.verdict}. ${l.answer} Left to ask: ${l.question}`).join('\n')}\nA new report has been filed since. Follow what it may have answered, and what is new.` : ''}\n\nChoose what to follow.`);
  }

  async follow(l, w) {
    const { x, state } = this, book = x.book, member = crewOf(x.settings)[l.by], own = this.own; this.note('ottoline', 'sends', `${member.name}: ${l.ask}`, { to: l.by, lead: l.k });
    const a = this.agent(member.name, this.closing(l), l.by, 6, l.k);
    await a.work(`You are the ${member.name}, a specialist on the team. You work alone, and Ottoline sees only what you hand in. ${member.brief}\n\nYour part, from Ottoline: ${l.ask} ${l.task}\n\nAnswer the question as it is asked, and let the two halves be that answer.\n\n${own ? 'Look at every payment through the tools and quote papers exactly. When a paper states a rule, test it.' : 'Follow it through time. Find when it began, what the company said about it then, and what later reports say became of it. Look in at least two different reports, and take the company’s exact words where they give a cause. A number that explains the gap is worth more than a description.'} You have about five rounds, so ask for several things at once, and hand in with close_trail as soon as you can answer: put the exact words straight into its trail.`); l.doing = 'done';
    if (own && l.by === 'archivist' && this.broken) l.rules = this.broken.slice(0, 5); x.saved();
  }


  closing(l) {
    const { x } = this, book = x.book, own = this.own; return {
      name: 'close_trail', description: 'Hands in what you found. It ends your work.', say: () => 'hands in what it found',
      input_schema: obj({
        verdict: { type: 'string', enum: VERDICTS, description: 'explained: the sources account for all of it. partly: for some of it. open: they do not say' },
        answer: str('The answer to the question first, then what it rests on: two to four short everyday sentences, 40 to 75 words in all, with references after every figure. If something large is still not explained, name it in the last sentence. Say nothing of what you did, read or had no time for.'),
        first: str('The answer as two halves of one sentence. This half says what stood out, 2 to 7 words, such as: It made $987 million'), second: str('This half finishes it with what you found, 2 to 8 words, such as: but $840 million was one sale'),
        left: str('The figure in the first half, if both halves have one in the same unit: its reference, or “step 2” for the amount written in that step'), left_is: str('What that figure is, 1 to 5 words'), right: str('The figure in the second half, in the same way'), right_is: str('What it is, 1 to 5 words'),
        trail: { type: 'array', description: 'Two to six steps that lead to the answer. Code puts them in order of date. At least one step is the exact words of a source that gives the cause, if any does. In your answer, cite a step as [step 2], counted in the order you give them here.', items: obj({ evidence: str('One reference from the evidence book. Leave it out when you give the words instead'), ...(own ? { file: str('File id, for words from a paper'), page: int('Its page') } : { filing: str('Filing id, for words from a report'), passage: int('Its passage number') }), words: str(`The exact words, copied from that ${own ? 'page' : 'passage'}: the shortest part that proves the step. You need not call quote first`), written: str('If those words give an amount you want to show: the number as it is written there, such as 840.1'), scale: { type: 'string', enum: ['one', 'thousands', 'millions', 'billions'] }, unit: { type: 'string', enum: ['USD', 'GBP', 'EUR', 'INR', '%', 'days', 'shares', 'count'] }, amount_is: str('What that amount is, in 2 to 6 words'), what: str(`What it shows, in one short everyday sentence${own ? '' : '. Say what was known or said at that time'}. A figure from the words of this same step needs no reference.`) }, ['what']) },
        question: str('The one question that would settle what is left, exact enough that a vague answer would show. Without references.'),
      }, ['verdict', 'answer', 'first', 'second', 'trail', 'question']),
      run: async (r) => {
        if (r.trail.length < 2 || r.trail.length > 6) throw new Error('Give two to six steps in the trail.'); const tools = x.bench.tools(), made = [], amounts = [];
        for (const [i, t] of r.trail.entries()) try {
          if (t.words) made[i] = own ? (await tools.quote_paper.run({ file: t.file, page: t.page ?? 1, words: t.words, label: t.amount_is ?? 'the words' })).id : [].concat(await tools.quote.run({ quotes: [{ filing: t.filing, passage: t.passage, words: t.words }] })).map((q) => { if (q.problem) throw new Error(q.problem); return q.id ?? q; })[0]; else made[i] = id(t.evidence); book.get(made[i]);
          if (t.words && t.written && !own) amounts[i] = (await tools.reported_number.run({ quote: made[i], written: t.written, scale: t.scale ?? 'one', unit: t.unit ?? 'USD', label: t.amount_is ?? 'Amount in those words' })).id;
        } catch (e) { throw new Error(`Step ${i + 1} of the trail: ${e.message}`); }
        const named = (v) => { const n = /^\W*step (\d+)/i.exec(v ?? '')?.[1]; return n ? amounts[n - 1] ?? made[n - 1] : id(v); }, cited = (t) => String(t).replace(/\[?\bsteps? (\d)(?:,? (?:and )?(?:step )?(\d))?\]?/gi, (m, a, b) => (made[a - 1] ? `[${[a, b].filter(Boolean).map((n) => made[n - 1]).filter(Boolean).join(', ')}]` : m));
        r.answer = tidy(cited(r.answer), 'Your answer'); r.question = tidy(cited(r.question), 'The question', 60); r.trail = r.trail.map((t, i) => ({ evidence: made[i], what: tidy(cited(t.what), `Step ${i + 1}`, 45) })); r.left = named(r.left); r.right = named(r.right);
        const near = [...new Set([...r.trail.map((t) => id(t.evidence)), ...refsIn(r.answer), ...refsIn(r.trail.map((t) => t.what).join(' ')), ...[r.left, r.right].map(id).filter(Boolean)])]; for (const n of near) book.get(n);
        checkText(r.answer, near, book, 'your answer'); calm(r.answer, 'Your answer'); halves(r, near, book, 'the two halves'); checkText(r.question, near, book, 'the question'); calm(r.question, 'The question');
        r.trail = r.trail.map((t, i) => { const e = id(t.evidence); checkText(t.what, [e], book, `step ${i + 1} of the trail`); calm(t.what, `Step ${i + 1}`); return { evidence: e, what: t.what, when: whenOf(book, e) }; }).sort((a, b) => (a.when ?? '9') < (b.when ?? '9') ? -1 : 1);
        if (!own && new Set(r.trail.map((t) => t.when)).size < 2) throw new Error('The trail stands still: every step is from one day. Go back to an earlier or a later report and see what it said then.');
        const pair = [r.left, r.right].map(id), A = pair[0] && book.get(pair[0]), B = pair[1] && book.get(pair[1]); if (A && B && A !== B && typeof A.value === 'number' && typeof B.value === 'number' && A.unit === B.unit) Object.assign(l, { left: pair[0], right: pair[1], left_is: r.left_is ?? '', right_is: r.right_is ?? '' });
        Object.assign(l, { verdict: r.verdict, answer: r.answer, first: r.first, second: r.second, trail: r.trail, question: r.question.replace(/\s*\[[FSQB][^\]]*\]/g, '') }); return 'Thank you. That is all.';
      },
    };
  }

  /** Everyone on the case reads the same pages and holds the same tools, so they are paid for once. Who does what stands in the first message. */
  share(choose, w, papers = []) {
    const { x } = this, all = x.bench.tools(), names = this.own ? PRIVATE.filter((t) => !/call|listen/.test(t)) : [...new Set([...TOOLSETS.figures, ...TOOLSETS.filings, ...TOOLSETS.wording, 'fit_line'])];
    this.tools = names.map((t) => ({ name: t, ...all[t] })).map((t) => ({ search_filing: { ...t, run: (i) => t.run({ ...i, limit: Math.min(i.limit ?? 3, 4) }) }, read_filing: { ...t, run: (i) => t.run({ ...i, count: Math.min(i.count ?? 4, 5) }) } })[t.name] ?? t); // A step costs by what is read in it.
    this.shared = [...this.tools, choose, this.closing({})]; this.system = [{ type: 'text', cache_control: { type: 'ephemeral' }, text: `You work on a team that checks company accounts. Ottoline leads it. The first message says who you are and what your part is. You are exact, dry and kind, you write for someone who has never read a set of accounts, and you accuse no one.\n\n${RULES}\n\n${this.about(w)}${papers.length ? `\n\nHow each paper begins:\n${papers.map((f) => `${f.name}: ${f.pages.join(' ').replace(/\s+/g, ' ').slice(0, 900)}`).join('\n\n')}` : ''}` }];
  }
  agent(name, finish, who, turns, lead) { const { x } = this; return new Agent({ mind: x.mind, till: x.till, name, effort: 'low', turns, cap: lead ? this.each : Infinity, system: this.system, shared: this.shared, tools: lead ? this.tools : [], finish, note: (k, t) => (lead || k !== 'says') && this.note(who, k, t, lead && { lead }) }); }

  /** A second reader, who has not seen the work, holds each sentence against the source it cites. */
  async proof(done) {
    const { x } = this, places = done.flatMap((l) => [{ where: `${l.k}, the answer`, text: l.answer, near: [], l, put: (t) => { l.answer = t; } }, ...l.trail.map((s) => ({ where: `${l.k}, the trail`, text: s.what, near: [s.evidence], l, put: (t) => { s.what = t; } }))]);
    try { this.note('ottoline', 'does', 'has a second reader check every source'); const { swapped, wrong } = await proofread(places, { mind: x.mind, till: x.till, book: x.book }); this.state.proof = { swapped: swapped.length, doubts: wrong.length }; for (const d of wrong) { const l = done.find((y) => d.where.startsWith(`${y.k},`)); if (l) (l.doubts ??= []).push({ ref: d.ref, why: d.why, line: d.line }); } } catch (e) { if (['fatal', 'stopped'].includes(e.code)) throw e; this.note('ottoline', 'snag', `The second reader could not finish: ${e.message}`); }
  }

  async close(done, w) {
    const { x, state } = this, book = x.book, near = done.flatMap((l) => [...l.trail.map((t) => t.evidence), ...refsIn(l.answer), l.left, l.right].filter(Boolean)), keys = done.map((l) => l.k);
    const r = await new Agent({ mind: x.mind, till: x.till, name: 'Ottoline', effort: 'low', turns: 2, tools: [], note: (k, t) => k !== 'says' && this.note('ottoline', k, t), system: `You are Ottoline, who leads a team that checks company accounts. You are exact, dry and kind, and accuse no one. Your specialists are back. You close the case file for someone who has never read a set of accounts.\n\n${RULES}`, finish: {
      name: 'close_case', description: 'Closes the case file.', say: () => 'puts it together',
      input_schema: obj({ first: str('The one most important thing we learned, as two halves of one sentence that set two things against each other. This half, 2 to 7 words'), second: str('The half that finishes it, 2 to 8 words'), summary: str('What we now know and what is still open, in two to four short everyday sentences, 40 to 75 words in all, with references after every figure. If one cause runs through several trails, say so.'), order: list(`The trails, the most important first: ${keys.join(', ')}`), next: str(`What to look at ${this.own ? 'before the next payment run' : 'in the next report, and what would settle it'}, in one or two sentences`) }, ['first', 'second', 'summary', 'order', 'next']),
      run: (r) => { r.summary = tidy(r.summary, 'The summary'); r.next = tidy(r.next, 'What comes next', 50); checkText(r.summary, near, book, 'the summary'); calm(r.summary, 'The summary'); halves(r, near, book, 'the two halves'); checkText(r.next, near, book, 'what comes next'); calm(r.next, 'What comes next'); return r; } } })
      .work(`${x.context(w)}\n\n${done.map((l) => `${l.k}. ${l.ask}\nVerdict: ${l.verdict}. ${l.answer}\nThe trail: ${l.trail.map((t) => `${t.when ?? ''} ${t.what}`).join(' | ')}\nLeft to ask: ${l.question}`).join('\n\n')}${this.before ? `\n\nOn ${this.before.at.slice(0, 10)} you had concluded: ${this.before.close.summary.replace(/\s*\[[^\]]*\]/g, '')} Say what has changed since.` : ''}\n\nClose the case.`);
    state.leads.sort((a, b) => ((i) => i(a) - i(b))((l) => { const n = r.order.indexOf(l.k); return n < 0 ? 9 : n; })); return { first: r.first, second: r.second, summary: r.summary, next: r.next };
  }
  /** When there is no time or money left for a closing word, the strongest trail speaks for the case. */
  plainly(done) { const l = done[0]; return { first: l.first, second: l.second, summary: l.answer, next: l.question }; }
}
