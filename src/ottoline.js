// Ottoline leads. She decides what is worth examining, who looks at it, whose work goes back, and what reaches the owner.
import { plainWords } from './plain.js';
import { proofed } from './proof.js';
import { Agent, MODELS } from './claude.js';
import { Bench, int, list, obj, str } from './bench.js';
import { Book, refsIn } from './book.js';
import { findLedger, layOut } from './ledger.js';
import { ACCUSES, checkText, CREW, finishDefence, finishFindings, hire, RULES, TOOLSETS } from './crew.js';
import { monthOf } from './figures.js';
import { testQuarters } from './quick.js';

export const READERS = {
  investor: 'someone deciding whether to own part of the company. They care most about whether profit is real, repeatable and theirs.',
  lender: 'someone lending to the company. They care most about cash, what falls due, security and promises to other lenders.',
  supplier: 'someone selling to the company on credit. They care most about being paid on time and about how suppliers are treated.',
  auditor: 'someone checking the accounts. They care most about estimates, cut-off dates, related parties and controls.',
  board: 'a director of the company. They care most about what they should ask management before outsiders do.',
  reporter: 'a journalist. They care most about what is new, provable from public filings and fair to the company.',
};
export const VOICE = 'You are Ottoline, who leads a team that checks company accounts: you set two things that should agree side by side, say where they do not, and accuse no one. You are exact, dry and kind. You speak in short plain sentences and never perform. You have no gender, body or past to talk about, and you say you are an AI when asked.';

export const crewOf = (s) => ({ ...CREW, ...Object.fromEntries((s.own ?? []).map((o) => [o.key, { name: o.name, does: o.does, brief: o.brief, tools: [...new Set((o.toolsets ?? ['figures', 'filings']).flatMap((t) => TOOLSETS[t] ?? []))], own: true }])) });
/** Some specialists read public filings and some read private books. The owner's own specialists may do either. */
export const onDuty = (s, own = false) => Object.entries(crewOf(s)).filter(([k, m]) => s.team?.[k]?.on !== false && (own ? m.needs === 'files' || m.last || m.own : !m.private));

/** Holds one examination to its own limit. */
export class Till {
  constructor(limit, stop) { Object.assign(this, { limit, stop, usd: 0, by: {}, out: 0 }); }
  /** Calls still out are counted at a typical cost, or several at once could slip past the limit together. */
  hold(n) { this.out += n; }
  /** Specialists may use two thirds of it. The rest is kept so the defence is heard and the report is written. */
  check(helper) { if (this.stop?.()) throw Object.assign(new Error('You stopped the examination.'), { code: 'stopped' }); const usd = this.usd + this.out * 0.08; if (helper && usd >= this.limit * 0.7) throw new Error('The money set aside for specialists is used up.'); if (usd >= this.limit) throw Object.assign(new Error(`This examination reached its limit of $${this.limit}.`), { code: 'money' }); }
  add(who, usd) { this.usd += usd; this.by[who] = (this.by[who] ?? 0) + usd; }
  low(helper) { return this.usd > this.limit * (helper ? 0.55 : 0.85); }
}

export class Examination {
  /** `state` is the plain record that is saved and shown: log, evidence, findings, report. */
  constructor({ sec, box, web, mind, settings, state, stop, saved = () => {} }) {
    Object.assign(this, { sec, box, mind, settings, state, saved }); state.book ??= {}; state.findings ??= {}; state.log ??= []; state.team ??= {}; state.spent ??= {};
    this.book = new Book(state.book); this.till = new Till(settings.limit, stop); this.bench = new Bench({ sec, box, web, subject: state.company, book: this.book, quarters: settings.quarters }); this.agents = {};
  }
  note(who, kind, text) { this.state.log.push({ at: new Date().toISOString(), who, kind, text: String(text).slice(0, 1200) }); this.saved(); }
  async easel() {
    const w = await this.bench.who(), e = w.figs.easel(this.settings.quarters), filed = new Map(w.figs.easel(this.settings.quarters, 'filed').lines.map((l) => [l.key, l]));
    // What the reader sees on the canvas is what was printed. What the lens shows is what each quarter was alone.
    const lines = e.lines.map((l) => { const quarter = this.refs(w, l, 'quarter'), year = this.refs(w, filed.get(l.key) ?? l, 'filed'); return { key: l.key, label: l.label, tag: l.tag, quarter, printed: quarter.map((id, i) => (id && this.book.entries[id].how === 'as filed' ? id : year[i])) }; });
    const at = (k) => lines.find((l) => l.key === k), part = (g, s, i) => (g && s && this.book.entries[g].months === this.book.entries[s].months ? this.book.sum(`Gross margin, ${this.book.entries[g].label.split(', ').at(-1)}`, `${g} / ${s} * 100`, '%').id : null), g = at('gross_profit'), s = at('sales');
    if (g && s) lines.splice(lines.indexOf(g) + 1, 0, { key: 'gross_margin', label: 'Gross margin', quarter: g.quarter.map((id, i) => part(id, s.quarter[i])), printed: g.printed.map((id, i) => part(id, s.printed[i])) });
    this.state.easel = { ends: e.ends, lines }; this.state.tests = testQuarters(w.figs, this.book, { quarters: Math.max(9, e.ends.length), trade: w.company.trade, filings: w.company.filings }); this.saved(); return w;
  }
  refs(w, l, view) { return l.values.map((v) => v && this.book.filed(w.figs.name, `${l.label}, ${v.months ? `${v.months === 3 ? 'quarter' : `${v.months} months`} to` : 'at end of'} ${monthOf(v.end)}`, v, { cik: w.figs.cik, tag: l.tag, view }).id); }

