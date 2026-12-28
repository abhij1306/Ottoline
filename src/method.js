// Ottoline's own method: what she has added to her checks, and how much each check has told her so far. It is data, not
// code, so she can change it, test the change and take it back. It can hold only two things, a check written as one sum
// over filed figures and a weight for each check. Limits on money, privacy, access and conduct live elsewhere, out of its reach.
import { readFileSync } from 'node:fs';
import { MEASURES, MORE, monthOf } from './figures.js';

const WHEN = { now: [0, 'point'], ago: [4, 'point'], year: [0, 'flow'], before: [4, 'flow'], quarter: [0, 'flow'], quarter_ago: [4, 'flow'] }, CALL = /\b(now|ago|year|before|quarter|quarter_ago)\((\w+)\)/g, LINES = { ...MEASURES, ...MORE };
export const START = (() => { try { return JSON.parse(readFileSync(new URL('./method.json', import.meta.url))); } catch { return { version: 0, checks: [], weights: {}, history: [] }; } })();

/** The method in use. A studio that has learned more puts its own here. */
export const method = { now: START };

/** Whether a check is one she is allowed to have. Throws with the reason when it is not. */
export function allowed(c) {
  for (const k of ['name', 'asks', 'sum', 'first', 'second', 'matters', 'innocent', 'question']) if (typeof c[k] !== 'string' || !c[k].trim()) throw new Error(`The check needs ${k}.`);
  if (c.name.length > 70 || c.sum.length > 300 || c.first.length > 90 || c.second.length > 90 || [c.asks, c.matters, c.innocent, c.question].some((x) => x.length > 320)) throw new Error('The check is too long.');
  if (/\b(?:fraud\w*|manipulat\w*|cook\w*|fak\w+|ly?ing|conceal\w*|hid(?:e|ing|den)|suspicious|illegal\w*|crim\w+|steal\w*|cheat\w*|guilt\w*)\b/i.test(Object.values(c).join(' '))) throw new Error('A check names what does not fit. It accuses nobody.');
  if (!['over', 'under'].includes(c.when) || !Number.isFinite(c.limit)) throw new Error('Say when it stands out: over or under a limit.');
  const calls = [...c.sum.matchAll(CALL)]; if (!calls.length || calls.length > 12) throw new Error('The sum must use filed figures.'); if (!/^[\s\d.+\-*/(),]*$/.test(c.sum.replace(CALL, '').replace(/\b(?:abs|min|max)\b/g, ''))) throw new Error('The sum may hold only filed figures and arithmetic.');
  for (const [, w, k] of [...calls, ...[...`${c.left ?? ''} ${c.right ?? ''} ${c.first} ${c.second} ${c.question}`.matchAll(CALL)]]) { if (!LINES[k]) throw new Error(`There is no line called ${k}.`); if (WHEN[w][1] !== LINES[k][1]) throw new Error(`${w}(${k}) does not fit: that line is ${LINES[k][1] === 'flow' ? 'for a period' : 'for one day'}.`); }
  for (const k of ['left', 'right']) if (!new RegExp(`^${CALL.source}$`).test(c[k] ?? '')) throw new Error(`${k} must be one filed figure, such as now(inventory).`);
  return c;
}

/** Runs her own checks on the quarters that the standing checks have already read. `at` gives the evidence id of a line some quarters back. */
export function runOwn(checks, { at, book, ends, last, cur, spoken, lender, usual = {} }) {
  const found = (w, k) => { const [back] = WHEN[w]; if (WHEN[w][1] === 'point' || w.startsWith('quarter')) return at(k, last - back) ?? null; const is = [3, 2, 1, 0].map((d) => at(k, last - back - d)); return is.every(Boolean) ? book.sum(`${LINES[k][0]}, four quarters to ${monthOf(ends[last - back])}`, is.join(' + '), cur).id : null; };
  return checks.map((c) => {
    const out = { test: c.name, asks: c.asks, own: true, ...(usual[c.name] && { usual: usual[c.name] }) }, missing = new Set(); if (lender && !c.banks) return { ...out, result: 'could not run', why: 'This check does not suit banks, insurers and property companies.' };
    const sum = c.sum.replace(CALL, (_, w, k) => { const x = found(w, k); if (!x) missing.add(LINES[k][0].toLowerCase()); return x ?? '0'; }); if (missing.size) return { ...out, result: 'could not run', why: `No full set of figures for ${[...missing].join(', ')}.` };
    let s; try { s = book.sum(c.asks.slice(0, 150), sum, c.unit ?? '%'); } catch { return { ...out, result: 'could not run', why: 'One of the figures it needs is zero.' }; }
    // A sum over figures below zero, such as growth from a loss, has an answer but no meaning.
    if ((c.above ?? []).some((x) => { const m = new RegExp(CALL.source).exec(x), y = m && found(m[1], m[2]); return !y || book.get(y).value <= 0; })) return { ...out, result: 'could not run', why: 'The figures it compares are not above zero.' };
    const odd = c.when === 'over' ? s.value > c.limit : s.value < c.limit, say = (t) => t.replace('{result}', spoken(Math.abs(s.value), c.unit ?? '%')).replace(CALL, (_, w, k) => { const x = found(w, k); return x ? spoken(book.get(x).value, book.get(x).unit) : 'an unknown amount'; }), one = (t) => { const [, w, k] = new RegExp(CALL.source).exec(t); return found(w, k); }, left = odd && one(c.left), right = odd && one(c.right), when = (t) => (/ago|before/.test(t) ? `A year before` : `To ${monthOf(ends[last])}`);
    return { ...out, result: odd ? 'stands out' : 'holds', detail: `The result is ${spoken(s.value, c.unit ?? '%')}. It stands out ${c.when} ${spoken(c.limit, c.unit ?? '%')}.`, value: s.value, figures: [s.id], ...(odd && left && right ? { sides: { first: say(c.first), second: say(c.second), left: when(c.left), right: when(c.right), pairs: [{ left, left_is: c.left_is ?? LINES[new RegExp(CALL.source).exec(c.left)[2]][0], right, right_is: c.right_is ?? LINES[new RegExp(CALL.source).exec(c.right)[2]][0] }], what: c.what ? say(c.what) : `${c.asks} Here the answer is ${spoken(s.value, c.unit ?? '%')}.`, matters: c.matters, innocent: c.innocent, question: say(c.question) } } : {}) };
  });
}
