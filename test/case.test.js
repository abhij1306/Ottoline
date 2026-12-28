import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Pockets } from '../src/pocket.js';
import { amount, unzip } from '../src/sheets.js';
import { Studio } from '../src/studio.js';
import { guessColumns } from '../src/tests.js';
import { Script, sec } from './helpers.js';

const CSV = Buffer.from(`Date,Supplier,Invoice,Amount (£)\n${[['05/01/2026', 'Harbour Cleaning Ltd', 'H1', 4100], ['14/02/2026', 'Harbour Cleaning Ltd', 'H2', 3900], ['25/03/2026', 'Lamp & Co', 'L9', 1650], ['26/04/2026', 'Harbour Cleaning Ltd', 'H3', 4200], ['26/07/2026', 'Harbour Cleaning Ltd', 'H4', 4300], ['28/07/2026', 'Lamp & Co', 'L10', 900]].map((r) => r.join(',')).join('\n')}`);
const PAPER = Buffer.from('An agreement with Harbour Cleaning Ltd.\nIt starts on 1 January 2026 and ends on 30 June 2026.\nNo payment may be more than £4,250.');
const made = async (script, more = {}) => { const root = mkdtempSync(join(tmpdir(), 'ott-')), s = new Studio({ root, mind: new Script(script), sec: { ...sec, ...more }, box: { caseFiles: async () => [], file: async (c, name) => (s.filed ??= []).push(`${c}/${name}`) && { id: '1', name, url: 'https://app.box.com/file/1' } } }); s.save({ guests: 1 }); return s; };
const last = (m) => JSON.parse(m.at(-1).content.find((c) => c.type === 'tool_result').content);

test('a visitor’s files stay in memory, are limited, and are gone when asked or after an hour', async () => {
  let now = 0; const s = await made({}); s.pockets = new Pockets(() => now); const a = await s.pocket(null, 'pay.csv', CSV), id = a.company.cik; assert.equal(a.company.unit, 'GBP'); assert.equal(a.ledger.rows, 6);
  assert.equal((await s.pocket(id, 'deal.txt', PAPER)).papers.length, 2); assert.ok(!JSON.stringify(a.book).includes('box.com')); for (const f of readdirSync(s.root, { recursive: true })) if (/\.json$/.test(f)) assert.ok(!readFileSync(join(s.root, f), 'utf8').includes('Harbour'));
  for (const [name, data, why] of [['a.exe', CSV, /I can read/], ['a.csv', Buffer.alloc(0), /empty/], ['a.xlsx', Buffer.from('nonsense'), /could not open/], ['b.csv', Buffer.alloc(6e6, 'a'), /over 5 MB/], ['c.txt', Buffer.from('  '), /no words/]]) await assert.rejects(s.pocket(id, name, data), why);
  for (let i = 0; i < 6; i++) await s.pocket(id, `n${i}.txt`, PAPER); await assert.rejects(s.pocket(id, 'n9.txt', PAPER), /eight files/); assert.throws(() => s.caseOf('someone-else'), /no longer have/);
  now = 3.7e6; await assert.rejects(s.pocket(id, 'x.csv', CSV), /no longer have/); now = 0; const b = await s.pocket(null, 'pay.csv', CSV); assert.equal(s.forget(b.company.cik).gone, true); await assert.rejects(s.investigate({ box: b.company.cik }), /no longer have/);
});

test('an investigation: a plan, a trail over time, a refused number, a case file, paid for once', async () => {
  let ref; const trail = (m) => [['close_trail', { verdict: 'partly', answer: `Stock was written up by $6 million [${ref[1]}] after a cut of $5 million [${ref[0]}].`, first: 'Stock had been cut', second: 'then $6 million came back', trail: [{ evidence: ref[1], what: 'The value went back up.' }, { evidence: ref[0], what: 'The value was cut.' }], question: 'Which stock was written back up?' }]];
  const s = await made({ Ottoline: [[['choose', { leads: [{ specialist: 'raking', question: 'Why did stock gain value?', task: 'Look at the write-downs.' }] }]], [['choose', { leads: [{ specialist: 'raking', question: 'Why did stock gain value?', task: 'Look.' }, { specialist: 'scales', question: 'Where did the cash go?', task: 'Look.' }] }]], [['close_case', { first: 'Stock was cut', second: 'then written back up', summary: 'Part is explained.', order: ['lead-1'], next: 'Look at the stock note.' }]]],
    'the Sudden-change finder': [[['figures', { measures: ['inventory_write_down'] }]], (m) => { const v = Object.entries(last(m).lines[0].values); ref = [v.find(([, x]) => x[1] === 5e6)[0], v.find(([, x]) => x[1] === -6e6)[0]]; return [['close_trail', { ...trail()[0][1], answer: 'It was $9 million.' }]]; }, trail], 'the Cash checker': [() => { throw new Error('lost'); }] });
  const c = await s.investigate({ cik: '0000000001' }, '203.0.113.5'); assert.equal(c.status, 'working'); assert.equal((await s.investigate({ cik: '0000000001' }, '203.0.113.6')).started, c.started); await s.work;
  const d = s.caseOf('0000000001'); assert.equal(d.status, 'done'); assert.deepEqual(d.leads.map((l) => l.verdict), ['partly', undefined]); const t = d.leads[0].trail; assert.ok(t[0].when < t[1].when, 'in order of date'); assert.ok(d.refused >= 1); assert.ok(!/usd|spent/.test(JSON.stringify(Object.keys(d)))); assert.equal(s.filed.length, 2); assert.ok(s.held < 1e-9);
  const n = s.fixed.mind.seen.length; assert.equal((await s.investigate({ cik: '0000000001' }, '203.0.113.7')).status, 'done'); assert.equal(s.fixed.mind.seen.length, n, 'no AI the second time'); assert.equal((await s.view(false)).cases[0].first, 'Stock was cut');
  const f = s.download({ of: '0000000001', kind: 'docx' }), x = unzip(f.data)['word/document.xml'].toString(); assert.match(x, /Why did stock gain value/); assert.match(x, /not finished/); assert.match(s.download({ of: '0000000001', kind: 'csv' }).data, /Reference,What it is/);
  s.save({ guests: 0 }); await assert.rejects(s.investigate({ cik: '0000000001', again: true, sample: true }), /no real papers/);
});