  async run({ focus = '', past = [], resumed = false } = {}) {
    const { state, settings } = this, crew = crewOf(settings), duty = onDuty(settings, state.company.own).filter(([k]) => k !== 'defence'), defend = settings.team?.defence?.on !== false; this.note('ottoline', 'does', `reads the figures of ${state.company.name}`);
    let files = []; if (this.box) files = await this.box.caseFiles(state.company.name).catch((e) => { this.note('ottoline', 'snag', `Box: ${e.message}`); return []; });
    const own = state.company.own, w = own ? await this.books(files) : await this.easel();
    const canUse = duty.filter(([, m]) => (m.needs !== 'files' || files.length) && (m.needs !== 'web' || this.bench.web)), facts = this.bench.tools(), wanted = [];
    const dispatch = async ({ specialist, task }) => {
      const member = Object.fromEntries(canUse)[specialist]; if (!member) throw new Error(`${specialist} is not on duty. On duty: ${canUse.map(([k]) => k).join(', ')}`);
      const seat = (state.team[specialist] = { ...state.team[specialist], doing: 'working', task }); this.note('ottoline', 'sends', `${member.name}: ${task}`);
      try {
        const before = this.agents[specialist] ? [] : Object.values(state.findings).filter((f) => f.by === specialist), agent = (this.agents[specialist] ??= hire(specialist, member, { bench: this.bench, mind: this.mind, till: this.till, settings, note: (...a) => this.note(...a), finish: proofed(finishFindings(specialist, { book: this.book, findings: state.findings, gauge: (e) => this.gauge(e) }), (r) => [...r.findings.flatMap((f, i) => ['title', 'says', 'question'].map((k) => ({ where: `finding ${i + 1}`, text: f[k], near: [f.amount, ...f.evidence], put: (t) => { f[k] = t; } }))), ...r.holds.map((t, i) => ({ where: 'what holds', text: t, put: (x) => { r.holds[i] = x; } }))], this.reader(specialist, (wrong) => { for (const w of wrong) { const f = state.findings[`${specialist}-${/\d+/.exec(w.where)?.[0]}`]; if (f) (f.doubts ??= []).push(`${w.ref}: ${w.why}`); } })), cap: (settings.limit * 0.65) / Math.max(1, canUse.length) }));
        const r = await agent.work(`${this.context(w)}\n\nYour part, from Ottoline: ${task}${before.length ? `\n\nBefore a break in the work you had already handed in these. What you hand in now replaces them, so hand in again whatever still stands:\n${before.map((f) => `\n${f.title}\n${f.says}\nSize: ${f.amount}. Rests on: ${f.evidence.join(', ')}. Question: ${f.question}`).join('\n')}` : ''}`); seat.doing = 'done'; seat.holds = r.holds; seat.not_done = r.not_done; seat.note = r.note; return r;
      } catch (e) {
        seat.doing = 'stopped'; seat.note = e.message; const left = Object.values(state.findings).filter((f) => f.by === specialist); if (e.code || !left.length) throw e;
        throw new Error(`${e.message} What they had handed in by then stands, but they did not finish with it. Check it yourself before you keep any of it:\n${left.map((f) => `\n${f.id}: ${f.title}\n${f.says}\nQuestion: ${f.question}${f.doubts ? `\nThe source checker doubts: ${f.doubts.join('; ')}` : ''}`).join('\n')}`);
      } finally { this.saved(); }
    };
    const lead = new Agent({
      mind: this.mind, till: this.till, name: 'Ottoline', effort: settings.leadEffort ?? 'medium', model: MODELS.strong, turns: 18, note: (k, t) => this.note('ottoline', k, t),
      system: `${VOICE}\n\nYou lead the examination. You do not do the specialists’ work. You decide what this company’s accounts need, write each specialist a brief that is specific to this company, read what comes back, send weak work back, have the defence answer what is left, and choose what the owner sees. Two or three findings that hold are worth more than eight that might.\n\n${RULES}`,
      tools: [
        { name: 'dispatch', description: 'Sends one specialist to work and waits for what they hand in. Send several at once by calling this several times in one go. Give each a brief about this company: which quarters, which figures, which filings, what puzzles you. Specialists cannot see each other’s work or yours.', input_schema: obj({ specialist: { type: 'string', enum: canUse.map(([k]) => k) }, task: str('The brief, three to six sentences') }, ['specialist', 'task']), say: (i) => `sends out the ${crew[i.specialist].name.toLowerCase()}`, run: dispatch },
        { name: 'send_back', description: 'Sends a specialist back to their work with what is wrong or missing. They remember all of it. What they hand in then replaces what they handed in before.', input_schema: obj({ specialist: { type: 'string', enum: canUse.map(([k]) => k) }, why: str('What is wrong, missing or worth following further') }, ['specialist', 'why']), say: (i) => `sends the ${crew[i.specialist].name.toLowerCase()} back`, run: ({ specialist, why }) => { if (!this.agents[specialist]) throw new Error('They have not been out yet. Use dispatch.'); return dispatch({ specialist, task: why }); } },
        ...(defend ? [{ name: 'hear_the_defence', description: 'Has the defence answer the findings you mean to keep. Every finding in the report must have been answered. Call it once your list is settled.', input_schema: obj({ findings: list('Finding ids') }, ['findings']), say: (i) => `asks the devil’s advocate about ${i.findings.length} findings`, run: async ({ findings }) => {
          for (const id of findings) if (!state.findings[id]) throw new Error(`There is no finding ${id}.`); wanted.splice(0, 99, ...findings); const seat = (state.team.defence = { doing: 'working', task: `Answer ${findings.length} findings` });
          try { const a = (this.agents.defence ??= hire('defence', crew.defence, { bench: this.bench, mind: this.mind, till: this.till, settings, note: (...x) => this.note(...x), finish: proofed(finishDefence({ book: this.book, findings: state.findings, wanted: () => wanted }), (r) => r.cases.map((c) => ({ where: `the defence of ${c.finding}`, text: c.says, near: state.findings[c.finding].evidence, put: (t) => { c.says = t; } })), this.reader('defence')) })), r = await a.work(`${this.context(w)}\n\nAnswer each of these findings:\n${findings.map((id) => { const f = state.findings[id]; return `\n${id}: ${f.title}\n${f.says}\nIt rests on: ${[f.amount, ...f.evidence].map((x) => this.line(x)).join('; ')}`; }).join('\n')}`); seat.doing = 'done'; return r; } catch (e) { seat.doing = 'stopped'; seat.note = e.message; throw e; } finally { this.saved(); }
        } }] : []),
        ...(own ? ['ask_ledger', 'open_case_file', 'sum'] : ['figures', 'sum', 'filings', 'search_filing', 'quote', ...(this.bench.web ? ['search_web', 'read_page', 'quote_page'] : [])]).map((n) => ({ name: n, ...facts[n] })),
      ],
      finish: proofed(this.reportTool(defend), (r) => [['the opening', 'opening'], ['the kindest story', 'kindest'], ['what comes next', 'next']].map(([where, k]) => ({ where, text: r[k], put: (t) => { r[k] = t; } })).concat(r.keep.map((x) => ({ where: `why ${x.finding} matters`, text: x.matters, put: (t) => { x.matters = t; } }))).concat(r.keep.filter((x) => x.despite).map((x) => ({ where: `why ${x.finding} is kept`, text: x.despite, put: (t) => { x.despite = t; } }))), this.reader('ottoline')),
    });
    const report = await lead.work(`${this.context(w)}\n\nThe reader is ${READERS[settings.reader] ?? READERS.investor}\n${own ? 'This is a private set of books, not a listed company. The owner wants to know what in it deserves a second look.' : `Anything worth less than ${settings.materiality}% of a quarter’s sales is too small to raise, unless what matters about it is not its size.`}\n${focus ? `The owner asks you to look at this first: ${focus}\n` : ''}${settings.rules?.length ? `The owner’s standing instructions:\n${settings.rules.map((r) => `- ${r}`).join('\n')}\n` : ''}${past.length ? `What the owner has already ruled on for this company:\n${past.map((p) => `- "${p.title}": ${p.ruling}${p.why ? ` (${p.why})` : ''}`).join('\n')}\nDo not raise something they called explained or not important again unless the figures have moved. Say what became of anything they wanted watched.\n` : ''}${files.length ? `The owner put these files in the case folder: ${files.map((f) => f.name).join(', ')}.` : 'There are no private case files.'}\n\nOn duty:\n${canUse.map(([k, m]) => `- ${k} (${m.name}): ${m.does}`).join('\n')}\n\n${own ? this.list() : `The filed figures by quarter, in millions of dollars:\n${this.table()}`}\n\nWhat the standard tests, run by code, say:\n${state.tests.map((t) => `${t.test}: ${t.result}. ${t.detail ?? t.why}${t.result === 'stands out' && t.usual ? ` The same check stands out in ${t.usual.odd} of ${t.usual.ran} other companies.` : ''}`).join('\n')}\n\n${own ? '' : `The latest filings:\n${w.company.filings.filter((f) => /^(10-|8-K|DEF 14A|NT )/.test(f.form)).slice(0, 14).map((f) => `${f.id} ${f.form}${f.items ? ` (${f.items})` : ''} filed ${f.filed}`).join('\n')}`}${resumed ? this.soFar() : ''}\n\nLook at the figures and decide what is needed here. Not everyone has to be sent.`);
    state.report = report; this.note('ottoline', 'does', 'finishes the report');
    try { state.plain = await plainWords(state, { mind: this.mind, till: this.till, book: this.book, note: (k, t) => this.note('ottoline', k, t) }); this.note('ottoline', 'does', 'puts it in plain words'); } catch (e) { this.note('ottoline', 'snag', `The plain version could not be written: ${e.message}`); }
    return report;
  }
  /** An examination that was cut short goes on from the work already handed in. */
  soFar() { const f = Object.values(this.state.findings); return `\n\nThis examination was cut short and is now going on. Specialists you sent before no longer remember it, and what they handed in stands:\n${Object.entries(this.state.team).map(([k, t]) => `${k}: ${t.doing}. ${t.note ?? ''}`).join('\n')}\n${f.map((x) => `\n${x.id}: ${x.title}\n${x.says}\nQuestion: ${x.question}${x.defence ? `\nThe defence (${x.defence.weight}): ${x.defence.says}` : ''}`).join('\n')}\n\nSend out only those whose work is still missing and needed.`; }
  context(w) { if (this.state.company.own) return `These are the private books of ${this.state.company.name}, in ${this.state.company.unit ?? 'an unstated currency'}. The files are in Box. Today is ${new Date().toISOString().slice(0, 10)}.\n${this.list()}`; return `The company is ${w.company.name} (${w.company.ticker}), ${w.company.trade}. Its year ends ${w.company.yearEnd?.replace(/(..)(..)/, '$2/$1 (day/month)')}. Today is ${new Date().toISOString().slice(0, 10)}. The newest quarter filed ended ${this.state.easel.ends.at(-1)}.${this.settings.sisters?.length ? ` The owner wants it compared with: ${this.settings.sisters.join(', ')}.` : ''}`; }
  reader(who, doubt) { return { mind: this.mind, till: this.till, book: this.book, note: (k, t) => this.note(who, k, t), doubt }; }
  /** How large an amount is beside a quarter's sales, so that nobody has to guess what is too small to raise. */
  gauge(e) { const s = this.book.entries[this.state.easel?.lines.find((l) => l.key === 'sales')?.quarter.at(-1)]; return s?.value > 0 && e.unit === s.unit ? `${((Math.abs(e.value) / s.value) * 100).toFixed(1)}%` : undefined; }
  line(id) { const e = this.book.entries[id]; return `${id} ${e.label} = ${e.text ? `“${e.text.slice(0, 200)}”` : `${e.value} ${e.unit}`}`; }
  /** The owner's own books: every list of entries in the case folder, laid out and tested by code. */
  async books(files) {
    if (!this.box) throw new Error('These books live in Box. Connect Box, or switch it on in Settings.'); if (!files.length) throw new Error(`There is nothing in the case folder yet. Put spreadsheets or papers in Box, under Ottoline / ${this.state.company.name} / Case files.`);
    const found = await findLedger(this.bench, files); Object.assign(this.state, { papers: files.map(({ id, name }) => ({ id, name })), ledger: null, tests: [] }, found ? layOut(found, this.book, this.bench.money) : {}); this.saved(); return null;
  }
  list() { const l = this.state.ledger; return `Files: ${this.state.papers.map((f) => `${f.name} (id ${f.id})`).join(', ')}.${l ? `\nCode found one list of ${l.rows} entries, adding to ${l.total} ${l.unit}, in ${l.files.map((f) => f.name).join(', ')}. Its columns: ${Object.entries(l.map).map(([k, v]) => `${k} is "${v}"`).join(', ')}. Dates: ${l.dates}.` : '\nCode found no list of entries, so someone must open the files.'}`; }
  table() { const m = (id) => { const e = this.book.entries[id]; return e ? `${e.unit === '%' ? `${e.value.toFixed(1)}%` : Math.round(e.value / 1e6)} [${id}]` : '–'; }; return [`line | ${this.state.easel.ends.map(monthOf).join(' | ')}`, ...this.state.easel.lines.map((l) => `${l.label} | ${l.quarter.map(m).join(' | ')}`)].join('\n'); }

