import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Studio } from '../src/studio.js';
import { Script, sec } from './helpers.js';

const showing = async (answer) => {
  const root = mkdtempSync(join(tmpdir(), 'ott-')), s = new Studio({ root, mind: new Script({ Ottoline: Array.from({ length: 60 }, () => [['answer', { text: answer }]]) }), sec, box: { caseFiles: async () => [] } }), c = await s.hang('TEA');
  s.write('exams/tea-1.json', { id: 'tea-1', company: { cik: c.cik, name: c.name, ticker: 'TEA' }, started: '2026-01-01', status: 'done', focus: 'PRIVATE WISH', log: [], findings: {}, team: {}, book: { Q1: { id: 'Q1', text: 'WHISPER', heard: { call: 'b'.repeat(14) } }, F1: { id: 'F1', value: 1 } }, tests: [{ test: 'The earnings call', call: 'b'.repeat(14) }, { test: 'Other' }] });
  mkdirSync(join(root, 'calls'), { recursive: true }); writeFileSync(join(root, 'calls', `${'b'.repeat(14)}.json`), JSON.stringify({ id: 'b'.repeat(14), cik: c.cik, date: '2026-01-01', file: { id: '9', name: 'board.mp3' }, turns: [] })); s.show(c.cik, true); return { s, c, root };
};

test('a script can’t use up the questions meant for everyone, nor go past the day’s limit', async () => {
  const { s } = await showing('Yes.'); s.save({ guests: 1 }); let ok = 0; for (let i = 0; i < 30; i++) await s.guest('tea-1', 'What did you find?', [], '203.0.113.9').then(() => ok++, () => {}); assert.ok(ok >= 1 && ok <= 12, `${ok}`);
  assert.equal((await s.guest('tea-1', 'What did you find?', [], '203.0.113.10')).text, 'Yes.'); assert.ok(!JSON.stringify([...s.shares.of]).includes('203.0'), 'addresses are not kept');
  for (let i = 0; i < 400; i++) await s.guest('tea-1', 'What did you find?', [], `203.0.113.${i}`).catch(() => {}); assert.ok(Object.values(s.read('guests.json').days)[0] <= 1.0001);
});
test('looking at companies has a share for each visitor, and works without an address', async () => {
  const { s } = await showing('Yes.'); for (let i = 0; i < 60; i++) s.count('198.51.100.1'); assert.throws(() => s.count('198.51.100.1'), /one visitor’s share/); s.count('198.51.100.2'); s.count(''); s.count(undefined);
});
test('visitors see nothing of a recording the owner gave, nor what the owner asked for', async () => {
  const { s, c } = await showing('Yes.'), v = JSON.stringify(await s.view(false)); assert.ok(!v.includes('PRIVATE WISH')); assert.ok(JSON.stringify(await s.view(true)).includes('PRIVATE WISH'));
  const e = s.open(s.exam('tea-1')); assert.deepEqual(Object.keys(e.book), ['F1']); assert.deepEqual(e.tests.map((t) => t.test), ['Other']); assert.equal(s.calls(c.cik, false).length, 0); assert.equal(s.calls(c.cik).length, 1);
});
test('no link into the owner’s Box and no cost reaches a visitor', async () => {
  const { s } = await showing('Yes.'), c = s.hangOwn('Lantern', 'GBP'); s.show(c.cik, true); const e = s.open({ company: { cik: c.cik, own: true }, spent: { usd: 1 }, focus: 'x', settings: {}, tests: [], book: { B1: { id: 'B1', url: 'https://app.box.com/file/1', value: 2 } } }); assert.ok(!/box\.com|spent|focus|settings/.test(JSON.stringify(e))); assert.equal(e.book.B1.value, 2);
  assert.equal((await s.view(false)).companies[0].ticker, 'TEA');
});
test('a visitor can challenge a quick check, within the same limits, but not a company’s private books', async () => {
  const { s } = await showing('Yes.'); s.save({ guests: 1 }); const cik = (await s.easel('TEA', false)).company.cik; assert.equal((await s.guest(undefined, 'I doubt finding 1', [], '203.0.113.9', cik)).text, 'Yes.');
  const own = s.hangOwn('Lantern', 'GBP'); for (const x of [own.cik, undefined, '../settings']) await assert.rejects(s.guest(undefined, 'What is in it?', [], '203.0.113.9', x), /Which company/);
  let ok = 0; for (let i = 0; i < 30; i++) await s.guest(undefined, 'I doubt finding 1', [], '203.0.113.8', cik).then(() => ok++, () => {}); assert.ok(ok >= 1 && ok <= 12, `${ok}`);
});
test('why a check stands out is looked up once, and only for a check that did', async () => {
  const { s } = await showing('Because.'); s.save({ guests: 1 }); const e = await s.easel('TEA', false), x = e.tests.find((t) => t.result === 'stands out' && t.sides), steps = []; await assert.rejects(s.guest(undefined, '', [], '203.0.113.7', e.company.cik, { why: 'No such check' }), /no such finding/); if (!x) return;
  const ask = () => s.guest(undefined, '', [], '203.0.113.7', e.company.cik, { why: x.test, step: (y) => steps.push(y) }); assert.equal((await ask()).text, 'Because.'); assert.ok(steps.every((y) => y.text && !/undefined/.test(y.text))); s.save({ guests: 0 }); assert.equal((await ask()).text, 'Because.', 'the kept answer costs nothing');
});
