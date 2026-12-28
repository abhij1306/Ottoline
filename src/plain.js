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

export async function plainWords(state, { mind, till, book }) {
  const { report: r, findings: F } = state, strip = (t) => String(t ?? '').replace(/\s?\[[FSQB]\d+(?:\s*,\s*[FSQB]\d+)*\]/g, '');
  const roots = (f, k) => [f.amount, ...f.evidence, ...refsIn(`${f.says} ${f.defence?.says ?? ''} ${f.question} ${k.matters}`)].filter((id) => book.entries[id]).flatMap((id) => [...book.roots(id)]), all = r.keep.flatMap((k) => roots(F[k.finding], k)).concat(refsIn(r.opening).flatMap((id) => [...book.roots(id)]));
  const finish = { name: 'explain', description: 'Hands over the plain version. It ends your work.', input_schema: TOOL, run(v) {
    const bad = [], look = (where, t, near, key) => { const n = unsupported(t, near, book), m = ACCUSES.exec(t); if (n.length) bad.push(`${where} has figures that are not in the finding: ${n.join('; ')}`); if (m) bad.push(`${where} says "${m[0]}"`); if (words(t) > LIMITS[key]) bad.push(`${where} is ${words(t)} words, and the most is ${LIMITS[key] - 5}`); if (/\[[FSQB]\d/.test(t)) bad.push(`${where} has a reference in it`); };
    look('the verdict', v.verdict, all, 'verdict'); const out = {};
    for (const k of r.keep) { const p = v.findings.find((x) => x.finding === k.finding); if (!p) { bad.push(`${k.finding} is missing`); continue; } for (const key of ['headline', 'what', 'matters', 'innocent', 'question']) look(`the ${key} of ${k.finding}`, p[key], roots(F[k.finding], k), key); const { finding, ...rest } = p; out[finding] = rest; }
    if (bad.length) throw new Error(`Please correct: ${bad.join('. ')}.`); return { verdict: v.verdict, findings: out };
  } };
  return new Agent({ mind, till, name: 'Ottoline', system: SYSTEM, tools: [], effort: 'medium', model: MODELS.strong, turns: 4, finish })
    .work(`${state.company.name}\n\nWhat you wrote for the report:\n${strip(r.opening)}\n\n${r.keep.map((k) => { const f = F[k.finding]; return `${k.finding}: ${f.title}\n${strip(f.says)}\nWhy it matters: ${strip(k.matters)}\nThe innocent explanation (${f.defence?.weight ?? 'not heard'}): ${strip(f.defence?.says)}\nWhat would settle it: ${strip(f.question)}`; }).join('\n\n')}`);
}