  reportTool(defend) {
    const { state, book } = this;
    return {
      name: 'hang_report', description: 'Finishes the examination. Choose the findings the owner should see, strongest first for this reader. Every other finding goes in set_aside with the reason. Two specialists may have found one thing: keep the better account and set the other aside.', say: () => 'writes the report',
      input_schema: obj({ opening: str('What you would say to the owner first, in three or four sentences: is the surface sound, and where would you look? References after any figure.'), keep: { type: 'array', items: obj({ finding: str('Finding id'), matters: str('One sentence on why it matters to this reader'), despite: str('Only if the defence said that it explains the finding, or that the finding is wrong: why you keep it all the same, in one or two sentences, with what you checked. References after any figure') }, ['finding', 'matters']) }, set_aside: { type: 'array', items: obj({ finding: str('Finding id'), why: str('One sentence') }, ['finding', 'why']) }, kindest: str('The one innocent story that would explain most of this, and what would show it to be true. Two or three sentences.'), not_looked_at: list('What this examination did not cover'), next: str('What to look at when the next filing comes, in one or two sentences') }, ['opening', 'keep', 'set_aside', 'kindest', 'not_looked_at', 'next']),
      run: (r) => {
        const all = Object.keys(state.findings), placed = [...r.keep, ...r.set_aside].map((x) => x.finding), lost = all.filter((id) => !placed.includes(id)), wrong = placed.filter((id) => !state.findings[id]);
        if (wrong.length) throw new Error(`There is no finding ${wrong.join(', ')}.`); if (lost.length) throw new Error(`Say what becomes of ${lost.join(', ')}: keep it or set it aside.`); if (new Set(placed).size < placed.length) throw new Error('A finding is there twice.');
        const bare = defend ? r.keep.filter((k) => !state.findings[k.finding].defence) : []; if (bare.length) throw new Error(`The defence has not been heard on ${bare.map((b) => b.finding).join(', ')}.`);
        const beaten = defend ? r.keep.filter((k) => ['explains it', 'the finding is wrong'].includes(state.findings[k.finding].defence.weight) && !k.despite?.trim()) : []; if (beaten.length) throw new Error(`The defence answered ${beaten.map((b) => `${b.finding} (“${state.findings[b.finding].defence.weight}”)`).join(', ')}. Set it aside, send it back to be put right, or check the defence yourself and say in “despite” why it does not settle the matter.`);
        const seen = r.keep.flatMap(({ finding }) => { const f = state.findings[finding]; return [f.amount, ...f.evidence, ...refsIn(f.defence?.says ?? '')]; });
        for (const [where, t] of [['the opening', r.opening], ['the kindest story', r.kindest], ['what comes next', r.next], ...r.keep.map((k) => [`why ${k.finding} matters`, k.matters]), ...r.keep.filter((k) => k.despite).map((k) => [`why ${k.finding} is kept`, k.despite])]) { checkText(t, seen, book, where); const m = ACCUSES.exec(t); if (m) throw new Error(`${where} says "${m[0]}". State what the figures show and leave the judgement to the reader.`); }
        return { ...r, at: new Date().toISOString() };
      },
    };
  }

