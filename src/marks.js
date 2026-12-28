// Marks Ottoline's checks on cases with a known ending, seen as they stood before anyone knew. Practice cases are for
// finding what to change, others judge a change, and the last are opened only for the final mark.
import { createHash } from 'node:crypto';
import { Book } from './book.js';
import { Kept } from './known.js';
import { testQuarters } from './quick.js';

/** The same company always falls on the same side, whatever else is in the set. */
export const half = (k) => ['practice', 'practice', 'judge', 'final'][createHash('sha256').update(`${k.cik}`).digest()[0] % 4];
export const runKept = (k, opts) => testQuarters(new Kept(k), new Book({}), { trade: k.trade ?? '', filings: new Kept(k).filings, today: k.day, said: k.said && { weak: k.said.controls && { s: k.said.controls }, doubt: k.said.concern && { s: k.said.concern }, report: k.said.report && { form: k.said.report[0], filed: k.said.report[1] } }, ...opts });
/** For each check: how often it stands out before a withdrawal, and how often at a company where nothing followed. */
export function count(cases, opts) {
  const t = {}; for (const k of cases) for (const x of runKept(k, opts)) { if (x.result === 'could not run') continue; const y = (t[x.test] ??= { bad: 0, badOdd: 0, well: 0, wellOdd: 0 }), b = k.kind === 'withdrawn' ? 'bad' : 'well'; y[b]++; if (x.result === 'stands out') y[`${b}Odd`]++; }
  return t;
}
/** Chance that a troubled company is put above a sound one. 0.5 is a coin toss. */
export function order(rows) { const s = [...rows].sort((a, b) => a.score - b.score); let sum = 0, i = 0; while (i < s.length) { let j = i; while (j < s.length && s[j].score === s[i].score) j++; for (let k = i; k < j; k++) if (s[k].bad) sum += (i + j + 1) / 2; i = j; } const b = s.filter((x) => x.bad).length, w = s.length - b; return b && w ? (sum - (b * (b + 1)) / 2) / (b * w) : 0; }
