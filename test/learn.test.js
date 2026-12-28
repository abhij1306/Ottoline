import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { Book } from '../src/book.js';
import { admits } from '../src/everyday.js';
import { asOf } from '../src/known.js';
import { adopt, learn, prepare, round } from '../src/learn.js';
import { makeList, markList } from '../src/lists.js';
import { half } from '../src/marks.js';
import { allowed, method, START } from '../src/method.js';
import { missesOf } from '../src/propose.js';
import { Studio } from '../src/studio.js';
import { testLedger } from '../src/tests.js';
import { company, facts, Script, sec } from './helpers.js';

const cases = JSON.parse(gunzipSync(readFileSync(new URL('../known/cases.json.gz', import.meta.url)))), good = { name: 'Stock against sales', asks: 'Did stock grow faster than sales?', sum: '(now(inventory) / ago(inventory) - year(sales) / before(sales)) * 100', unit: 'points', when: 'over', limit: 30, above: ['before(sales)'], left: 'ago(inventory)', right: 'now(inventory)', first: 'Stock was ago(inventory)', second: 'and is now now(inventory)', what: 'It grew {result} faster.', matters: 'Stock that does not sell loses worth.', innocent: 'A new product may be coming.', question: 'Why did stock grow?' };

test('a check she writes herself may hold one sum over filed figures, in calm words, and nothing else', () => {
  assert.ok(allowed(good)); for (const [k, v] of [['sum', 'process.exit()'], ['sum', 'now(secret) * 2'], ['sum', 'year(inventory)'], ['sum', '5 + 5'], ['matters', 'This is fraud.'], ['left', '12'], ['when', 'always']]) assert.throws(() => allowed({ ...good, [k]: v }), undefined, `${k}: ${v}`);
});
test('the known cases show only what was filed before the day she looks', () => {
  const seen = asOf(facts, company, '2025-06-01'); const l = seen.measure('inventory', seen.quarters(5)); assert.ok(l.values.filter(Boolean).every((v) => v.from.every((f) => f.filed <= '2025-06-01'))); assert.ok(seen.quarters(5).at(-1) < '2025-06-01');
  for (const k of cases) assert.ok(k.filings.every((f) => (f.filed ?? f[2]) <= k.day), k.name); assert.equal(new Set(cases.map((k) => k.cik)).size, cases.length);
  assert.deepEqual([...new Set(cases.map(half))].sort(), ['final', 'judge', 'practice']);
});
test('a round keeps only what helps on unseen cases, never reads the final set, and can be taken back', () => {
  const some = cases.filter((_, i) => i % 3 === 0), was = { version: 0, checks: [], weights: {} }, r = learn(some, was, { more: [{ ...good, sum: 'now(inventory) / now(inventory)' }], only: true }), told = round(r, was), next = adopt(was, r, told);
  assert.equal(told.tried, 1); assert.equal(told.kept, 0); assert.equal(next.checks.length, 0); assert.equal(next.last.version, 0); assert.ok(told.after.order >= 0.5);
  const all = Object.values(r.method.counts).map((c) => c.bad[1]), open = some.filter((k) => half(k) !== 'final' && k.kind !== undefined).length; assert.ok(Math.max(...all) <= open);
});
test('what Claude is shown of a missed case names no company and no year', () => {
  const some = cases.filter((k) => half(k) === 'practice').slice(0, 120), text = missesOf(prepare(some, { version: 0, checks: [], weights: {} }), () => 0); assert.ok(text.length > 1000); assert.doesNotMatch(text, /\b20[12]\d\b/);
  for (const k of some) assert.ok(!text.includes(k.name), k.name);
});
test('planted problems in a list are found, and harmless look-alikes are left alone', () => {
  let found = 0, of = 0, fooled = 0; for (let n = 9001; n <= 9030; n++) { const l = makeList(n), m = markList(l, testLedger([{ file: { id: '1', name: 'l.csv' }, sheet: l.sheet }], { amount: 'Amount', date: 'Date', who: 'Supplier', reference: 'Number' }, new Book({}), {}).tests); found += m.found.filter((x) => x.by.length).length; of += m.found.length; fooled += m.fooled.filter((x) => x.by.length).length; }
  assert.ok(found / of > 0.95, `${found} of ${of}`); assert.equal(fooled, 0);
});
test('a doubt that is only a warning is not read as a doubt', () => {
  const says = (text) => admits([{ n: 1, text, url: '' }]); assert.ok(says('These conditions raise substantial doubt about the Company’s ability to continue as a going concern.').doubt); assert.equal(says('If we fail to raise money there could be substantial doubt about our ability to continue as a going concern.').doubt ?? null, null);
  assert.ok(says('Management concluded that our disclosure controls and procedures were not effective as of the end of the period.').weak); assert.equal(says('Our internal control over financial reporting could be not effective if we grow too quickly in the years ahead.').weak ?? null, null);
});
test('undo takes back the last change, and the record says so', () => {
  const s = new Studio({ root: mkdtempSync(join(tmpdir(), 'ott-')), sec, mind: new Script({}), box: { caseFiles: async () => [] } }); method.now = START; const n = START.rounds.length; assert.equal(s.learned(false).undo, undefined); const x = s.unlearn(); assert.equal(x.rounds.length, n); assert.ok(x.rounds.some((r) => r.undone)); assert.equal(method.now.checks.length, 0); assert.throws(() => s.unlearn(), /nothing to take back/); method.now = START;
});