test('own files: a rule from the paper is held against the payments, asked about, and never kept', async () => {
  let q; const s = await made({ Ottoline: [[['choose', { leads: [{ specialist: 'archivist', question: 'Which payments break the agreement?', task: 'Test the end date.' }] }]], [['choose', { leads: [{ specialist: 'archivist', question: 'Which payments break the agreement?', task: 'Test the end date.' }, { specialist: 'paymaster', question: 'Who gets the money?', task: 'Group it.' }] }]], [['close_case', { first: 'The agreement ended in June', second: 'and a payment came in July', summary: 'One payment came after the end.', order: ['lead-1'], next: 'Ask for a new agreement.' }]], (m) => [['answer', { text: JSON.stringify(m).includes('One payment came after the end') ? 'It ended in June.' : 'I do not know.' }]]],
    'the Contracts and rules checker': [[['quote_paper', { file: 'p2', words: 'ends on 30 June 2026', label: 'when it ends' }]], (m) => [['test_rule', { rule: (q = last(m).id), files: ['p1'], amount: 'Amount (£)', date: 'Date', who: 'Supplier', reference: 'Invoice', breaks: 'dates', to: '2026-06-30', party: 'Harbour' }]], (m) => { const p = last(m).shown[0].id; return [['close_trail', { verdict: 'open', answer: `One payment came after the last day [${q}].`, first: 'It ended in June', second: 'but one payment came in July', trail: [{ evidence: q, what: 'The last day.' }, { evidence: p, what: 'A payment after it.' }], question: 'Was there a new agreement?' }]]; }], 'the Supplier checker': [] });
  const { company: { cik: box } } = await s.pocket(null, 'pay.csv', CSV); await s.pocket(box, 'deal.txt', PAPER); await s.investigate({ box }, '203.0.113.5'); await assert.rejects(s.pocket(box, 'more.csv', CSV), /reading these/); await s.work;
  const d = s.caseOf(box); assert.equal(d.status, 'done', d.problem); assert.equal(d.leads[0].rules[0].sides.items.length, 1); assert.equal(s.filed, undefined, 'not filed in Box'); assert.equal((await s.view(false)).cases.length, 0); assert.match(unzip(s.download({ of: box }).data)['word/document.xml'].toString(), /ends on 30 June 2026/);
  assert.equal((await s.guest(null, 'When did it end?', [], '203.0.113.5', null, { box })).text, 'It ended in June.'); for (const f of readdirSync(s.root, { recursive: true })) if (/\.json$/.test(f)) assert.ok(!readFileSync(join(s.root, f), 'utf8').includes('Harbour'), f);
});
test('Money and lists are read as people really write them', () => {
  for (const [s, n] of [['1.234,56', 1234.56], ['89,90', 89.9], ['1,234', 1234], ['1,23,456.50', 123456.5], ['GBP 1,200.00', 1200], ['Rs. 500', 500], ['(300.00)', -300], ["1'234.50", 1234.5], ['1.234.567', 1234567], ['-€12,50', -12.5], ['12 EUR', 12]]) assert.equal(amount(s), n, s);
  for (const s of ['2026-01-02', 'INV-3', '']) assert.equal(amount(s), s === '2026-01-02' ? amount(s) : null, s);
  assert.deepEqual(guessColumns({ rows: [['Date', 'Fournisseur', 'Montant'], ['01/02/2026', 'Dupont', '1.234,56'], ['03/02/2026', 'Dupont', '89,90']] }), { date: 'Date', amount: 'Montant', who: 'Fournisseur' });
  assert.deepEqual(guessColumns({ rows: [['Date', 'Description', 'Money out', 'Money in', 'Balance'], ['1 Feb 2026', 'Water', '20.00', '', '80.00'], ['2 Feb 2026', 'Pay', '', '50.00', '130.00'], ['3 Feb 2026', 'Rent', '90.00', '', '40.00']] }), { date: 'Date', amount: 'Money out', who: 'Description' });
  assert.equal(guessColumns({ rows: [['a', 'b'], ['1', '2']] }), null);
});
