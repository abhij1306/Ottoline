// The source checker. Code can tell that a figure is in the evidence. It can't tell that the reference beside a sentence is the right one.
// So a second reader, who has not seen the work, holds each sentence against the source it cites before anyone may hand it in.
import { Agent, MODELS } from './claude.js';
import { refsIn } from './book.js';

const text = (description) => ({ type: 'string', description });
const REPORT = { type: 'object', properties: { wrong: { type: 'array', items: { type: 'object', properties: { line: { type: 'integer', description: 'The line number' }, ref: text('The reference in that line that does not support it'), why: text('What the source is really about, in one short sentence'), better: text('Another reference from the sources that does support this very sentence. Leave it empty if none does.') }, required: ['line', 'ref', 'why', 'better'] } } }, required: ['wrong'] };
const SYSTEM = `You are The source checker, who checks references for a studio that examines company accounts. You get numbered lines and the sources they cite. For each reference in a line, ask: is this the source for what the line says beside it?

Report a reference only when it is plainly the wrong one: the source is about another document, period, company or subject than the line says, or it says something different from what the line claims. Rounding is fine. A line may join several sources, and a source may support only part of a line. A source given as an excerpt may be shorter than the page it came from. When in doubt, leave it. Most lines are right, and an empty list is a good answer.`;

/** Sentences, each followed by the space after it, so the paragraphs stay as they were. */
export const sentences = (t) => t.split(/(?<=[.?!](?:["”])?(?:\s*\[[^\]]+\])*)(\s+)(?=[A-Z“"$£€])/);
const shown = (e) => `${e.id}: ${e.label}${e.text ? ` says “${e.text.slice(0, 700)}”` : ` = ${e.value} ${e.unit}`}${e.how && !e.text ? ` (${e.how})` : ''}`;

/** `places` are texts with a way to put a corrected one back. Swaps a reference where the right one is known, and returns the rest. */
export async function proofread(places, { mind, till, book }) {
  const lines = places.flatMap((p) => { p.parts = sentences(p.text); return p.parts.map((t, i) => ({ p, i, refs: refsIn(t) })).filter((x) => x.refs.length); }), cited = [...new Set([...lines.flatMap((l) => l.refs), ...places.flatMap((p) => p.near ?? [])])].filter((id) => book.entries[id]);
  if (!lines.length) return { swapped: [], wrong: [] };
  const { wrong } = await new Agent({ mind, till, name: 'The source checker', system: SYSTEM, tools: [], effort: 'low', model: MODELS.light, turns: 2, finish: { name: 'report_wrong', description: 'Reports the references that are plainly wrong, or none.', input_schema: REPORT, run: (r) => r } })
    .work(`Sources:\n${cited.map((id) => shown(book.entries[id])).join('\n')}\n\nLines:\n${lines.map((l, n) => `${n + 1}. (${l.p.where}) ${l.p.parts[l.i]}`).join('\n')}`);
  const swapped = [], left = [];
  for (const w of wrong) {
    const l = lines[w.line - 1], ref = /[FSQB]\d+/.exec(w.ref)?.[0], better = /[FSQB]\d+/.exec(w.better)?.[0]; if (!l?.refs.includes(ref)) continue; const line = l.p.parts[l.i], found = { where: l.p.where, line, ref, why: w.why };
    if (better && better !== ref && cited.includes(better)) { l.p.parts[l.i] = line.replace(new RegExp(`\\b${ref}\\b`, 'g'), better); swapped.push({ ...found, better }); } else left.push(found);
  }
  for (const p of places) p.put(p.parts.join('')); return { swapped, wrong: left };
}

/** Puts the proofreader in front of a finishing tool. After two returns the doubt is kept with the work instead, for the reader to see. */
export function proofed(finish, places, { mind, till, book, note, doubt }) {
  let returns = 0;
  return { ...finish, async run(given, agent) {
    const r = structuredClone(given); finish.run(r, agent); let out; // The checks by code come first, because they cost nothing.
    try { out = await proofread(places(r), { mind, till, book }); } catch (e) { if (['money', 'stopped', 'fatal'].includes(e.code)) throw e; note('snag', `The source checker could not read this: ${e.message}`); return finish.run(r, agent); }
    for (const s of out.swapped) note('proof', `${s.where}: ${s.ref} was the wrong source, ${s.better} is the right one. ${s.why}`);
    // The work stands while its author corrects it. If they never do, the reader must see the doubt.
    if (out.wrong.length && returns++ < 2) { doubt?.(out.wrong, r); throw new Error(`The source checker sent this back. ${out.wrong.map((w) => `In ${w.where}, “${w.line.slice(0, 260)}” cites ${w.ref}, but ${w.why}`).join(' ')} Cite the source that does support each one, or change what it says.`); }
    const done = finish.run(r, agent); if (out.wrong.length) doubt?.(out.wrong, r); return done;
  } };
}
