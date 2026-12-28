// A case that her agents work in front of you: what each one follows, what it is doing now, and what it brought back.
// A finished case is a small file to read, question and take away.
import { S, act, ask, chip, day, h, put, slip, tell, told, today, worth } from './evidence.js';

const VERDICT = { explained: 'Explained', partly: 'Partly explained', open: 'Still open' }, KIND = { '10-K': 'Yearly report', '10-Q': 'Quarterly report', '8-K': 'Company notice', 'DEF 14A': 'Letter to shareholders' };
const source = (e) => (!e ? '' : e.form ? KIND[e.form.replace('/A', '')] ?? `Form ${e.form}` : e.id[0] === 'F' ? 'Filed figure' : e.id[0] === 'S' ? 'Worked out' : e.label.split(/, (?:row|page)|: /)[0].replace(/\.\w{2,4}$/, '').replaceAll('_', ' '));
const clip = (t) => (t.length > 210 ? `${t.slice(0, 200).replace(/\s\S*$/, '')} …` : t).replace(/\s*\|\s*/g, ' ');

/** `lend` holds what the workspace draws with: its two sides, its bars, its rules and its voice. */
export function casework({ hero, pairs, ruled, laid, her, copy, crewName, step, draw, add, key, home, down }) {
  S.cases ??= {}; S.lane ??= {};
  const steps = (c, l) => c.log.filter((x) => x.lead === l.k && x.kind === 'does'), spoken = (c, t) => { const s = step(t); return c.company.dropped ? s.replace(/ (?:from|in) Box$/, '').replace('the case folder', 'your files') : s; };

  function lead(c, l) {
    const B = c.book; if (!l.verdict) return h('section.read', h('p.what', c.status === 'working' ? '' : 'This agent did not finish.'));
    return [l.rules?.length === 1 ? ruled(l.rules[0], B, true) : hero(l.first, l.second, [], l.left ? pairs([l], B) : null),
      h('section.read.tight', h('p.what', told(l.answer, B))), l.rules?.length > 1 ? h('div.rules', l.rules.map((t) => ruled(t, B, true))) : null,
      h('section.read', h('h3', 'How we know'), h('ol.trail', l.trail.map((t) => { const e = B[t.evidence]; return h('li', h('div', t.when ? h('b', day(t.when)) : null, h('small', source(e))), h('div', h('p', told(t.what, B)), e?.text ? h('button', { type: 'button', onclick: () => slip(e.id, B) }, h('q', clip(e.text))) : e ? h('button', { type: 'button', onclick: () => slip(e.id, B) }, h('strong', worth(e))) : null)); })),
        (l.doubts ?? []).map((d) => h('p', h('b', 'My second reader doubts one source here. '), d.why)), h('div.ask', h('h3', 'What to ask'), h('p', l.question), h('button', { type: 'button', onclick: copy(l.question, 'The question is copied.') }, 'Copy the question')))];
  }
  function card(c) {
    const live = c.status === 'working', on = c.leads.find((l) => l.k === S.lane[c.id] && (l.verdict || !live)) ?? c.leads.find((l) => l.verdict), last = c.log.findLast((x) => x.who === 'ottoline');
    const lanes = h('div.lanes', { style: `--n:${c.leads.length}` }, c.leads.map((l) => { const s = steps(c, l), now = live && !l.verdict && l.doing === 'working'; return h('button', { type: 'button', class: now ? 'now' : '', 'aria-pressed': String(on === l && !live), disabled: live, onclick: () => { S.lane[c.id] = l.k; draw(); } }, h('small', crewName(l.by)), h('b', l.ask), now ? h('span.steps', s.slice(-3).map((x) => h('span', spoken(c, x.text)))) : h('span', { class: `verdict ${l.verdict ?? ''}` }, l.verdict ? VERDICT[l.verdict] : 'Did not finish', h('small', `${s.length} steps`))); }));
    if (live) return h('div.casework', her(h('p.lead', c.leads.length ? (c.leads.every((l) => l.doing !== 'working') ? 'They are back. I am putting it together.' : `I sent ${['', 'one agent', 'two agents', 'three agents'][c.leads.length]}. Each follows one thing back through ${c.company.own ? 'the files' : 'the years'}.`) : 'I am choosing what is worth following.'), h('p.doing', h('span', spoken(c, last?.text ?? 'Starts')), h('i.dots', { role: 'status', 'aria-label': 'Working on it' }, h('i'), h('i'), h('i')))), lanes);
    if (c.status !== 'done') return her(h('p', c.problem ?? 'I had to stop.'), h('p.start', h('button.go', { type: 'button', onclick: () => start(c.company) }, 'Try again')));
    const file = (kind, label, cls) => h(`a.button${cls}`, { href: `/api/file?case=${encodeURIComponent(c.id)}&kind=${kind}`, download: '' }, label);
    return h('div.casework', hero(c.close.first, c.close.second), her(h('p', told(c.close.summary, c.book))),
      lanes, on ? h('div', lead(c, on)) : null,
      h('section.read.card', h('h3', 'What to look at next'), h('p', told(c.close.next, c.book)), h('p.start', file('docx', 'Download the case file', '.go'), file('csv', 'All the evidence', ''), c.stale ? h('button', { type: 'button', onclick: () => start(c.company, true) }, 'A new report is out. Look again') : null, c.company.dropped ? h('button', { type: 'button', onclick: () => forget(c.id) }, 'Forget my files') : null), c.boxed?.length ? h('p.how', `I filed a copy in Box: ${c.boxed.length === 2 ? 'the case file and the evidence' : c.boxed.join(', ')}.`) : null,
        c.beside ? h('details', h('summary', `Compare with ${c.beside.rival?.name}`), laid({ what: 'beside', beside: c.beside }, c.book)) : null,
        h('details', h('summary', 'Every step my agents took'), h('ol.log', c.log.map((x) => h('li', h('b', `${crewName(x.who)} `), x.kind === 'sends' ? `goes to find out: ${x.text.split(': ').slice(1).join(': ')}` : spoken(c, today(x.text)).replace(/^./, (y) => y.toLowerCase())))), c.refused ? h('p.how', `My checks sent work back ${c.refused === 1 ? 'once' : `${c.refused} times`}.`) : null)));
  }

  /** Looks in on a case until it is finished. */
  async function follow(id) { for (let bad = 0; S.cases[id]?.status === 'working';) { await new Promise((r) => setTimeout(r, 1400)); try { const had = S.cases[id], c = await ask(`case?id=${encodeURIComponent(id)}&from=${had.logged}`); S.cases[id] = { ...c, log: [...had.log, ...c.log] }; bad = 0; if ((c.leads.length && !had.leads.length) || c.status !== 'working') setTimeout(down, 60); } catch (e) { if (++bad > 6) { S.cases[id] = { ...S.cases[id], status: 'stopped', problem: e.message }; } } draw(); } S.studio = await ask('studio').catch(() => S.studio); draw(); }
  async function start(company, again, words) {
    const what = company.dropped ? { box: company.cik } : company.own ? { sample: true } : { cik: company.cik }; if (words) add('me', words); draw();
    try { const c = await ask('case', { ...what, again: !!again }), had = S.cases[c.id]; if (!(had?.status === 'working' && had.logged)) S.cases[c.id] = c; const shown = (S.said[key()] ?? []).some((x) => x.show?.[0]?.what === 'case' && x.show[0].id === c.id); if (words || !shown) add('ottoline', '', { show: [{ what: 'case', id: c.id }] }); draw(); if (c.status === 'working' && had?.status !== 'working') follow(c.id); } catch (e) { add('ottoline', e.message, { failed: true }); draw(); }
  }
  const forget = act(async (id) => { await ask('forget', { box: id }); delete S.cases[id]; await home(); tell('Your files are gone.'); });
  return { card, start, forget };
}
