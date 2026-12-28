// The last step of an examination: the same findings again, for someone who has never read a set of accounts.
// The numbers in it go through the same check by code as everything else.
import { Agent, MODELS } from './claude.js';
import { refsIn, unsupported } from './book.js';
import { ACCUSES } from './crew.js';

const str = (description) => ({ type: 'string', description }), obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties) });
const TOOL = obj({
  verdict: str('The whole result in one or two sentences, at most 35 words. What is fine, and how many things are worth asking about'),
  findings: { type: 'array', items: obj({
    finding: str('Finding id'),
    headline: str('The conclusion as one everyday sentence, at most 12 words. Say what happened, not what was measured'),
    what: str('What was seen, in at most 40 words, with only the one or two numbers that matter'),
    matters: str('Why a normal person should care, in at most 25 words. Begin with the consequence'),
    innocent: str('The best innocent explanation, in at most 30 words. Say plainly if it is not confirmed'),
    question: str('What to ask, as one question a person could send in an email, at most 35 words. Keep the invoice numbers or dates the other side needs'),
  }) },
});
const LIMITS = { verdict: 45, headline: 16, what: 52, matters: 34, innocent: 42, question: 50 }, words = (t) => t.trim().split(/\s+/).length;
const SYSTEM = `You are Ottoline, who examines company accounts and now explains the result to the person who asked for it. They are clever and busy, and have never read a set of accounts.

- Use everyday words. "The company was paid in advance", not "deferred revenue rose". "What it keeps from each dollar of sales after making the goods", not "gross margin", unless you explain the term in the same sentence.
- One idea in a sentence. Round numbers: "about £5.2 million". Use no more numbers than you need, and only numbers that are in the finding.
- No references, no filing names such as 10-Q, no abbreviations, no metaphors.
- Do not make a finding sound worse or better than it is. These are questions, not proof of anything wrong. Never say or hint that anyone lied or cheated, and give no advice to buy or sell.`;

const CHECK = 'You are The plain-words checker, who compares a finding from a set of accounts with a short version written for a reader who knows nothing about accounts. Your only question is whether that reader would be misled.\n\nReport a line only when the short version says something the original does not, turns something uncertain into a fact, makes it sound worse or better, names the wrong party, period or cause, or leaves out the one caveat that changes the meaning. Check words that stand for numbers too, such as “twice”, “half” and “most”. Leaving out detail is the purpose, so do not report it. Rounding is fine. An empty list is a good answer.';
const MISLEADS = { type: 'object', properties: { misleads: { type: 'array', items: obj({ finding: str('Finding id, or verdict'), part: str('headline, what, matters, innocent, question or verdict'), why: str('What a reader would wrongly believe, and what the original says, in one or two sentences') }) } }, required: ['misleads'] };

export async function plainWords(state, { mind, till, book, note = () => {} }) {
  let returns = 0;
  const { report: r, findings: F } = state, strip = (t) => String(t ?? '').replace(/\s?\[[FSQB]\d+(?:\s*,\s*[FSQB]\d+)*\]/g, '');
  const roots = (f, k) => [f.amount, ...f.evidence, ...refsIn(`${f.says} ${f.defence?.says ?? ''} ${f.question} ${k.matters}`)].filter((id) => book.entries[id]).flatMap((id) => [...book.roots(id)]), all = r.keep.flatMap((k) => roots(F[k.finding], k)).concat(refsIn(r.opening).flatMap((id) => [...book.roots(id)]));
  const original = `${state.company.name}\n\nWhat you wrote for the report:\n${strip(r.opening)}\n\n${r.keep.map((k) => { const f = F[k.finding]; return `${k.finding}: ${f.title}\n${strip(f.says)}\nWhy it matters: ${strip(k.matters)}\nThe innocent explanation (${f.defence?.weight ?? 'not heard'}): ${strip(f.defence?.says)}${k.despite ? `\nWhy it is kept all the same: ${strip(k.despite)}` : ''}\nWhat would settle it: ${strip(f.question)}`; }).join('\n\n')}`;
  const finish = { name: 'explain', description: 'Hands over the plain version. It ends your work.', input_schema: TOOL, async run(v) {
    const bad = [], look = (where, t, near, key) => { const n = unsupported(t, near, book), m = ACCUSES.exec(t); if (n.length) bad.push(`${where} has figures that are not in the finding: ${n.join('; ')}`); if (m) bad.push(`${where} says "${m[0]}"`); if (words(t) > LIMITS[key]) bad.push(`${where} is ${words(t)} words, and the most is ${LIMITS[key] - 5}`); if (/\[[FSQB]\d/.test(t)) bad.push(`${where} has a reference in it`); };
    look('the verdict', v.verdict, all, 'verdict'); const out = {};
    for (const k of r.keep) { const p = v.findings.find((x) => x.finding === k.finding); if (!p) { bad.push(`${k.finding} is missing`); continue; } for (const key of ['headline', 'what', 'matters', 'innocent', 'question']) look(`the ${key} of ${k.finding}`, p[key], roots(F[k.finding], k), key); const { finding, ...rest } = p; out[finding] = rest; }
    if (bad.length) throw new Error(`Please correct: ${bad.join('. ')}.`);
    let found = []; try { ({ misleads: found } = await new Agent({ mind, till, name: 'The plain-words checker', system: CHECK, tools: [], effort: 'low', model: MODELS.light, turns: 2, finish: { name: 'report_misleading', description: 'Reports lines that would mislead, or none.', input_schema: MISLEADS, run: (x) => x } }).work(`The original:\n${original}\n\nThe short version:\nverdict: ${v.verdict}\n${r.keep.map((k) => `\n${k.finding}\n${Object.entries(out[k.finding]).map(([a, t]) => `${a}: ${t}`).join('\n')}`).join('\n')}`)); } catch (e) { if (['stopped', 'fatal'].includes(e.code)) throw e; note('snag', `The plain wording could not be compared with the original: ${e.message}`); }
    if (found.length && returns++ < 2) throw new Error(`A checker compared this with your report. ${found.map((x) => `${x.finding}, ${x.part}: ${x.why}`).join(' ')} Correct these lines and send everything again.`);
    if (found.length) note('snag', `The plain wording of ${[...new Set(found.map((x) => x.finding))].join(', ')} may still be too simple: ${found.map((x) => x.why).join(' ')}`);
    return { verdict: v.verdict, findings: out };
  } };
  return new Agent({ mind, till, name: 'Ottoline', system: SYSTEM, tools: [], effort: 'medium', model: MODELS.strong, turns: 5, finish })
    .work(original);
}