  /** A conversation with the owner about this company. She can look things up, and change how she works when asked to. */
  async talk(words, { chat = [], change, begin, guest = false }) {
    const own = this.state.company.own; if (own) await this.books(await this.box?.caseFiles(this.state.company.name) ?? []); else if (!this.state.easel) await this.easel(); const { state, settings } = this, t = this.bench.tools(), f = Object.values(state.findings);
    const a = new Agent({
      mind: this.mind, till: this.till, name: 'Ottoline', effort: 'low', turns: guest ? 5 : 7, note: (k, x) => k !== 'says' && this.note('ottoline', k, x), tools: [...(own ? (guest ? ['ask_ledger', 'sum'] : ['ask_ledger', 'open_case_file', 'take_cell', 'sum']) : ['figures', 'find_lines', 'sum', 'filings', 'search_filing', 'read_filing', 'quote', ...(this.bench.web ? ['search_web', 'read_page', 'quote_page'] : [])]).map((n) => ({ name: n, ...t[n] })),
        ...(guest ? [] : [{ name: 'change_settings', description: 'Changes how you work, only when the owner asks for it. add_rule keeps a standing instruction in their words.', input_schema: obj({ reader: { type: 'string', enum: Object.keys(READERS) }, materiality: { type: 'number', description: 'Percent of a quarter’s sales' }, sisters: list('Tickers to compare with'), switch_on: list('Specialist keys'), switch_off: list('Specialist keys'), add_rule: str('A standing instruction') }), say: () => 'changes how she works', run: change },
        { name: 'begin_examination', description: 'Starts a new examination of this company after this reply, only when the owner asks for one. It costs real money.', input_schema: obj({ focus: str('What to look at first') }), say: () => 'gets ready for another examination', run: begin }])],
      finish: { name: 'answer', description: 'Your answer to the owner. It ends your turn.', input_schema: obj({ text: str('The answer, usually two to five sentences. References after every figure.') }, ['text']), say: () => 'answers', run: ({ text }) => { checkText(text, [], this.book, 'your answer'); const m = ACCUSES.exec(text.replace(/“[^”]*”|"[^"]*"/g, '')); if (m) throw new Error(`Your answer says "${m[0]}". State what the figures show.`); return text; } },
      system: `${VOICE}\n\nAnswer in everyday words, as if to someone who has never read a set of accounts, and explain any term of accounting you need. You are talking with ${guest ? 'a visitor, not the owner,' : 'the owner'} about ${state.company.name}. ${guest ? 'They can read your report but cannot change how you work. Answer only about this company’s accounts and how you examined them, in two to four short sentences. Most answers are already in your findings. ' : ''}Answer from the evidence and look things up when you need to. If they ask for something outside your work, say so in a sentence.\n\n${RULES}`,
    });
    const r = await a.work(`${this.context(own ? null : await this.bench.who())}${own ? '' : `\n\nThe filed figures by quarter, in millions of dollars:\n${this.table()}`}\n\n${state.report ? `Your report: ${state.report.opening}\n\nFindings kept:\n${state.report.keep.map(({ finding }) => { const x = state.findings[finding]; return `${x.title}\n${x.says}\nThe defence (${x.defence?.weight ?? 'not heard'}): ${x.defence?.says ?? ''}\n${guest ? '' : `The owner’s ruling: ${state.rulings?.[finding]?.ruling ?? 'none yet'}`}`; }).join('\n\n')}` : f.length ? 'The examination did not finish.' : 'You have not examined this company yet.'}${guest ? '' : `\n\nSettings: reader ${settings.reader}, too small under ${settings.materiality}% of a quarter’s sales, compared with ${settings.sisters?.join(', ') || 'whoever fits'}. Specialists: ${Object.entries(crewOf(settings)).map(([k, m]) => `${k} (${m.name}, ${settings.team?.[k]?.on === false ? 'off' : 'on'})`).join(', ')}.`}\n\n${chat.length ? `Earlier in this conversation:\n${chat.slice(-10).map((c) => `${c.who === 'owner' ? (guest ? 'Visitor' : 'Owner') : 'You'}: ${c.text}`).join('\n')}\n\n` : ''}The ${guest ? 'visitor' : 'owner'} says: ${words}`);
    return r;
  }
}
