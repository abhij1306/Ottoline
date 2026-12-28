// Ottoline's workspace is one conversation. You hand her a company, a file or a question; she says what she looks at, sends
// her agents, and lays what she finds in front of you. Everything a button does can also be asked for in words.
import { $, S, hooks, act, ask, bare, book, canvas, chart, chip, day, entry, h, here, MARK, moment, month, num, paras, put, q, quiet, sign, slip, tell, TESTS, today, told, worth } from './evidence.js';
import { still, sweep } from './sweep.js';
import { casework } from './case.js';

// ---------- names and small words
/** The SEC writes many names in capitals. */
const title = (c) => c.called ?? S.studio?.companies.find((x) => x.cik === c.cik)?.called ?? (/[a-z]/.test(c.name ?? '') ? c.name : (c.name ?? '').replace(/[A-Z']{2,}/g, (w) => (w.length < 4 && !/^(INC|CO|THE|AND|OF|NEW|LTD|OIL|GAS|AIR|SUN|ONE|BUY|BIG|RED|BOX)$/.test(w) ? w : w[0] + w.slice(1).toLowerCase())).replace(/\b(And|Of|The)\b/g, (w, _, i) => (i ? w.toLowerCase() : w)).replace(/ \/[A-Z]{2,3}\/?$/i, '')).replace(/,? (Inc|Corp|Corporation|Ltd|PLC)\.?$/i, '').split(', payments')[0];
const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'], many = (n, one, more = `${one}s`) => `${COUNT[n] ?? num(n)} ${n === 1 ? one : more}`, low = (t) => t[0].toLowerCase() + t.slice(1);
const copy = (text, words = 'Copied.') => act(async () => { await navigator.clipboard.writeText(text); tell(words); });
const fold = (label, body, open) => h('details', { open }, h('summary', label), body), lines = (list) => h('ul', list.map((x) => h('li', x)));
/** A sentence cut in two near its middle, for reports written before the halves were chosen. */
const halves = (t) => { const w = t.split(' '), at = w.map((_, i) => Math.abs(w.slice(0, i).join(' ').length - t.length / 2)), i = Math.max(1, at.indexOf(Math.min(...at))); return [w.slice(0, i).join(' '), w.slice(i).join(' ')]; };

// ---------- two sides set against each other
const hero = (a, b, sub = [], ...rows) => { const long = a.length > 30 || b.length > 30 ? ' long' : ''; return h('section.sides', h('h2', { class: `big l${long}` }, a, h('span', { style: 'font-size:0' }, ' ')), h('p', { class: `big r${long}` }, b), sub[0] || sub[1] ? [h('p.sub.l', sub[0]), h('p.sub.r', sub[1])] : null, rows); };
/** The exact figure for a payment, and a rounded one for a large company. */
const shown = (e) => (e.unit === 'days' ? `${Math.round(e.value)} days` : S.exam?.company.own && MARK[e.unit] && Math.abs(e.value) < 1e8 ? `${sign(e.value)}${MARK[e.unit]}${num(Math.abs(e.value), e.value % 1 ? 2 : 0)}` : worth(e));
/** `each`: every row is drawn to its own scale, because the rows measure different things. */
function pairs(list, B = book(), each = false) {
  const rows = list.map((x) => ({ ...x, a: B[x.left], b: B[x.right] })).filter((x) => x.a && x.b), figure = (e) => typeof e.value === 'number', bars = rows.filter((x) => figure(x.a) && figure(x.b) && x.a.unit === x.b.unit), most = {}, size = (e) => Math.abs(e.value); for (const x of bars) most[x.a.unit] = Math.max(most[x.a.unit] ?? 0, size(x.a), size(x.b));
  const spoken = (e, is, side) => { const m = moment(e); return h(`div.${side}.say.heard`, h('small', is), m.words, h('div', m.button, h('button.link', { type: 'button', onclick: () => slip(e.id, B) }, 'Source'))); };
  const half = (e, is, side, top, _ = (is = String(is ?? '').replace(/^Number (?=[A-Z]*\d)/, 'Transaction '))) => e.heard ? spoken(e, is, side) : h('button', { type: 'button', 'data-id': e.id, class: `${side} ${figure(e) ? 'num' : 'say'}`, 'aria-label': `${is}: ${figure(e) ? shown(e) : e.text}. See where this came from`, onclick: () => slip(e.id, B) }, top ? h('i', { class: e.value < 0 ? 'minus' : '', style: `--w:${Math.max(1.2, (size(e) / top) * 100).toFixed(1)}%` }) : null, figure(e) ? [h('strong', shown(e)), h('small', is)] : [h('small', is), h(e.note ? 'span.say-it' : 'q', e.text.length > 230 ? `${e.text.slice(0, 220).replace(/\s\S*$/, '')} …` : e.text.replace(/\s*\|\s*/g, ' '))]);
  return rows.map((x, i) => { if (x.b.heard && rows[i - 1]?.b === x.b) return h('div.pair', half(x.a, x.left_is, 'l', 0), h('div.r.say', h('small', 'In the same sentence'))); const top = !bars.includes(x) ? 0 : each ? Math.max(size(x.a), size(x.b)) || 1 : most[x.a.unit]; return h('div.pair', half(x.a, x.left_is, 'l', top), half(x.b, x.right_is, 'r', top)); });
}

/** A rule from the owner's papers on the left, word for word, and the payments that do not follow it on the right. */
const passage = (e) => [e.before ? h('span', `… ${e.before} `) : null, h('mark', e.text), e.after ? h('span', ` ${e.after} …`) : null];
function ruled(t, B, bare) {
  const p = t.sides, said = B[t.rule];
  const top = hero(p.first, p.second, [p.left, p.right], h('div.rule', h('button.l', { type: 'button', 'aria-label': `The rule: ${said.text}. See where this came from`, onclick: () => slip(t.rule, B) }, h('p', passage(said)), h('small', said.label.split(': ')[0])),
    h('div.r', p.items.filter((x) => B[x.id]).map((x) => h('button', { type: 'button', onclick: () => slip(x.id, B) }, h('strong', shown(B[x.id])), h('small', x.is))), p.more ? h('p', `and ${num(p.more)} more`) : null))); if (bare) return top;
  return [top, h('section.read', h('p.what', p.what), three(p.matters, p.innocent, p.question), h('div.acts', h('button.go', { type: 'button', onclick: copy(p.question, 'The question is copied.') }, 'Copy the question')))];
}

/** What was said about one subject: who and when on the left, the words on the right. */
const quoted = (x, B) => h('section.sides.quotes', h('h2.big.l', 'On the call', h('span', { style: 'font-size:0' }, ' ')), h('p.big.r', `about ${x.about}`), x.rows.filter((r) => B[r.id]?.heard).map((r) => { const e = B[r.id], m = moment(e); return h('div.pair', h('div.l.num', h('strong', r.at), h('small', r.who.replace(/^./, (c) => c.toUpperCase()))), h('div.r.say.heard', m.words, h('div', m.button, h('button.link', { type: 'button', onclick: () => slip(e.id, B) }, 'Source')))); }));
/** What was filed on the left; what was said on the call, or was not, on the right. */
function called(t, B) {
  const p = t.sides, rest = (t.same ?? []).filter((x) => !p.pairs.some((y) => y.right === x.right && y.left === x.left)); return [hero(p.first, p.second, [p.left, p.right], pairs(p.pairs, B)),
    h('section.read', h('p.what', p.what), three(p.matters, p.innocent, p.question), h('div.acts', h('button.go', { type: 'button', onclick: copy(p.question, 'The question is copied.') }, 'Copy the question')), rest.length ? h('details.same', h('summary', `Hear the ${low(COUNT[rest.length] ?? num(rest.length))} ${rest.length === 1 ? 'figure that matches' : 'figures that match'}`), h('section.sides', pairs(rest, B))) : null)];
}

// ---------- what she found
const DECIDE = { 'Ask them': 'I’ll ask them', Explained: 'It’s explained', 'Keep watching': 'Keep an eye on it', 'Not important': 'Not important' };
/** Quick checks run in seconds without AI. Each one that stands out names its two sides, so it is shown like any finding. */
const rare = (t) => (t.test === 'The earnings call' ? 0.02 : t.usual ? t.usual.odd / t.usual.ran : 0.5), quick = (e) => (e?.report ? [] : (e?.tests ?? []).filter((t) => t.result === 'stands out' && t.sides).sort((a, b) => rare(a) - rare(b)));
const often = (t) => (t.usual ? `${t.usual.odd ? `${t.usual.odd} in ${t.usual.ran}` : `None of ${t.usual.ran}`} companies` : '');
/** What the numbered circles stand for. */
const cases = (e) => (e?.report ? e.report.keep.map((k) => ({ id: k.finding, title: e.plain?.findings[k.finding]?.headline ?? e.findings[k.finding].title, question: e.plain?.findings[k.finding]?.question ?? bare(e.findings[k.finding].question), small: e.rulings?.[k.finding] ? DECIDE[e.rulings[k.finding].ruling] : e.findings[k.finding].after ? 'Looked at again' : '' })) : quick(e).map((t) => ({ id: t.test, title: `${t.sides.first} ${t.sides.second}`, question: t.sides.question, small: often(t) })));
const choose = (id) => { S.finding = id; S.deep = null; S.settings = false; draw(); $('#case')?.scrollIntoView({ block: 'start' }); };
/** A word of accounting is explained the first time it comes up. A judgement on the whole reads better after its reasons. */
const PART = /^This explains (part|all|most) of it\. (.+)$/s, reasons = (t) => { const m = PART.exec(t ?? ''); return m ? `${m[2]} So this explains ${m[1]} of it.` : t; };
const three = (matters, innocent, question) => { const seen = new Set(), t = (x) => h('p', told(x, null, seen)); return h('div.three', h('div', h('h3', 'Why it matters'), t(matters)), innocent ? h('div', h('h3', 'A normal explanation'), t(reasons(innocent))) : null, h('div', h('h3', 'What to ask'), t(question))); };
const doubt = (id) => h('button', { type: 'button', onclick: () => { const t = $('#talk'), n = cases(S.exam).findIndex((x) => x.id === id) + 1; if (!t) return; t.value = `I doubt finding ${n}, because `; t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }, 'Challenge this');
function finding(id) {
  const e = S.exam, k = e.report.keep.find((x) => x.finding === id), f = e.findings[id]; if (!k || !f) return h('p.her', 'I took that finding out of the report.');
  const p = e.plain?.findings[f.id], own = S.studio.owner, rule = e.rulings?.[f.id], question = p?.question ?? bare(f.question), B = book(), [a, b] = p?.first ? [p.first, p.second] : halves(p?.headline ?? f.title), can = own || S.studio.answers;
  const decide = (x) => act(async () => { const why = $('#why')?.value ?? ''; e.rulings = await ask('rule', { id: e.id, finding: f.id, ruling: rule?.ruling === x ? '' : x, why }); draw(); tell(rule?.ruling === x ? 'Decision removed.' : { Explained: 'I will not raise it again unless the number changes.', 'Ask them': 'It is in your list of questions.', 'Keep watching': 'I will come back to it next time.', 'Not important': 'I will leave things like this out for this company.' }[x]); });
  return [hero(a, b, p?.pairs ? [p.left, p.right] : [], p?.pairs ? pairs(p.pairs) : B[f.amount] ? [h('p.sub.l', B[f.amount].label), h('p.sub.r', h('button.link', { type: 'button', onclick: () => slip(f.amount) }, shown(B[f.amount])))] : null),
    h('section.read', f.after ? h('p.after', h('b', `I looked at this again on ${day(f.after.at)}. ${{ stands: 'It still stands. ', changed: 'It changed. ' }[f.after.outcome] ?? ''}`), told(f.after.why)) : null, h('p.what', p?.what ?? told(f.says.split(/\n+/)[0])), three(p?.matters ?? told(k.matters), p?.innocent ?? (f.defence ? told(f.defence.says) : null), question),
      h('div.acts', h('button.go', { type: 'button', onclick: copy(question, 'The question is copied.') }, 'Copy the question'), can ? doubt(id) : null, own ? [S.studio.rulings.map((x) => h('button', { type: 'button', 'aria-pressed': String(rule?.ruling === x), onclick: decide(x) }, DECIDE[x])), h('label.why', 'Note', h('input#why', { value: rule?.why ?? '', maxlength: 400 }), q('I remember your decision and note. I won’t raise an explained thing again unless the numbers change.'))] : null),
      h('details', { open: S.deep === f.id, ontoggle: (ev) => { S.deep = ev.currentTarget.open ? f.id : null; } }, h('summary', 'See the full working and its sources'), h('div.deep', h('p.how', `Found by the ${(S.studio.crew[f.by]?.name ?? f.by).toLowerCase()}. Press `, h('span.ref', 'i'), ' for the source.'), paras(f.says), f.chart ? chart(f.chart) : null, (f.doubts ?? []).map((d) => h('p', h('b', 'The source checker still doubts one source. '), told(d))), f.defence ? [h('h4', 'The explanation finder says'), paras(f.defence.says)] : null, k.despite ? [h('h4', 'Why I kept it'), paras(k.despite)] : null, h('h4', 'The exact question'), h('p', told(f.question)), checker(f))))];
}
/** Anyone may try to get a wrong number past the check that every finding went through. */
const checker = (f) => { const t = h('textarea', { rows: 5, maxlength: 1500, 'aria-label': 'The finding, to change' }, bare(f.says)), out = h('p.verdict', { role: 'status' }); return h('details', h('summary', 'Test me: change a number'), t, h('button', { type: 'button', onclick: act(async () => { const { bad } = await ask(`check?id=${S.exam.id}&finding=${f.id}&text=${encodeURIComponent(t.value)}`); out.textContent = bad.length ? `Refused. Nothing in the evidence supports ${bad.join(', ')}.` : 'Passed. Every number matches the evidence.'; out.className = `verdict ${bad.length ? 'no' : 'yes'}`; }) }, 'Check it'), out); };
function quickOne(id) {
  const f = quick(S.exam).find((x) => x.test === id), p = f.sides, u = f.usual; if (f.rule) return ruled(f, book()); if (f.call) return called(f, book());
  return [hero(p.first, p.second, [p.left, p.right], pairs(p.pairs)), h('section.read', h('p.what', p.what, u ? [' ', h('b', u.odd ? `Only ${u.odd} of ${u.ran} other companies show this.` : `None of ${u.ran} other companies shows this.`), q('I ran the same check on a sample of US companies of all sizes. The rarer it is, the more it is worth asking about.')] : null), three(p.matters, p.innocent, p.question),
    h('div.acts', (S.studio.owner || S.studio.answers) && !S.exam.ledger ? h('button.go', { type: 'button', onclick: () => say(WHY, null, id) }, WHY) : null, h('button', { type: 'button', onclick: copy(p.question, 'The question is copied.') }, 'Copy the question'), (S.studio.owner || S.studio.answers) && !S.exam.ledger ? doubt(id) : null), h('details', h('summary', 'How I worked this out'), h('div.deep', h('p', f.asks), h('p', f.detail), f.figures?.length ? lines(f.figures.map((x) => book()[x]).filter(Boolean).map((x) => [`${x.label}: ${worth(x)} `, chip(x.id)])) : null)))];
}

// ---------- who did what: her request on the left, what came back on the right
const crewName = (k) => (k === 'ottoline' ? 'Ottoline' : (S.studio.crew[k]?.name ?? k));
/** Working names stay in the log: a finding is called by its number, and a refused step says so. */
const plainly = (t) => String(t ?? '').replace(/\b[a-z]+\d*-(\d)\b(?!\d|-)/g, (m, n) => (S.exam?.findings?.[m] ? 'one finding' : m)).replace(/^(?:hand in|rest case|report): /, 'a check refused it: ');
/** The first sentence of a brief is what she wanted to know. */
const gist = (t) => { const all = plainly(bare(t)).replace(/ \(\d{10}-[\d-]+\)/g, '').split(/(?<=[a-z)\d][.?!]) (?=[A-Z])/), s = all.find((x) => /^(Find|Ask|Establish|Trace|Compare|Work out|Check|Look|Explain|Set it|Test|Confirm|Rebuild|Take|Read|Hold|See)\b/.test(x)) ?? all[0]; return s.length > 170 ? `${s.slice(0, 165).replace(/[\s,;:]\S*$/, '')} …` : s; };
/** The log up to the report. Saving to Box or writing plain words later is not part of the examination. */
function logOf(e) { const done = Date.parse(e.report?.at ?? ''), end = e.log.findIndex((l, i) => i && Date.parse(l.at) > done && Date.parse(l.at) - Date.parse(e.log[i - 1].at) > 180000); return end > 0 ? e.log.slice(0, end) : e.log; }
/** What each agent was asked and how far it has come, at one moment of the examination. */
function crewAt(e, log, at) {
  const names = Object.fromEntries(Object.entries(S.studio.crew).map(([k, m]) => [m.name.toLowerCase(), k])), out = new Map(), seat = (k) => { if (!out.has(k)) out.set(k, { k, asks: [], steps: [], snags: 0 }); return out.get(k); };
  for (const l of log) {
    if (Date.parse(l.at) > at) break;
    if (l.kind === 'tells') { if (l.to) seat(l.to).asks.push({ short: l.text }); } else if (l.kind === 'sends') { const [who, ...task] = today(l.text).split(': '), k = names[who.toLowerCase()] ?? names[who.toLowerCase().replace(/^the /, '')], x = k && seat(k); if (x) { const last = x.asks.at(-1); if (last?.short && !last.long) last.long = task.join(': '); else x.asks.push({ short: gist(task.join(': ')), long: task.join(': ') }); } } else if (l.who !== 'ottoline' && l.who !== 'owner') { const x = seat(l.who); if (l.kind === 'snag') x.snags++; else x.steps.push(l); x.last = l; }
  }
  if (out.has('defence') && !out.get('defence').asks.length) out.get('defence').asks.push({ short: 'Look for a normal explanation of every finding.' });
  return [...out.values()];
}
let play = null;
function work(e) {
  const log = logOf(e), live = e.status === 'working', t0 = Date.parse(log[0]?.at ?? e.started), t1 = Math.max(Date.parse(log.at(-1)?.at ?? e.started), t0 + 1000), board = h('div.board'), foot = h('p.foot'), kept = new Set(e.report?.keep.map((k) => k.finding) ?? []);
  const show = (at) => {
    const end = at >= t1, seats = crewAt(e, log, at), seen = log.filter((l) => Date.parse(l.at) <= at), said = seen.filter((l) => l.kind === 'tells' && !l.to || l.kind === 'hears').slice(-2);
    put(board, said.map((l) => h('p.aside', l.kind === 'hears' ? 'I read what you said, and take it from here.' : told(l.text))), seats.map((x) => {
      const made = Object.values(e.findings ?? {}).filter((f) => f.by === x.k), over = /hands in|rests the case|finishes its explanations/.test(x.last?.text ?? ''), t = e.team?.[x.k], busy = live ? t?.doing === 'working' : !over && !end, n = made.length, open = S.seat === x.k;
      return h('div', { class: `seat${open ? ' open' : ''}` }, h('p.l', x.asks[0]?.short, x.asks.length > 1 ? h('small', `Sent back ${x.asks.length === 2 ? 'once' : `${x.asks.length - 1} times`}: ${gist(x.asks.at(-1).long ?? x.asks.at(-1).short)}`) : null),
        h('button.r', { type: 'button', 'aria-expanded': String(open), onclick: () => { S.seat = open ? null : x.k; show(at); } }, h('b', h('i', { class: busy ? 'on' : '' }), crewName(x.k)), h('span', busy ? plainly(today(x.last?.text ?? 'starts')) : t?.doing === 'stopped' && !over ? 'did not finish' : x.k === 'defence' ? 'answered every finding' : `${n ? `${many(n, 'finding')}${e.report ? `, ${((c) => (c ? `${num(c)} kept` : 'none kept'))(made.filter((f) => kept.has(f.id)).length)}` : ''}` : 'nothing to raise'}`, h('small', `${num(x.steps.length)} steps${x.snags ? `, ${x.snags} sent back by a check` : ''}`))),
        open ? h('div.inside', h('p', S.studio.crew[x.k]?.does), made.length ? [h('h4', 'What it found'), lines(made.map((f) => `${f.title}${e.report ? (kept.has(f.id) ? '' : ' (dropped)') : ''}`))] : null, t?.note && !busy ? [h('h4', 'Its note to me'), h('p', told(t.note))] : null, h('h4', 'What it did'), h('ol', x.steps.slice(-40).map((l) => h('li', told(plainly(today(l.text)))))), x.asks.at(-1)?.long ? [h('h4', 'What I asked for, in full'), h('p', told(plainly(x.asks.at(-1).long)))] : null) : null);
    }));
    const n = seen.length; foot.textContent = `${num(n)} steps${end ? `, ${num(Object.keys(e.book ?? {}).length)} pieces of evidence` : ''}, ${num(seen.filter((l) => l.kind === 'snag').length)} times a check made them redo work`;
  };
  const stop = () => { clearInterval(play); play = null; b.textContent = 'Watch it again'; show(t1); }, start = () => { let at = t0; b.textContent = 'Stop'; clearInterval(play); play = setInterval(() => { at += (t1 - t0) / 400; show(at); if (at >= t1 || !board.isConnected) stop(); }, 100); }, b = h('button.go', { type: 'button', onclick: () => (play ? stop() : start()) }, 'Watch it again');
  show(live ? Infinity : t1);
  return [h('section.crew', h('div.names', h('h3.l', 'I asked'), h('h3.r', 'My agents')), board), h('div.under-crew', live ? (S.studio.owner ? h('button', { type: 'button', onclick: act(async () => { await ask('stop', {}); tell('I stop after the current step.'); }) }, 'Stop') : null) : [b, q('The real log, played in 40 seconds.')], foot, S.studio.owner && e.spent?.usd ? h('p', `${live ? 'Cost so far' : 'It cost'} $${e.spent.usd.toFixed(2)}`) : null)];
}

// ---------- everything else she can lay out
const callOf = (e) => (e?.tests ?? []).find((t) => t.test === 'The earnings call'), HEAR = 'Listen to their latest call', SAID = 'What did they say on the call?';
const allQuestions = () => { const e = S.exam, all = cases(e), mine = e.report ? all.filter((x) => e.rulings?.[x.id]?.ruling === 'Ask them') : []; return mine.length ? mine : all; };
/** What is already written about one finding, whether agents or the quick checks found it. */
const said = (id) => { const e = S.exam, t = quick(e).find((x) => x.test === id); if (t) return { title: `${t.sides.first} ${t.sides.second}`, ...t.sides }; const p = e.plain?.findings[id]; return p ? { title: p.headline, ...p } : null; };
const LISTS = {
  innocent: () => cases(S.exam).map((x) => said(x.id)).filter((x) => x?.innocent).map((x) => [h('b', `${x.title}. `), reasons(x.innocent)]),
  rules: () => (S.exam.tests ?? []).filter((t) => /^Rule: /.test(t.test)).map((t) => [h('b', `${t.test.slice(6).replace(/^./, (c) => c.toUpperCase())}. `), t.detail ?? t.why, ' ', t.rule ? chip(t.rule) : null]),
  dropped: () => (S.exam.report?.set_aside ?? []).map((x) => [h('b', `${S.exam.findings[x.finding]?.title}. `), told(x.why)]),
  fine: () => (S.exam.report ? Object.values(S.exam.team).flatMap((t) => t.holds ?? []).map((x) => told(x)) : (S.exam.tests ?? []).filter((t) => t.result === 'holds').map((t) => [h('b', `${TESTS[t.test] ?? t.test}. `), told(t.detail)])),
  unchecked: () => (S.exam.report ? S.exam.report.not_looked_at.map((x) => told(x)) : (S.exam.tests ?? []).filter((t) => t.result === 'could not run').map((t) => [h('b', `${TESTS[t.test] ?? t.test}. `), t.why])),
};
function picker(r) {
  const at = h('p.start'); if (S.exam?.company.own) return at; const c = S.exam.company.cik;
  ask(`rivals?cik=${c}`).then((list) => put(at, list.filter((x) => x.ticker !== r.rival?.ticker).slice(0, 3).map((x) => h('button', { type: 'button', onclick: () => say(`Compare with ${x.name}`, x.ticker) }, `Compare with ${x.name}`)), r.rival ? h('button', { type: 'button', onclick: () => say('Compare with a year ago') }, 'Compare with a year ago') : null)).catch(() => {}); return at;
}
/** One thing laid under what she says. */
function laid(x, B) {
  const e = S.exam;
  if (x.what === 'finding') return e.report ? finding(x.finding) : quickOne(x.finding);
  if (x.what === 'beside') { const r = x.beside; return [hero(r.first, r.second, [r.left, r.right], pairs(r.rows.map((y) => ({ ...y, left_is: y.label, right_is: y.label })), B, true)), h('section.read', h('div.three.two', h('div', h('h3', 'A normal explanation'), h('p', r.innocent)), h('div', h('h3', 'What to ask'), h('p', r.question))), picker(r))]; }
  if (x.what === 'because') return h('div.because', hero(x.first, x.second, [], pairs([x], B)));
  if (x.what === 'case') return S.cases[x.id] ? work1.card(S.cases[x.id]) : null;
  if (x.what === 'rule') return ruled(x.rule, B);
  if (x.what === 'said') return quoted(x, B);
  if (x.what === 'call') { const t = x.call ?? callOf(e); return t?.sides ? called(t, B) : h('section.read', h('p', 'I have not listened to a call yet.')); }
  if (x.what === 'numbers') { const box = h('div.laid'), again = () => { put(box, canvas(again)); requestAnimationFrame(() => { if (!S.at) S.aim?.(S.finding && e.findings?.[S.finding] ? [e.findings[S.finding].amount, ...e.findings[S.finding].evidence] : null); }); }; again(); return box; }
  if (x.what === 'work') return e.log?.length ? work(e) : h('section.read', h('p', 'I have not examined this company yet. The quick checks are code, so no agent worked on them.'));
  if (x.what === 'company') { const c = x.company; return h('section.read.card', h('h3', title(c)), c.odd.length ? lines(c.odd) : h('p', `All ${c.ran} checks passed.`), h('p.start', h('button.go', { type: 'button', onclick: () => open(c.ticker) }, `Open ${title(c)}`))); }
  if (x.what === 'questions') { const list = allQuestions(); return h('section.read.card', h('ol', list.map((y) => h('li', y.question))), h('p.start', h('button.go', { type: 'button', onclick: copy(list.map((y, i) => `${i + 1}. ${y.question}`).join('\n\n'), 'The questions are copied.') }, list.length === 1 ? 'Copy it' : `Copy all ${list.length}`))); }
  if (x.what === 'findings') return h('section.read.card', h('ol.items', cases(e).map((y, i) => h('li', h('button', { type: 'button', onclick: () => choose(y.id) }, h('b', i + 1), y.title, h('small', y.small))))));
  if (x.what === 'settings') return h('section.read', h('button', { type: 'button', onclick: toSettings }, 'Open the settings'));
  const list = LISTS[x.what]?.() ?? []; return h('section.read.card', list.length ? lines(list) : h('p', 'Nothing.'));
}
const toSettings = () => { S.settings = true; draw(); scrollTo(0, 0); };

// ---------- what she asks you to approve
function approve(x, live) {
  const c = here(), left = S.studio.left ?? 99, button = (label, run, note) => h('div.approve', h('p', note), live ? h('button.go', { type: 'button', disabled: !!S.studio.job && x.what === 'examine', onclick: act(async () => { await run(); }) }, label) : null);
  if (x.what === 'examine') return left < 1 ? h('div.approve', h('p', h('b', 'Today’s AI allowance is used up. '), `It opens again at ${new Date(new Date().setUTCHours(24, 0, 0, 0)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. The quick checks still work.`))
    : button(x.id ? 'Carry on' : 'Send them', async () => { const r = await ask('examine', { cik: c.cik, focus: x.focus ?? '', id: x.id }); S.id = r.id; S.said[key()] = []; await refresh(true); scrollTo(0, 0); }, [h('b', x.id ? 'Shall I carry on from where I stopped?' : S.exam?.report ? 'Shall I examine it again?' : 'Shall I send my agents to find out why?'), ` About 5 to 10 minutes. Usually $2 to $4 of AI, never over $${Math.min(S.studio.settings.limit, Math.floor(left * 10) / 10)}.`, x.focus ? ` I start with: ${x.focus}` : '']);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone, done = async (t) => { await refresh(false); tell(t); };
  if (x.what === 'daily_check') return x.at ? button(`Check every day at ${x.at}`, async () => { await ask('schedule', { on: true, at: x.at, zone }); await done(`I check every day at ${x.at}, your time.`); }, 'I look at the list of new filings once a day. It uses no AI.') : button('Stop the daily check', async () => { await ask('schedule', { on: false }); await done('Nothing runs by itself now.'); }, 'After this, nothing runs by itself.');
  const parts = [x.a_run && `$${x.a_run} for one examination`, x.a_day && `$${x.a_day} a day`].filter(Boolean).join(' and '); return button('Allow it', async () => { await ask('save', { ...(x.a_run && { limit: x.a_run }), ...(x.a_day && { daily: x.a_day }) }); await done(`I may now spend ${parts}.`); }, `I may then spend at most ${parts}.`);
}

// ---------- the conversation
const her = (...x) => h('div.her', h('i.face', { 'aria-hidden': 'true' }), h('div.says', x)), me = (t) => h('p.me', t);
const key = () => (S.look ? `look-${S.look.company.cik ?? S.look.company.name}` : S.cik) ?? 'none', mine = () => (S.said[key()] ??= []);
/** Something she lays out as a part of the opening, without being asked. */
const link = (t, words) => h('button.link', { type: 'button', onclick: () => say(words) }, t);
function opening(e) {
  const name = title(e.company ?? here() ?? {}), own = S.studio.owner && !S.look, out = [], put1 = (k, stamp, make) => out.push({ k, stamp, make }), list = cases(e), on = list.some((x) => x.id === S.finding) ? S.finding : list[0]?.id, pays = e.company?.own, L = e.ledger;
  put1('ask', `${e.id}${e.focus}`, () => me(`Check ${pays && S.look ? 'this list of payments' : name}.${e.focus ? ` ${e.focus}` : ''}`));
  if (e.status === 'working') { put1('live', `${e.log?.length}|${S.seat}|${S.studio.job?.stop}`, () => h('div', her(h('p.lead', e.log?.some((l) => l.kind === 'sends') ? 'My agents are at work. Tell me anything I should know meanwhile.' : 'I am reading the figures and deciding who to send.')), e.log?.length ? work(e) : null)); return out; }
  if (pays && !L && e.company.dropped) { put1('wait', e.papers.length, () => h('div', hero('I have read your papers', 'now I need the payments'), h('section.read', h('p.what', e.papers.some((p) => /\.(csv|tsv|xlsx)$/i.test(p.name)) ? `I found no list of payments in ${e.papers.map((p) => p.name).join(', ')}. The first row needs headings such as Date, Supplier and Amount, with one payment on each row below.` : `You gave me ${e.papers.map((p) => p.name).join(', ')}. Add a list of payments, with headings such as Date, Supplier and Amount, and I hold every payment against them.`)))); put1('dig', 1, () => dig(e)); return out; }
  if (pays && !L && !e.report) { put1('wait', e.papers?.length, () => h('div', hero('I am waiting', 'for your files'), h('section.read', h('p.what', e.papers?.length ? `In the folder: ${e.papers.map((p) => p.name).join(', ')}. I can read these, but found no list of payments.` : 'Give me payments, invoices or contracts: spreadsheets, PDFs or Word files. I keep them in your Box.'), own ? h('p.start', filePicker('Choose a file'), boxDoor('Open the Box folder')) : null))); return out; }
  const tests = e.tests ?? [], ran = tests.filter((t) => t.result !== 'could not run').length, plain = tests.filter((t) => t.result === 'stands out' && !t.sides), older = S.look ? [] : S.studio.exams.filter((x) => x.cik === S.cik), n = list.length, at = list.findIndex((x) => x.id === on);
  const asked = own || key() !== S.landed, rows = e.easel || L ? readings(e) : [], seats = e.report ? crewAt(e, logOf(e), Infinity) : [];
  if (!asked) out.length = 0;
  put1('found', `${e.id}|${n}|${on}|${S.more}|${list.map((x) => x.small).join()}`, () => h('div.open', h('div.asks', h('p.lead', pays ? (S.look ? `This list has ${num(L.rows)} payments.` : `${/^UK /.test(name) ? 'The ' : ''}${name} made ${num(L?.rows ?? 0)} payments.`) : `${name} filed ${num(rows.length)} figures I can check.`, ' ', h('span', 'What doesn’t fit?')),
    h('div.tally', h('p.count', { 'aria-hidden': 'true' }), h('div.nums', n ? list.map((x, i) => h('button', { type: 'button', title: x.title, 'aria-label': `Finding ${i + 1}: ${x.title}`, 'aria-current': String(x.id === on), onclick: () => choose(x.id) }, i + 1)) : null, h('span', n ? `${many(n, 'thing')} ${n === 1 ? 'needs' : 'need'} explaining` : plain.length ? 'A few things are worth a look' : 'Nothing needs a question')))),
    h('div.crewline', seats.length ? seats.map((x) => { const made = Object.values(e.findings ?? {}).filter((f) => f.by === x.k), kept = made.filter((f) => e.report.keep.some((k) => k.finding === f.id)).length; return h('button', { type: 'button', 'data-k': x.k, title: S.studio.crew[x.k]?.does, onclick: () => { S.more = 1; S.seat = x.k; draw(); $('.crew')?.scrollIntoView({ block: 'center' }); } }, h('b', crewName(x.k)), h('small', { 'data-end': x.k === 'defence' ? 'looked for a normal explanation of each' : made.length ? `found ${made.length}, ${kept} held up` : 'found nothing' }, '')); }) : h('div.checks', h('div.squares', { 'aria-hidden': 'true' }, tests.filter((t) => t.result !== 'could not run').map((t) => h('i', { class: t.result === 'stands out' ? 'odd' : '', title: `${t.asks}` }))), h('p', { 'data-end': `${ran} checks. ${((bad) => (bad ? `${num(ran - bad)} fit, ${num(bad)} ${bad === 1 ? 'does' : 'do'} not.` : 'All fit.'))(tests.filter((t) => t.result === 'stands out').length)}${tests.length > ran ? ` ${COUNT[tests.length - ran] ?? num(tests.length - ran)} more could not run.` : ''}` })))));
  put1('case', `${e.id}|${on}|${JSON.stringify([e.rulings?.[on], e.findings?.[on]?.after])}|${S.studio.answers}`, () => h('div#case', on ? (e.report ? finding(on) : quickOne(on)) : hero(`I ran ${ran} checks`, plain.length ? 'and nothing stands out much' : 'and everything fits'), at >= 0 && at < n - 1 ? h('p.next', h('button', { type: 'button', onclick: () => choose(list[at + 1].id) }, h('b', `Next: `), list[at + 1].title)) : null));
  if (!e.report && (S.look || !own)) put1('dig', `${e.papers?.length}|${S.studio.investigates}|${worked(e)?.at}|${S.cases[e.company.cik]?.status}`, () => dig(e));
  if (e.report) put1('did', `${e.id}|${S.more}|${S.seat}`, () => { const steps = logOf(e).length, back = logOf(e).filter((l) => l.kind === 'snag').length; return h('div', her(h('p', `I sent ${low(many(seats.length, 'agent'))}. They took ${num(steps)} steps, and my checks made them redo work ${back === 1 ? 'once' : `${num(back)} times`}. `, h('button.link', { type: 'button', 'aria-expanded': String(!!S.more), onclick: () => { S.more = S.more ? 0 : 1; draw(); } }, S.more ? 'Hide their work' : 'See each step'), '. ', h('a', { href: `/api/file?exam=${e.id}&kind=docx`, download: '' }, 'Download the report'), ' or ', h('a', { href: `/api/file?exam=${e.id}&kind=csv`, download: '' }, 'all the evidence'), '.')), S.more ? work(e) : null); });
  const row = (x) => [h('b', `${TESTS[x.test] ?? x.test}. `), told(x.detail ?? x.why), x.rows?.length && L ? h('div.pays', x.rows.slice(0, 4).map((k) => L.entries.find((y) => y.k === k)).filter(Boolean).map((y) => h('button', { type: 'button', onclick: () => entry(y) }, h('b', worth({ value: y.a, unit: L.unit })), y.w || 'no name', h('small', `${y.d ? day(y.d) : 'no date'}${y.r ? `, number ${y.r}` : ''}`)))) : null];
  if (!e.report && plain.length) put1('plain', plain.length, () => h('section.read.card', h('h3', n ? 'Also worth a look' : 'Worth a look'), lines(plain.map(row))));
  put1('rest', `${e.id}|${older.length}|${e.filed?.length}|${!!S.studio.job}`, () => { const lists = [['dropped', 'dropped', 'What did you drop?'], ['fine', 'found fine', 'What was in order?'], ['unchecked', 'could not check', 'What could you not check?']].map(([k, t, w]) => [LISTS[k]().length, t, w]).filter(([c]) => c), phrase = (c, t) => { const n = `${low(COUNT[c] ?? num(c))} ${c === 1 ? 'thing' : 'things'}`; return t === 'found fine' ? `found ${n} in order` : `${t} ${n}`; };
    return her(h('p', lists.map(([c, t, w], i) => [i ? (i === lists.length - 1 ? ' and ' : ', ') : 'I ', link(phrase(c, t), w)]), lists.length ? '. ' : '', own && LISTS.rules().length ? [link(`I hold every new file against ${low(COUNT[LISTS.rules().length] ?? num(LISTS.rules().length))} ${LISTS.rules().length === 1 ? 'rule' : 'rules'} from your papers`, 'Which rules do you keep?'), '. '] : null, e.report ? h('b', 'These are questions to ask, not proof of anything wrong.') : null),
      own && e.report && !e.plain?.findings[on]?.pairs && n ? h('p', h('button', { type: 'button', disabled: !!S.studio.job, onclick: act(async () => { await ask('explain', { id: e.id }); await refresh(false); tell('I am writing it. It takes about a minute.'); }) }, 'Put this in plain words')) : null); });
  if (own && !e.report) put1('offer', `${e.status}|${!!S.studio.job}|${S.studio.left}|${S.focus ?? ''}`, () => her(e.status === 'stopped' ? h('p', `I stopped before the end. ${e.problem} What my agents found so far is kept.`) : null, approve({ what: 'examine', id: e.status === 'stopped' && Object.keys(e.findings ?? {}).length ? e.id : undefined }, true)));
  return out;
}
const worked = (e) => S.studio.cases.find((c) => c.id === e.company.cik), DIG = 'Investigate ', REAL = 'Check real payments against the rules', THROUGH = 'Send the agents through my files';
/** What her agents can do next with what is on the page, and what that takes. */
function dig(e) {
  const c = e.company, name = title(c), had = worked(e) || S.cases[c.cik]?.status === 'done', can = had || S.studio.investigates, papers = (e.papers ?? []).filter((p) => !e.ledger?.files?.some((f) => f.id === p.id)), go1 = h('button.go', { type: 'button', onclick: () => say(c.dropped ? THROUGH : `${DIG}${name}`) }, had ? 'Open the case file' : c.dropped ? 'Send the agents' : `${DIG}${name}`), off = 'My agents have used up what they may spend today. Try again tomorrow.';
  if (!c.dropped) return h('section.read.card.dig', h('div', h('h3', had ? `I have investigated ${name}` : 'Shall I find out what is behind this?'), h('p', had ? 'It is ready to read and to download.' : can ? 'Three agents go back through three years of reports, about a minute. You get a case file to download.' : off)), can ? h('p.start', go1) : null);
  return h('section.read.card.dig', h('div', h('h3', had ? 'My agents have been through your files' : papers.length ? 'Shall I hold every payment against your papers?' : 'Have a contract or a set of rules?'), h('p', had ? 'It is ready to read and to download.' : papers.length ? `I have ${papers.map((p) => p.name).join(', ')}. ${can ? 'It takes my agents about a minute.' : off}` : `Add it, and I hold every payment against it. ${can ? 'Or send my agents through the payments alone.' : off}`), h('p.how', 'I hold your files in memory for an hour and never save them. Only when my agents work does their text go to the AI, Claude.')), h('p.start', can && papers.length ? go1 : null, filePicker('Add a file', '.mine'), can && !papers.length ? go1 : null, h('button', { type: 'button', onclick: () => work1.forget(c.cik) }, 'Forget my files')));
}
/** Every line she read, in the order it was filed: payments, or a company's figures by quarter. */
function readings(e) {
  if (e.ledger) return e.ledger.entries.map((x) => ({ id: x.k, name: x.w || x.t || 'no name', sum: worth({ value: x.a, unit: e.ledger.unit }) }));
  const seen = new Set(), out = []; e.easel?.ends.forEach((_, i) => { for (const l of e.easel.lines) { const id = l.quarter[i], v = e.book?.[id]; if (!v || seen.has(id)) continue; seen.add(id); out.push({ id, name: `${l.label}, ${month(v.end ?? e.easel.ends[i])}`, sum: worth(v) }); } }); return out;
}
/** Which of those lines a figure on the page rests on: a payment by its row in the file, a sum by its parts. */
const roots = (id, B, deep = 0) => { const e = B[id]; if (!e) return []; if (/^B/.test(id) && e.key) { const [f, , cell] = e.key.split('|'); return [`${f}|${(cell ?? '').replace(/\D/g, '')}`]; } return [id, ...(deep < 4 ? (e.from ?? []).filter((x) => typeof x === 'string').flatMap((x) => roots(x, B, deep + 1)) : [])]; };
const swept = new Set(); let finish = null;
/** She goes through it all in front of you, once for each case. A press, a key or a scroll takes you to the end. */
function perform() {
  const e = S.exam, k = `${key()}|${e?.id ?? ''}`, stage = $('#case > .sides'), count = $('.count'), line = $('.crewline'); if (!e || !stage || !count) return; const ends = () => { for (const x of line.querySelectorAll('.squares i')) x.classList.add('in'); for (const x of line.querySelectorAll('[data-end]')) x.textContent = x.dataset.end; $('.open').classList.add('landed'); };
  if (swept.has(k) || still()) { ends(); return; } swept.add(k); const rows = readings(e); if (rows.length < 8) { ends(); return; } const B = book(), to = new Map(), have = new Set(rows.map((r) => r.id));
  for (const b of stage.querySelectorAll('[data-id]')) { const el = b.querySelector('i') ?? b; for (const id of roots(b.dataset.id, B)) if (have.has(id) && !to.has(id)) to.set(id, el); }
  const steps = e.report ? logOf(e).filter((l) => l.kind === 'does' && l.who !== 'ottoline') : [], by = Object.groupBy ? Object.groupBy(steps, (l) => l.who) : steps.reduce((o, l) => ({ ...o, [l.who]: [...(o[l.who] ?? []), l] }), {}), checks = (e.tests ?? []).filter((t) => t.result !== 'could not run' && t.asks);
  const tick = (n, at) => { count.textContent = `${num(n)} of ${num(rows.length)} read`; for (const b of line.querySelectorAll('[data-k]')) { const l = by[b.dataset.k]; if (l && at < 1) b.lastChild.textContent = plainly(today(l[Math.min(l.length - 1, Math.floor(at * l.length))].text)); } const c = line.querySelector('.checks'), i = Math.min(checks.length - 1, Math.floor(at * checks.length)); if (c && checks.length) { c.firstChild.childNodes.forEach((x, j) => x.classList.toggle('in', at >= 1 || j < i)); if (at < 1) c.lastChild.textContent = checks[i].asks; } };
  const quit = (ev) => { if (!ev || ev.type !== 'keydown' || ev.key !== 'Tab') finish?.(); }, off = () => { finish = null; for (const x of ['wheel', 'keydown', 'touchmove']) removeEventListener(x, quit); ends(); }; for (const x of ['wheel', 'keydown', 'touchmove']) addEventListener(x, quit, { passive: true });
  document.fonts.ready.then(() => { if (stage.isConnected) finish = sweep(stage, rows, to, tick, off); });
}
/** What was said, by you and by her, with what she laid out. The owner's is kept with the company; a visitor's stays on this page. */
function spoken() {
  const c = here(), kept = S.studio.owner && !S.look ? (c?.chat ?? []) : [], all = [...kept, ...mine()].sort((a, b) => (a.at < b.at ? -1 : 1)), last = all.findLast((x) => x.ask), out = [];
  for (const n of (S.studio.owner && !S.look && c?.news) || []) out.push({ k: `news${n.id}`, stamp: 1, make: () => her(h('p', 'New: ', h('a', { href: n.url, target: '_blank', rel: 'noreferrer' }, `a ${n.form} report`), ` was filed on ${day(n.filed)}. I have not examined it yet.`)) });
  for (const x of all) { const k = `${x.at}${x.who}`; if (x.who === 'owner' || x.who === 'me') { out.push({ k, stamp: `${x.during === S.studio.job?.id && x.during}`, make: () => h('div', me(x.text), x.during && x.during === S.studio.job?.id ? h('p.seen', S.exam?.log?.some((l) => l.kind === 'hears' && l.at > x.at) ? 'Read' : 'I read this before my next step') : null) }); continue; }
    out.push({ k, stamp: `${x === last}|${x === last && S.studio.job?.id}|${(x.show ?? []).map((y) => (y.what === 'work' ? S.seat : y.what === 'case' ? ((c) => `${c?.status}|${c?.logged}|${S.lane[y.id]}|${c?.boxed?.length}`)(S.cases[y.id]) : y.what === 'finding' ? JSON.stringify([S.exam?.rulings?.[y.finding], S.exam?.findings?.[y.finding]?.after]) : '')).join()}`, make: () => h('div', { class: (x.show ?? [])[0]?.what === 'because' ? 'first' : '' }, x.text ? her(String(x.text).split(/\n+/).map((t) => h('p', told(t, x.book))), x.ask ? approve(x.ask, x === last) : null) : null, (x.show ?? []).map((y) => h('div.shown', laid(y, x.book)))) }); }
  return out;
}
const nodes = new Map(); let shownFor;
/** Draws what changed and leaves the rest alone, so that an open fold or a half-dragged line stays as it is. */
function draw() {
  top(); if (S.settings) { nodes.clear(); $('#talkbar').hidden = true; if (!$('#main .plainp')?.contains(document.activeElement)) settings(); return; } const k = `${key()}|${S.id}`; if (shownFor !== k) { nodes.clear(); shownFor = k; }
  const job = S.studio.job, busy = S.busy === key() || (job?.kind === 'talk' && job.cik === S.cik && !S.look), list = S.exam ? [...opening(S.exam), ...spoken()] : [{ k: 'first', stamp: 1, make: first }];
  if (busy) list.push({ k: 'doing', stamp: JSON.stringify(S.steps ?? job?.steps), make: () => her(h('p.doing', (S.steps ?? job?.steps ?? []).slice(-6).map((s) => h('span', s.who === 'ottoline' ? '' : h('b', `${crewName(s.who)} `), step(s.text))), h('i.dots', { role: 'status', 'aria-label': 'Working on it' }, h('i'), h('i'), h('i')))) });
  const want = list.map(({ k, stamp, make }) => { const old = nodes.get(k); if (old?.stamp === String(stamp)) return old.el; const el = h('div.turn', make()); nodes.set(k, { stamp: String(stamp), el }); return el; }), m = $('#main');
  want.forEach((el, i) => { if (m.children[i] !== el) m.insertBefore(el, m.children[i] ?? null); }); while (m.children.length > want.length) m.lastChild.remove(); composer(busy); if (S.exam && S.exam.status !== 'working' && $('.open:not(.landed):not(.on)')) { $('.open').classList.add('on'); perform(); }
}
/** What can be asked next. These are free, so she answers them at once. */
/** The finding on the page, when a look into the filings could explain it. */
const why1 = () => { const e = S.exam, l = quick(e), t = l.find((x) => x.test === S.finding) ?? l[0]; return t && !e.ledger && !t.call && !t.rule && (S.studio.owner || S.studio.answers) ? t.test : null; };
const TRYME = ['Check Tesla', 'Check Etsy', 'Check GameStop'], tryme = () => { const l = S.studio.cases.filter((c) => !c.own).slice(0, 3).map((c) => `${DIG}${title(c)}`); return [...l.slice(0, 2), ...(S.studio.sample && (S.studio.investigates || S.studio.cases.some((c) => c.own)) ? [REAL] : []), ...l.slice(2), ...TRYME.filter((t) => !l.some((x) => x.slice(DIG.length) === t.slice(6)))].slice(0, 4); }, fresh = () => !S.studio.owner && key() === S.landed && !mine().length;
function chips(busy) {
  if (!busy && fresh()) return innerWidth < 600 ? tryme().slice(0, 3) : tryme();
  const e = S.exam, d = e?.report, own = e?.company?.own; if (busy || !e || e.status === 'working') return []; const q1 = why1(), go1 = !d && e.company && !worked(e) && S.studio.investigates && !S.cases[e.company.cik] ? (e.company.dropped ? THROUGH : own ? null : `${DIG}${title(e.company)}`) : null, list = [go1, q1 && !mine().some((x) => x.text === WHY) ? WHY : null, own ? (e.ledger ? 'Draw the payments' : null) : 'Show me the numbers', own ? null : callOf(e)?.sides ? (d || callOf(e).result === 'holds' ? SAID : 'What did they say about cash?') : S.studio.hears && !S.look ? HEAR : null, own ? null : S.rivals?.[0] ? `Compare with ${S.rivals[0].name}` : 'Compare with a year ago', cases(e).length > 1 ? 'Give me every question to ask' : null]; if (d?.keep.length && e.plain) list.push('Could it all be normal?'); else if (!d && cases(e).length) list.push('Why does it matter?'); while (list.filter(Boolean).length > 4) list.pop(); return list.filter(Boolean);
}
const filePicker = (label, cls = '') => { const i = h('input', { type: 'file', accept: `.csv,.tsv,.xlsx,.pdf,.docx,.txt,.md${S.studio.hears ? ',.mp3,.m4a,.wav' : ''}`, multiple: !S.studio.owner, 'aria-label': 'Give me a file', onchange: () => { if (i.files.length) take(...i.files); i.value = ''; } }); return h(`label.file${cls}`, label, i); };
/** The same requests, short enough to stand side by side on a phone. */
const SHORT = { [REAL]: 'Payments vs rules', [THROUGH]: 'Send the agents', 'Show me the numbers': 'Numbers', 'Draw the payments': 'Payments', 'Give me every question to ask': 'Questions', 'Could it all be normal?': 'Normal?', 'Why does it matter?': 'So what?', 'Compare with a year ago': 'Year ago', 'Listen to their latest call': 'Hear the call', 'What did they say on the call?': 'The call', 'What did they say about cash?': 'About cash' };
function composer(busy) {
  const at = $('#talkbar'), e = S.exam, live = e?.status === 'working', old = $('#talk'), typed = old?.value ?? '', had = document.activeElement === old, own = S.studio.owner, small = innerWidth < 600; at.hidden = false;
  const hold = live ? (small ? 'Tell me something' : 'Tell me something while I work') : !e ? 'Name a company' : fresh() ? (small ? 'Name a company' : 'Your turn. Name a company you know, or ask me about these payments') : small ? 'Ask, or name a company' : own ? 'Ask me anything, tell me what to do, or name a company to check' : 'Ask me about this, or name a company to check', stamp = `${hold}|${busy}|${chips(busy)}|${key()}`;
  if (at.dataset.stamp === stamp) return; at.dataset.stamp = stamp;
  const t = h('input#talk', { maxlength: own ? 2000 : 400, autocomplete: 'off', placeholder: hold, 'aria-label': 'Message to Ottoline' }); t.value = typed; const next = small ? chips(busy).filter((x, i, all) => all.length < 4 || !(x.startsWith('Compare') || x === 'Why does it matter?')) : chips(busy);
  put(at, next.length ? h('div.starts', fresh() ? filePicker(small ? 'My own files' : 'Check my own payments', '.mine') : null, next.map((x) => h('button', { type: 'button', class: x === WHY || x === THROUGH || (x.startsWith(DIG) && !fresh()) ? 'go' : '', onclick: () => (x === WHY ? say(WHY, null, why1()) : say(x)) }, small ? SHORT[x] ?? x.replace(/^Compare with /, 'vs ') : x))) : null, h('form', { onsubmit: (ev) => { ev.preventDefault(); const words = t.value.trim(); if (words) { t.value = ''; say(words); } } }, filePicker(h('span', '+'), '.plus'), t, h('button.go', { disabled: busy }, busy ? 'Working' : 'Send')));
  if (had) t.focus();
}
/** Adds her answer, or your words, to what is on this page. */
const add = (who, text, x = {}) => mine().push({ who, text, at: new Date().toISOString(), ...x });
const down = () => requestAnimationFrame(() => [...document.querySelectorAll('.me')].at(-1)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }));
/** Plain questions that the filed figures answer by themselves. Only these exact kinds: anything that needs judgement is not answered here. */
const THEM = '(?:they|it|(?:the|this|that) (?:company|business|firm))', PLAIN = [
  ['net_income', new RegExp(`^(?:(?:is|are|was|were) ${THEM} (?:still |actually )?(?:(?:losing|making) (?:any )?(?:money|a profit|a loss)|profitable|in profit)|(?:do|does|did) ${THEM} (?:make|lose) (?:any )?(?:money|a profit|a loss)|how much (?:profit|money) (?:do|does|did) ${THEM} (?:make|lose)|what (?:is|was|are|were) (?:the|their|its) (?:net |latest )?(?:profits?|income|earnings|loss))$`, 'i')],
  ['sales', new RegExp(`^(?:(?:are|is) (?:the |their |its )?(?:sales|revenues?) (?:still )?(?:growing|falling|shrinking|rising|up|down)|(?:is|are) ${THEM} (?:still )?(?:growing|shrinking)|how (?:big|large) (?:is|are) ${THEM}|how much (?:do|does|did) ${THEM} sell|what (?:is|was|are|were) (?:the|their|its) (?:latest )?(?:sales|revenues?))$`, 'i')],
  ['cash', new RegExp(`^(?:how much (?:cash|money) (?:do|does|did) ${THEM} (?:have|hold)(?: left)?|(?:is|are) ${THEM} (?:running out of|burning(?: through)?|short of) (?:cash|money)|(?:do|does) ${THEM} have (?:enough |any )?(?:cash|money)(?: left)?)$`, 'i')],
  ['debt', new RegExp(`^(?:how much (?:debt )?(?:do|does|did) ${THEM} (?:owe|have in debt|have|borrow)|how much debt (?:is there|do they have|does it have)|(?:do|does) ${THEM} have (?:a lot of |much |any )?debt|(?:is|are) ${THEM} in debt)$`, 'i')]];
function figured(w, e) {
  const key = PLAIN.find(([, re]) => re.test(w))?.[0], L = Object.fromEntries((e.easel?.lines ?? []).map((l) => [l.key, l])), B = e.book ?? {}, at = (k, i) => { const id = L[k]?.quarter.at(-1 - i), v = B[id]; return v && { id, v, n: v.value, s: `${worth({ ...v, value: Math.abs(v.value) })} [${id}]`, when: month(v.end) }; }; if (!key) return null;
  const now = at(key, 0), old = at(key, 4), show = [{ what: 'numbers' }]; if (key === 'debt') { const parts = Object.keys(L).filter((k) => /debt|borrow/.test(k)).map((k) => [L[k].label, at(k, 0)]).filter(([, x]) => x); return { text: parts.length ? `At ${parts[0][1].when} the filing shows ${parts.map(([l, x]) => `${x.s} of ${l.toLowerCase()}`).join(' and ')}.` : 'I found no line for debt in the latest filing. It may have none, or name it in a way I do not know, so look in the filing before you rely on this.' }; }
  if (!now) return { text: 'The latest filing gives no such figure under a name I know.' };
  if (key === 'net_income') { const all = L.net_income.quarter.map((id) => B[id]).filter(Boolean), bad = all.filter((v) => v.value < 0).length; return { text: `${now.n < 0 ? 'It lost' : 'It made a profit of'} ${now.s} in the quarter to ${now.when}.${old ? ` A year before it ${old.n < 0 ? 'lost' : 'made'} ${old.s}.` : ''} ${bad ? `It lost money in ${bad === all.length ? 'every one' : low(COUNT[bad] ?? bad)} of the last ${low(COUNT[all.length] ?? all.length)} quarters.` : `It made money in all of the last ${low(COUNT[all.length] ?? all.length)} quarters.`}`, show }; }
  if (key === 'sales') { const g = old?.n > 0 ? (now.n / old.n - 1) * 100 : null; return { text: `Sales were ${now.s} in the quarter to ${now.when}.${g === null ? '' : ` That is ${Math.abs(g).toFixed(1)}% ${g < 0 ? 'less' : 'more'} than the ${old.s} of a year before.`}`, show }; }
  const flow = at('cash_from_operations', 0); return { text: `It held ${now.s} in cash at the end of ${now.when}${old ? `, against ${old.s} a year before` : ''}.${flow ? ` Day-to-day business ${flow.n < 0 ? 'used' : 'brought in'} ${flow.s} in the quarter to ${flow.when}.` : ''}`, show };
}
/** Requests that code alone can meet. They cost nothing and work when the AI allowance is used up. Anything else goes to her. */
const PAST = /^(?:a year ago|last year|itself.*|its (?:own )?past|the year before)$/i;
async function atOnce(words, ticker) {
  const w = words.replace(/[.?!]+$/, '').trim(), e = S.exam, show = (what, text = '') => ({ text, show: [{ what }] }), n = (k) => LISTS[k]().length; let m;
  if ((m = /^(?:please )?(?:check|open|look up|try|examine)\s+(.{2,60})$/i.exec(w)) && !/^(it|this|that|again|the|if|whether|why|how|finding|every|all)\b/i.test(m[1])) { const [hit] = await ask(`find?words=${encodeURIComponent(m[1])}`); if (hit) { await open(hit.ticker); return 'gone'; } }
  if (!e || !(e.report || e.easel || e.ledger)) { const [hit] = await ask(`find?words=${encodeURIComponent(w)}`); if (hit) { await open(hit.ticker); return 'gone'; } return e ? null : { text: 'The SEC has no US-listed company by that name. Try its ticker, such as NVDA.' }; }
  if (!e.company.own && (m = /^(?:compare|set)\s+(?:it |this |them |the company )?(?:with|to|beside|against)\s+(.{2,40})$/i.exec(w))) { const past = PAST.test(m[1]), hit = past ? null : ticker ? { ticker } : (await ask(`find?words=${encodeURIComponent(m[1])}`))[0]; if (past || hit) { const r = await ask(`beside?cik=${e.company.cik}&rival=${past ? '' : hit.ticker}`), far = r.beside.apart; return { text: `${far ? `${many(far, 'measure')} ${far === 1 ? 'is' : 'are'} far apart.` : 'They look much alike.'} The widest gap first.`, show: [r], book: r.book }; } }
  if (/^(?:show|give|draw)(?: me)? (?:the |all )?(?:numbers|figures|payments|quarters)$/i.test(w)) return show('numbers');
  if (!e.company.own && PLAIN.some(([, re]) => re.test(w))) { const x = e.report ? await ask(`easel?cik=${e.company.cik}`) : e, a = figured(w, x); if (a) return { ...a, book: Object.fromEntries((a.text.match(/[FS]\d+(?=\])/g) ?? []).map((id) => [id, x.book[id]])) }; }
  // What a finding already says needs no second thought.
  const f = said(S.finding ?? cases(e)[0]?.id), about = f && `“${f.title}”`;
  if (/^(?:hi|hello|hey|help|who are you|what (?:is this|are you|can you do|do you do))$/i.test(w)) return { text: 'I read every payment and find what doesn’t fit. I look for two figures that should agree and do not, send my agents to find out why, and look for a normal explanation before I tell you. Name any US-listed company, or give me a list of payments with the + button.' };
  if (f?.matters && /^(?:so )?(?:why (?:should i care|does (?:it|this|that) matter|is (?:it|this|that) important)|so what|what does (?:it|this|that) matter)$/i.test(w)) return { text: `${about}: ${f.matters}` };
  if (f?.innocent && /^(?:could|might|may|can) (?:it|this|that|they)(?: all)? be (?:innocent|fine|normal|a mistake)$|^(?:what is |give me )?(?:the|a) (?:innocent|normal|ordinary) explanation$/i.test(w)) return /all/i.test(w) && cases(e).length > 1 ? show('innocent', cases(e).some((x) => PART.exec(said(x.id)?.innocent ?? '')?.[1] === 'part') ? 'Only in part. This is the best normal explanation I have for each one.' : 'It could. This is the best normal explanation I have for each one.') : { text: `${about}: ${f.innocent}` };
  if (f?.question && /^what (?:should|do|can) i (?:ask|do)(?: (?:them|now|next|about (?:it|this|that)))?$/i.test(w)) return { text: `Ask this: ${f.question}` };
  if (f?.what && /^(?:please )?(?:explain|what is|what does) (?:it|this|that)(?: mean)?(?: (?:to me|simply|in plain words|again))*$|^i do(?:n.t| not) (?:get it|understand)(?: (?:it|this|that))?$/i.test(w)) return { text: `${f.what} ${f.matters ?? ''}` };
  if (!e.company.own && /^(?:what (?:did (?:they|management|the company) say|was said) (?:on|in) (?:the|their|its) (?:(?:latest|last) )?(?:earnings )?call|(?:please )?(?:compare|check|hold|set) (?:the |their |its )?(?:(?:latest|last) )?(?:earnings )?call (?:with|to|against|beside) (?:the |their |its )?(?:filings?|accounts|figures|numbers)|(?:did|does) (?:the |their )?(?:earnings )?call match (?:the |their )?(?:filings?|accounts|figures|numbers))$/i.test(w)) {
    if (callOf(e)?.sides) return show('call', callOf(e).detail); if (callOf(e)) return { text: callOf(e).detail ?? callOf(e).why };
    if (!S.studio.owner || S.look) return { text: `I have not listened to a call from ${e.company.name}. To see one held against its filing, type “Check Champions Oncology”.` };
  }
  if ((m = /^(?:what (?:did|do|does) (?:they|it|management|the company|anyone) say|what was said)(?: on the (?:earnings )?call)? about (.{2,50}?)(?: on the (?:earnings )?call)?$/i.exec(w) ?? /^did (?:they|it|management|the company|anyone) (?:mention|talk about|discuss|say anything about) (.{2,50}?)(?: on the (?:earnings )?call)?$/i.exec(w)) && callOf(e)) { const r = await ask(`said?cik=${e.company.cik}&about=${encodeURIComponent(m[1])}`); if (!r.none) return r; }
  if (S.studio.hears && !S.look && (m = /^(?:please )?(?:listen to|hear|play) (?:(?:the|their|its) (?:(?:latest|last|newest|most recent) )?(?:earnings )?(?:call|recording)|(https:\/\/\S+))$/i.exec(words.trim()))) return { job: { url: m[1], words } };
  if (/^(?:show me )?(?:how did you work|who did what|your work|watch you work)$/i.test(w)) return show('work');
  if (/^what did you (?:drop|leave out|set aside)$/i.test(w)) return show('dropped', n('dropped') ? 'I looked at these, and dropped them:' : 'I dropped nothing.');
  if (/^(?:which|what|show me the) rules do you (?:keep|watch|hold)(?: .*)?$|^show me the rules$/i.test(w)) return show('rules', n('rules') ? 'I hold every new file against these. Tell me to drop one and I will.' : 'None yet. Give me a contract or a set of rules.');
  if (/^what (?:did you find|was|is) (?:fine|in order)$|^what holds up$/i.test(w)) return show('fine', 'These were in order:'); if (/^what (?:could|did) you not (?:check|look at)$|^what couldn.t you check$/i.test(w)) return show('unchecked', 'I could not check these:');
  if (/^(?:give me |show me )?(?:every|all(?: the)?|the) questions?(?: to ask)?$/i.test(w)) return show('questions', 'You can send these as they are:'); if (/^(?:open |show )?(?:the |your )?settings$/i.test(w) && S.studio.owner) { toSettings(); return 'gone'; }
  if ((m = /^(?:show |open )?(?:me )?finding (\d+)$/i.exec(w)) && cases(e)[m[1] - 1]) { choose(cases(e)[m[1] - 1].id); return 'gone'; }
  return null;
}
/** Names from the filing's own data are for machines, so only their number is told. */
const step = (t) => today(t).replace(/^(reads|looks for lines about) ((?:\w+, )*\w+)$/, (m, v, list) => { const all = list.split(', '); return all.some((x) => /^(?:[A-Z][a-z]+){3,}/.test(x)) ? `reads ${all.length} more ${all.length === 1 ? 'line' : 'lines'} of the filed figures` : m; }).replace(/^./, (c) => c.toUpperCase());
/** Sends a visitor's question, and shows each step she takes until the answer comes. */
async function asking(body) {
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/x-ndjson' }, body: JSON.stringify(body) }), rd = r.body.pipeThrough(new TextDecoderStream()).getReader(); let rest = '', got;
  for (;;) { const { done, value } = await rd.read(); if (done) break; const parts = (rest + value).split('\n'); rest = parts.pop(); for (const p of parts) if (p) { const x = JSON.parse(p); if (x.step) { S.steps = [...(S.steps ?? []), x.step]; draw(); down(); } else got = x; } }
  got ??= rest ? JSON.parse(rest) : { error: 'The line was cut. Try again.' }; if (got.error) throw new Error(got.error); return got;
}
const work1 = casework({ hero, pairs, ruled, laid, her, copy, crewName, step: (t) => step(t), draw: () => draw(), add: (...x) => add(...x), key, down: () => down(), home: () => go({ look: null, cik: S.studio.companies[0]?.cik ?? null }) });
/** An investigation, asked for by a button or in words: of what is on the page, of a company by name, or of the real papers on show. */
async function investigated(words) {
  if (words === REAL) { const c = S.studio.companies.find((x) => x.own); if (S.look || S.cik !== c.cik) await go({ cik: c.cik, look: null }); await work1.start({ own: true }, false, words); return true; }
  const m = /^(?:please )?(?:investigate|dig (?:deeper )?into|look (?:deeper|further) into|send (?:your|the) agents (?:through|to|after|into))(?:\s+(.{2,60}?))?[.?!]*$/i.exec(words.trim()); if (!m) return false; let c = S.exam?.company; const name = m[1]?.toLowerCase();
  if (name && !/^(?:it|this|that|them|(?:this|the) (?:company|case|one)|(?:my|these|the) (?:files|payments|papers|books))$/.test(name) && (!c || name !== title(c).toLowerCase())) { const [hit] = await ask(`find?words=${encodeURIComponent(m[1])}`); if (!hit) { add('me', words); add('ottoline', 'The SEC has no US-listed company by that name. Try its ticker, such as NVDA.'); return true; } if (hit.cik !== c?.cik) await open(hit.ticker); c = S.exam?.company; }
  if (!c) return false; if (S.studio.owner && c.own && !c.dropped && !here()?.open) return false; await work1.start(c, false, words); return true;
}
const WHY = 'Find out why';
async function say(words, ticker, why) {
  if (!why && /^(?:please )?(?:find out why|why(?: is (?:that|this|it))?|what (?:caused|explains) (?:it|this|that))[.?!]*$/i.test(words.trim())) why = why1();
  if (S.busy) return; if (!why) { S.settings = false; try { if (await investigated(words)) { draw(); down(); return; } } catch (e) { tell(e.message); return; } }
  const k = key(), own = S.studio.owner && !S.look; S.settings = false; S.busy = k; const before = mine().filter((x) => !x.failed && x.text).map(({ who, text }) => ({ who, text })); add('me', words); draw(); down(); const mark = mine().at(-1);
  try {
    const now = S.exam?.status === 'working' ? null : why ? null : await atOnce(words, ticker); if (now?.job) { S.said[k] = mine().filter((x) => x !== mark); await ask('listen', { cik: S.cik, ...now.job }).catch((e) => { mine().push(mark); throw e; }); await refresh(false); return; } if (now === 'gone') { S.said[k] = (S.said[k] ?? []).filter((x) => x !== mark); return; } if (now) return add('ottoline', now.text, now);
    if (own) { S.said[k] = mine().filter((x) => x !== mark); await ask('talk', { cik: S.cik, words: why ? `${words}: “${said(why)?.title}”. Search the latest filing for what caused it, quote the company’s own words, and say whether it explains all, part or none of it.` : words }).catch((e) => { mine().push(mark); throw e; }); await refresh(false); return; }
    if (!S.studio.answers || !(S.exam?.report || S.exam?.easel || S.exam?.company.dropped)) { add('ottoline', 'I have answered all the questions the owner allows for today. I can still check any company, compare it with a rival, or tell you its profit, sales, cash and debt.'); return; }
    add('ottoline', '', await asking({ ...(why && { why }), ...(S.exam.company.dropped ? { box: S.exam.company.cik } : S.exam.report ? { id: S.exam.id } : { cik: S.exam.company.cik }), words: words.replace(/\bfinding (\d+)\b/i, (m, i) => { const t = said(cases(S.exam)[i - 1]?.id)?.title; return t ? `${m} (“${t}”)` : m; }), chat: before }));
  } catch (e) { add('ottoline', e.message, { failed: true }); } finally { S.busy = null; S.steps = null; draw(); down(); }
}
/** A file handed to her: into the owner's Box, or read once and forgotten for a visitor. */
async function take(...files) {
  let [file] = files;
  const own = S.studio.owner && here() && !S.look; tell(`Reading ${file.name} …`); const send = async (path) => { const r = await fetch(`/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: file }), j = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
  try {
    if (!own) { let look = S.look?.company.dropped ? S.look : null; const bad = []; for (file of files.slice(0, 8)) try { tell(`Reading ${file.name} …`); look = await send(`drop?name=${encodeURIComponent(file.name)}${look ? `&box=${look.company.cik}` : ''}`); } catch (e) { bad.push(e.message); if (/no longer have/.test(e.message)) look = null; } if (look) { const k = `look-${look.company.cik}`; swept.delete(`${k}|`); await go({ look, cik: null }); } if (bad.length) throw new Error(bad[0]); $('#notice').hidden = true; return; }
    const got = await send(`give?cik=${S.cik}&name=${encodeURIComponent(file.name)}`); $('#notice').hidden = true; if (/\.(mp3|m4a|wav)$/i.test(file.name)) { await ask('listen', { cik: S.cik, file: got.id, words: `Listen to ${file.name}` }); await refresh(false); down(); return; } const pays = S.exam?.company.own, sheet = /\.(csv|tsv|xlsx)$/i.test(file.name); if (pays && !S.exam.report) { S.id = null; await refresh(true); if (sheet) return; } await say(pays && !sheet ? `I put ${file.name} in the case folder. Read it, and hold the payments against any rule in it.` : `I put ${file.name} in the case folder. Read it, and tell me what it changes.`);
  } catch (x) { tell(x.message); }
}
addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); const f = [...(e.dataTransfer?.files ?? [])]; if (f.length && S.studio) take(...f); });

// ---------- settings
function settings() {
  const v = S.studio.settings, c = here(), team = structuredClone(v.team), own = structuredClone(v.own ?? []), save = (patch, words = 'Saved. It counts from the next examination.') => ask('save', patch).then(async () => { await refresh(false); tell(words); });
  // The daily check exists only while this switch is on. If the Sprite refuses, the switch goes back.
  const timed = async (x) => { try { const n = await ask('schedule', { ...x, zone: Intl.DateTimeFormat().resolvedOptions().timeZone }); tell(n.porter.on ? `I check every day at ${n.porter.at}, your time.` : 'Nothing runs by itself now.'); } finally { await refresh(false); settings(); } };
  const field = (label, input, note) => h('label.f', h('span', label, note ? q(note) : null), input), pick = (value, list, on) => h('select', { onchange: (e) => on(e.target.value) }, list.map(([k, t]) => h('option', { value: k, selected: k === value }, t))), tick = (on, label, fn) => h('label.tick', h('input', { type: 'checkbox', checked: on, onchange: act((e) => fn(e.currentTarget.checked)) }), label);
  const member = ([k, m]) => { const mine = own.find((o) => o.key === k); return h('div.member', tick(team[k]?.on !== false, m.name, (on) => save({ team: { [k]: { ...team[k], on } } })), h('p', m.does), h('details', h('summary', mine ? 'Change or remove' : 'Change how it works'), field('Extra instructions', h('textarea', { rows: 2, maxlength: 600, onchange: act((e) => save({ team: { [k]: { ...team[k], extra: e.currentTarget.value } } })) }, team[k]?.extra ?? '')), field('Which AI model it uses', pick(team[k]?.model ?? 'light', [['light', 'Sonnet 5.6'], ['strong', 'Opus 5.6, twice the price']], (model) => save({ team: { [k]: { ...team[k], model } } }))), field('How carefully it works', pick(team[k]?.effort ?? 'medium', [['low', 'Quickly'], ['medium', 'Normally'], ['high', 'Very carefully, at more cost']], (x) => act(() => save({ team: { [k]: { ...team[k], effort: x } } }))())), mine ? h('button', { type: 'button', onclick: act(() => save({ own: own.filter((o) => o.key !== k) }, 'Removed.')) }, 'Remove this agent') : null)); };
  const n = { name: h('input', { maxlength: 40, placeholder: 'The export checker' }), does: h('input', { maxlength: 160, placeholder: 'Checks what the company says about export rules' }), brief: h('textarea', { rows: 4, maxlength: 1500, placeholder: 'You look for…' }), sets: S.studio.toolsets.map((t) => { const i = h('input', { type: 'checkbox', value: t, checked: t === 'filings' || t === 'figures' }); return [i, h('label.tick', i, t)]; }) }, ta = (list, on, rows = 4) => h('textarea', { rows, onchange: act((e) => on(e.currentTarget.value.split('\n'))) }, list.join('\n'));
  put($('#main'), h('section.plainp', h('p.start', h('h2', 'Settings'), h('button', { type: 'button', onclick: () => { S.settings = false; draw(); scrollTo(0, 0); } }, 'Back to the case')), h('p', 'You can also just ask me to change any of this.'),
    h('div.set', field('I am reading this as a', pick(v.reader, S.studio.readers.map((r) => [r, r[0].toUpperCase() + r.slice(1)]), (x) => act(() => save({ reader: x }))()), 'I put first what matters most to you.'), field('Ignore anything smaller than this percent of a quarter’s sales', h('input', { type: 'number', min: 0, max: 20, step: 0.1, value: v.materiality, onchange: act((e) => save({ materiality: e.currentTarget.value })) })), field('Rivals to compare with', h('input', { value: v.sisters.join(', '), placeholder: 'DELL, HPE', onchange: act((e) => save({ sisters: e.currentTarget.value.split(',') })) }), 'Stock tickers. Leave it empty and I choose.'), field('How many quarters to look at', h('input', { type: 'number', min: 4, max: 12, value: v.quarters, onchange: act((e) => save({ quarters: e.currentTarget.value })) }))),
    field('Always do this (one instruction on each line)', ta(v.rules, (rules) => save({ rules }))), h('h3', 'My agents', q('Untick any you don’t need. Fewer agents cost less.')), h('div.team', Object.entries(S.studio.crew).map(member)),
    h('details.new', h('summary', 'Add an agent of your own'), field('Name', n.name), field('What it does, in one line', n.does), field('Its instructions', n.brief), h('div.ticks', n.sets.map((x) => x[1])), h('button.go', { type: 'button', onclick: act(async () => { if (!n.name.value.trim() || !n.brief.value.trim()) throw new Error('Give it a name and instructions.'); await save({ own: [...own, { name: n.name.value, does: n.does.value || n.name.value, brief: n.brief.value, toolsets: n.sets.filter(([i]) => i.checked).map(([i]) => i.value) }] }, 'Added.'); }) }, 'Add this agent')),
    h('h3', 'Money'), h('div.set', field('Most I may spend on one examination, in dollars', h('input', { type: 'number', min: 0.5, max: 20, step: 0.5, value: v.limit, onchange: act((e) => save({ limit: e.currentTarget.value })) })), field('Most I may spend in a day, in dollars', h('input', { type: 'number', min: 0, max: 100, step: 0.5, value: v.daily, onchange: act((e) => save({ daily: e.currentTarget.value })) })), field('Most I may ever spend, in dollars', h('input', { type: 'number', min: 0, max: 100, step: 0.5, value: v.allowance, onchange: act((e) => save({ allowance: e.currentTarget.value })) }), `$${S.studio.spent.usd.toFixed(2)} used so far.`), field('What visitors’ questions may cost in a day, in dollars', h('input', { type: 'number', min: 0, max: 10, step: 0.5, value: v.guests, onchange: act((e) => save({ guests: e.currentTarget.value })) }), 'At 0, visitors can’t ask me questions. It counts towards the limits above.')),
    h('h3', 'Outside the filings'), S.studio.hears ? field('Most I may ever spend on listening to calls, in dollars', h('input', { type: 'number', min: 0, max: 50, step: 0.5, value: v.listen, onchange: act((e) => save({ listen: e.currentTarget.value }, 'Saved.')) }), 'Deepgram turns a recording into words for about half a cent a minute. I pay for each recording once.') : null, tick(v.web, 'Look up earnings calls and announcements with Exa', (web) => save({ web }, web ? 'I read the calls again.' : 'I keep to the filings.')),
    h('h3', 'Box'), tick(v.box, 'Read my files from Box, and save reports there', (box) => save({ box }, box ? 'I use Box again.' : 'I leave Box alone.')), c ? h('p', `Put private files for this company in Box, in the folder ${c.name} / Case files. I open nothing outside that folder.`) : null,
    h('h3', 'New reports', q('I look at the list of filings for your companies. That uses no AI and costs nothing. Nothing runs by itself unless you switch it on here.')), tick(v.porter.on, 'Check every day', (on) => timed({ on, at: $('#at')?.value })), v.porter.on ? h('div.set', field('At', h('input#at', { type: 'time', required: true, value: v.porter.at ?? '09:00', onchange: act((e) => e.currentTarget.value && timed({ on: true, at: e.currentTarget.value })) }))) : null, v.porter.on ? tick(v.porter.begins, 'When a quarterly or yearly report arrives, examine it without asking me', (begins) => save({ porter: { begins } })) : null, h('p.start', h('button', { type: 'button', onclick: act(async () => { const r = await ask('porter', {}); await refresh(false); tell(r.join('. ')); }) }, 'Check now'), S.studio.porter ? h('span', `Last looked ${day(S.studio.porter.at)}: ${S.studio.porter.result.join('. ')}`) : null),
    h('h3', 'The US regulator (the SEC)'), field('Contact address for it', h('input', { type: 'email', placeholder: v.contact ? 'Set. Type a new one to change it.' : 'you@example.com', onchange: act((e) => save({ contact: e.currentTarget.value }, 'Saved.')) }), 'The SEC asks automated readers for one. It is sent only to the SEC and never shown again, not even here.'),
    c ? [h('h3', 'This company'), tick(c.open, `Show ${c.name} on the visitors’ page`, (open) => ask('open', { cik: c.cik, open }).then(() => refresh(false)).then(() => tell(open ? 'Visitors can see it.' : 'Hidden from visitors.'))), h('p', h('button', { type: 'button', onclick: act(async () => { if (!confirm(`Remove ${c.name} from the list? Its reports are kept.`)) return; await ask('take', { cik: c.cik }); S.cik = null; await refresh(true); }) }, 'Remove it from the list'))] : null));
}

// ---------- opening and choosing a case
const boxDoor = (label, cls = '') => h(`button${cls}`, { type: 'button', onclick: act(async () => { const w = window.open('about:blank'), { url } = await ask('drawer', { cik: here().cik }); if (w) w.location = url; else location.href = url; }) }, label);
const go = (patch) => { quiet(); clearInterval(play); play = null; $('#notice').hidden = true; $('#more').close(); Object.assign(S, { id: null, finding: null, at: null, lamp: 0, deep: null, settings: false, more: 0, seat: null, rivals: null }, patch); scrollTo(0, 0); return load(patch.look ? '' : S.studio?.companies.find((c) => c.cik === S.cik)?.name); };
/** A US company by its ticker. The owner's is kept as a case; a visitor's is read and forgotten. */
async function open(ticker) { const had = S.studio.companies.find((c) => c.ticker === ticker); if (had) return go({ cik: had.cik, look: null }); if (S.studio.owner) { const x = await ask('hang', { ticker }); return go({ cik: x.cik, look: null }); } return go({ look: await ask(`easel?ticker=${encodeURIComponent(ticker)}`), cik: null }); }
/** Says what is being read while it takes long enough to notice, and says what went wrong if it did. */
async function load(name) {
  const slow = setTimeout(() => { nodes.clear(); put($('#main'), hero('Reading the figures', name ? `of ${title({ name })}` : 'one moment'), h('div.waits', { role: 'status', 'aria-label': 'Loading' }, h('i'), h('i'), h('i'))); }, 220);
  try { await refresh(true); } catch (e) {
    S.exam = null; nodes.clear(); if (S.studio) top();
    put($('#main'), hero('That did', 'not work'), h('section.read', h('p.what', e.message), h('p.start', h('button.go', { type: 'button', onclick: () => load(name) }, 'Try again'), S.studio ? h('button', { type: 'button', onclick: newCase }, 'Check something else') : null)));
  } finally { clearTimeout(slow); }
}
/** The first screen, before there is any case. */
const first = () => h('div', hero('Which company', 'should I check?'), h('section.read', her(h('p.lead', 'I look for two figures that should agree and do not.')), newForm()));
const TRY = [['NVDA', 'Nvidia'], ['IFF', 'International Flavors & Fragrances'], ['TSCO', 'Tractor Supply'], ['KO', 'Coca-Cola']];
const hit = (ticker, name) => h('button', { type: 'button', onclick: (e) => { const f = e.currentTarget.closest('form'); f.q.value = ticker; f.requestSubmit(); } }, name, h('small', ` ${ticker}`));
/** Offers companies while someone types a name, so nobody has to know a ticker. */
let typing; const guess = (box) => { clearTimeout(typing); const words = box.value.trim(); if (words.length < 2) return; typing = setTimeout(async () => { const list = await ask(`find?words=${encodeURIComponent(words)}`).catch(() => []); if (box.value.trim() === words && $('.hits')) put($('.hits'), list.length ? list.map((c) => hit(c.ticker, title(c))) : h('small', 'No US company by that name.')); }, 220); };
function newForm() {
  const own = S.studio.owner, UNITS = [['USD', '$'], ['GBP', '£'], ['EUR', '€'], ['INR', '₹'], ['amount', 'Other']];
  const look = h('form.look', { onsubmit: async (e) => { e.preventDefault(); const f = e.currentTarget, q = f.q.value.trim(); if (!q) return; f.b.disabled = true; f.b.textContent = 'Reading…'; try { const [x] = await ask(`find?words=${encodeURIComponent(q)}`); if (!x) throw new Error('The SEC has no US-listed company by that name.'); await open(x.ticker); } catch (x) { tell(x.message); } finally { f.b.disabled = false; f.b.textContent = 'Check it'; } } }, h('label', { for: 'q' }, 'A company listed in the US'), h('span', h('input#q', { name: 'q', placeholder: 'Name or ticker', autocomplete: 'off', maxlength: 60, oninput: (e) => guess(e.target) }), h('button.go', { name: 'b' }, 'Check it')), h('div.hits', { 'aria-live': 'polite' }, h('small', 'For example'), TRY.map(([t, n]) => hit(t, n))));
  return [look, own ? h('form.look', { onsubmit: async (e) => { e.preventDefault(); const f = e.currentTarget; try { const x = await ask('hangown', { name: f.name2.value, unit: f.unit.value }); await go({ cik: x.cik, look: null }); } catch (x) { tell(x.message); } } }, h('label', { for: 'name2' }, 'Your own payments or contracts', q('I make a folder in your Box for the files. They stay there.')), h('span', h('input#name2', { name: 'name2', placeholder: 'Give them a name', maxlength: 60, required: true }), h('select', { name: 'unit', 'aria-label': 'Currency' }, UNITS.map(([v, t]) => h('option', { value: v }, t)))), h('span', h('button', 'Start'))) : h('div.look', h('b', 'Your own payments and contracts', q('A list of payments as CSV or Excel, and any contract or rules as PDF or Word. I hold them in memory for an hour and never save them.')), h('span', filePicker('Choose files')))];
}
const newCase = () => { put($('#more-body'), h('h2', 'What should I check?'), newForm()); $('#more').showModal(); };
/** Everything in this case. Pressing a thing has her lay it out. */
function caseFiles() {
  const e = S.exam, own = S.studio.owner && !S.look, older = S.look ? [] : S.studio.exams.filter((x) => x.cik === S.cik), row = (t, run, small) => h('li', h('button', { type: 'button', onclick: () => { $('#more').close(); run(); } }, t, small ? h('small', small) : null)), at = (x) => new Date(x).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  put($('#more-body'), h('h2', 'Case files'), e ? h('ul.files', cases(e).map((x, i) => row(`${i + 1}. ${x.title}`, () => choose(x.id), x.small)), row(e.company.own ? 'The payments, drawn' : 'The numbers by quarter', () => say(e.company.own ? 'Draw the payments' : 'Show me the numbers')), e.log?.length ? row('Who did what', () => say('How did you work?')) : null, [['dropped', 'What I dropped', 'What did you drop?'], ['fine', 'What was in order', 'What was in order?'], ['unchecked', 'What I could not check', 'What could you not check?']].map(([k, t, w]) => (LISTS[k]().length ? row(t, () => say(w), String(LISTS[k]().length)) : null)), callOf(e)?.sides ? row('What was said on the call', () => say(SAID)) : null, row('Every question to ask', () => say('Give me every question to ask'))) : null,
    older.length > 1 ? [h('h3', 'Reports'), h('ul.files', older.map((x) => row(at(x.started), () => go({ id: x.id }), x.id === e?.id ? 'open now' : x.status === 'done' ? '' : x.status)))] : null,
    own ? [h('h3', 'In your Box'), h('p.start', (e?.filed ?? []).map((x) => h('a', { href: x.url, target: '_blank', rel: 'noreferrer' }, /docx$/.test(x.name) ? 'My report' : 'All the evidence')), boxDoor('Your files'), e?.report ? h('button', { type: 'button', onclick: act(async () => { e.filed = await ask('refile', { id: e.id }); tell('Saved to Box, with your decisions.'); }) }, 'Save the report again') : null), here()?.notes?.length ? [h('h3', 'What I remember'), lines(here().notes)] : null] : null); $('#more').showModal();
}
function top() {
  const all = S.studio.companies, b = (t, run, cls = '') => h(`button${cls}`, { type: 'button', onclick: run }, t);
  put($('#wall'), h('select', { 'aria-label': 'Which case', onchange: (e) => { const v = e.target.value; if (v !== 'look') go({ cik: v, look: null }); } }, S.look ? h('option', { value: 'look', selected: true }, title(S.look.company)) : null, !all.length && !S.look ? h('option', 'No case yet') : null, all.map((c) => h('option', { value: c.cik, selected: !S.look && c.cik === S.cik }, `${title(c)}${c.news?.length ? ` (${c.news.length} new)` : ''}`))));
  const job = S.studio.job, away = S.studio.owner && job?.kind === 'examination' && (S.look || job.cik !== S.cik); put($('#doors'), away ? b('I am at work. Watch', () => go({ cik: job.cik, id: job.id, look: null }), '.go') : null, b('New case', newCase), S.exam ? b('Case files', caseFiles, S.studio.owner ? '' : '.files-door') : null, S.studio.owner ? b('Settings', toSettings) : null);
}

Object.assign(hooks, { choose, boxDoor, refresh: (x) => refresh(x) });
async function refresh(all) {
  S.studio = await ask('studio'); if (!S.look) S.cik ??= S.studio.companies[0]?.cik ?? null; const list = S.studio.exams.filter((e) => e.cik === S.cik);
  if (all) {
    if (S.look) S.exam = S.look; else if (!S.cik) S.exam = null;
    else {
      const id = S.id ?? (list.find((e) => e.status === 'working') ?? list.find((e) => e.status === 'done') ?? list[0])?.id, e = id ? await ask(`exam?id=${id}`) : null; S.id = id ?? null;
      // Until she has examined a company, the figures and the quick checks stand by themselves.
      S.exam = e?.easel || e?.papers ? e : { ...e, ...(await ask(`easel?cik=${S.cik}`).catch((x) => { if (!here()?.own) throw x; return { company: here(), papers: [], tests: [], book: {}, empty: x.message }; })) };
    }
    const c = S.exam?.company; if (c && !c.own && !S.rivals) { const k = key(); ask(`rivals?cik=${c.cik}`).then((r) => { if (key() === k) { S.rivals = r; draw(); } }).catch(() => {}); }
  }
  draw();
}
/** While something is running, look again every two seconds. Otherwise leave the Sprite to sleep. */
async function watch() {
  const busy = S.studio?.job;
  if (busy && !document.hidden) try {
    await refresh(false);
    if (S.exam?.status === 'working' && S.exam.id) { const e = await ask(`exam?id=${S.exam.id}&from=${S.exam.log.length}`), log = [...S.exam.log, ...e.log]; S.exam = { ...S.exam, ...e, log }; if (e.status !== 'working') { await refresh(true); scrollTo(0, 0); } else draw(); } else if (!S.studio.job) { await refresh(true); if (busy.kind === 'talk') down(); }
  } catch (e) { tell(e.message); }
  setTimeout(watch, 2000);
}
$('#more-close').onclick = () => $('#more').close(); $('#more').onclick = (e) => { if (e.target === $('#more')) $('#more').close(); };
$('#slip-close').onclick = () => $('#slip').close(); $('#slip').onclick = (e) => { if (e.target === $('#slip')) $('#slip').close(); };
load().then(() => { S.landed = key(); draw(); watch(); });
