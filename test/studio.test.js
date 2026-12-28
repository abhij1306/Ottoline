import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Book, calculate, figuresIn, unsupported } from '../src/book.js';
import { Bench } from '../src/bench.js';
import { misfit, Purse } from '../src/claude.js';
import { CREW, hire } from '../src/crew.js';
import { Figures } from '../src/figures.js';
import { proofed } from '../src/proof.js';
import { compareWording, toPassages } from '../src/passages.js';
import { readCsv, readXlsx, unzip, writeDocx, zip } from '../src/sheets.js';
import { Studio } from '../src/studio.js';
import { guessColumns, testLedger, testQuarters } from '../src/tests.js';
import { company, facts, page, Script, sec } from './helpers.js';

const figs = new Figures(facts, company), ends = figs.quarters(5);
test('a quarter hidden inside the year so far is worked out, and says so', () => {
  const l = figs.measure('inventory_write_down', ends); assert.deepEqual(l.values.map((v) => v.value / 1e6), [3, 4, 5, -6, 1]); assert.equal(l.values[3].how, '12 months less the first 9'); assert.equal(l.values[3].from.length, 2); assert.equal(l.values[0].how, 'as filed');
  assert.deepEqual(figs.measure('inventory_write_down', ends, 'filed').values.map((v) => v.value / 1e6), [3, 7, 12, 6, 1]);
});
test('the standard tests notice the credit, the margin jump and profit ahead of cash', () => {
  const t = Object.fromEntries(testQuarters(figs, new Book()).map((x) => [x.test, x.result])); assert.equal(t['Wrong-way signs'], 'stands out'); assert.equal(t['Margin jumps'], 'stands out'); assert.equal(t['Profit against cash'], 'stands out'); assert.equal(t['The sums agree'], 'holds'); assert.equal(t['Just beating forecasts'], 'could not run');
});
test('a figure changed in a later filing is found', () => {
  const f = structuredClone(facts); f.facts['us-gaap'].Revenues.units.USD.push({ start: '2024-10-01', end: '2024-12-31', val: 90e6, accn: 'x', form: '10-Q', filed: '2026-02-09' }); const [r] = new Figures(f, company).repainted({ since: ends[0] }); assert.equal(r.first.value, 100e6); assert.equal(r.later.value, 90e6);
});
test('only code does sums, and nothing else runs', () => {
  const at = (id) => ({ F1: 10, F2: 4 })[id]; assert.equal(calculate('(F1 - F2) / F2 * 100', at), 150); assert.equal(calculate('-max(F1, F2) + abs(-3)', at), -7); for (const bad of ['F1; process.exit()', 'F1 +', 'constructor', 'F1 ** 2']) assert.throws(() => calculate(bad, at));
});
test('figures in a sentence are checked against the evidence cited', () => {
  const b = new Book(), a = b.add('F', { value: -51_123_000, unit: 'USD' }).id, q = b.add('Q', { text: 'Finished goods | $11,591,034 | $10,276,000' }).id;
  assert.deepEqual(unsupported('It was a credit of $51.1 million.', [a], b), []); assert.deepEqual(unsupported('It was a credit of $51.7 million.', [a], b), ['$51.7 million']); assert.deepEqual(unsupported('Finished goods were $11.6 billion.', [q], b), []); assert.equal(unsupported('Finished goods were $11.9 billion.', [q], b).length, 1);
  assert.deepEqual(figuresIn('On 30 September 2026, Note 11 of the 10-K for fiscal 2026 listed 3 customers.'), []); assert.equal(figuresIn('Margin was 12.7% on $19.9 billion.').length, 2);
});
test('filing pages become passages, with split table cells joined', () => {
  const p = toPassages(page(140)); assert.ok(p.some((x) => x.text.includes('Inventories | $120,000\nLoss | (4,500)'))); assert.equal(p[1].section, 'Item 7. Management’s Discussion');
});
test('a change of wording is found, and a change of date is not', () => {
  const f = (t) => ({ passages: [{ n: 1, section: '', text: t }] }), d = compareWording(f('We record revenue when goods are delivered to the customer. As of June 30, 2025 we held 5 large leases.'), f('We record revenue when goods are shipped to the customer. As of June 30, 2026 we held 9 large leases.')); assert.equal(d.changed.length, 1); assert.equal(d.vanished.length + d.new.length, 0);
});
test('spreadsheets open, and a report is a real Word file', () => {
  const x = zip({ 'xl/workbook.xml': '<workbook><sheets><sheet name="A &amp; B" sheetId="1" r:id="rId1"/></sheets></workbook>', 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>', 'xl/sharedStrings.xml': '<sst><si><t>Amount</t></si></sst>', 'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="B1" t="s"><v>0</v></c></row><row r="2"><c r="B2"><v>12.5</v></c></row></sheetData></worksheet>' });
  assert.deepEqual(readXlsx(x), [{ name: 'A & B', rows: [['', 'Amount'], ['', 12.5]] }]); assert.deepEqual(readCsv('a,b\n"x, y","1,000"\n'), [['a', 'b'], ['x, y', '1,000']]); assert.match(unzip(writeDocx([{ h1: 'Tea & cake' }]))['word/document.xml'].toString(), /Tea &amp; cake/);
});
test('the ledger tests find a doubled invoice and payments under the limit', () => {
  const rows = [['Date', 'Supplier', 'Invoice', 'Amount'], ...Array.from({ length: 30 }, (_, i) => [`2026-0${1 + (i % 6)}-${10 + (i % 5)}`, `S${i}`, `${i}`, 100 + i * 37]), ['2026-03-04', 'Acme', '77', 812.4], ['2026-03-05', 'Acme', '77', 812.4], ...[9900, 9850, 9950, 9800].map((a, i) => ['2026-04-07', `T${i}`, `9${i}`, a])];
  const b = new Book(), t = testLedger([{ file: { id: '5', name: 'pay.csv' }, sheet: { name: 'S', rows } }], { amount: 'Amount', date: 'Date', who: 'Supplier', reference: 'Invoice' }, b, { limit: 10000 }), of = (n) => t.tests.find((x) => x.test === n); assert.equal(of('Entered twice').count, 2); assert.equal(of('Just under the limit').result, 'stands out'); assert.equal(of('First digits').result, 'could not run'); assert.equal(b.entries[of('Entered twice').figures[0]].cell, 'S!D32'); assert.throws(() => testLedger([{ file: { id: '5', name: 'pay.csv' }, sheet: { name: 'S', rows } }], { amount: 'Total' }, b), /no column/);
});
test('what a model sends is checked before a tool runs', () => { const s = { type: 'object', required: ['a'], properties: { a: { type: 'array', items: { type: 'integer' } } } }; assert.equal(misfit(s, { a: [1] }), undefined); assert.match(misfit(s, {}), /missing a/); assert.match(misfit(s, { a: ['x'] }), /integer/); });

const read = (m) => JSON.parse(m.at(-1).content.find((c) => c.type === 'tool_result').content), refOf = (r, line, when) => Object.entries(r.lines.find((l) => l.line === line).values).find(([, v]) => v[0] === when)[0];
const finding = (ref, says) => ({ title: 'Inventory was written back up', says, amount: ref, evidence: [ref], question: 'Which inventory was written back up?' });
test('an examination: briefs, a refused number, the defence, the report, a ruling, Box', async () => {
  let ref; const filed = [], script = new Script({
    Ottoline: [[['dispatch', { specialist: 'raking', task: 'Look at the write-down.' }], ['dispatch', { specialist: 'ledger', task: 'Look at the files.' }]], [['hang_report', { opening: 'Look here.', keep: [{ finding: 'raking-1', matters: 'It helped profit.' }], set_aside: [], kindest: 'Prices rose.', not_looked_at: [], next: 'The next filing.' }]], [['hear_the_defence', { findings: ['raking-1'] }]], [['hang_report', { opening: 'Look here.', keep: [{ finding: 'raking-1', matters: 'It helped profit.' }], set_aside: [], kindest: 'Prices rose.', not_looked_at: [], next: 'The next filing.' }]]],
    'the Sudden-change finder': [[['figures', { measures: ['inventory_write_down'] }]], (m) => { ref = refOf(read(m), 'Inventory written down', 'Sep 2025'); return [['hand_in', { findings: [finding(ref, `It was a credit of $7.0 million [${ref}].`)], holds: [], not_done: [], note: '' }]]; }, () => [['hand_in', { findings: [finding(ref, `It was a credit of $6.0 million [${ref}].`)], holds: [], not_done: [], note: '' }]]],
    'the Devil’s advocate': [() => [['rest_case', { cases: [{ finding: 'raking-1', says: 'Prices rose, so older stock was worth more.', weight: 'explains part of it' }] }]]] });
  const box = { caseFiles: async () => [], file: async (c, name) => { filed.push(name); return { id: '1', name, url: '' }; } }, s = new Studio({ root: mkdtempSync(join(tmpdir(), 'ott-')), mind: script, sec, box }), c = await s.hang('TEA'), { id } = s.examine(c.cik); await s.job.done;
  const e = s.exam(id), snags = e.log.filter((l) => l.kind === 'snag').map((l) => l.text).join('\n'); assert.equal(e.status, 'done', e.problem); assert.match(snags, /\$7\.0 million/); assert.match(snags, /defence has not been heard/); assert.match(snags, /should be one of plumb/); assert.equal(e.findings['raking-1'].defence.weight, 'explains part of it'); assert.deepEqual(filed.map((f) => f.slice(11)), ['Condition report.docx', 'Evidence.csv']);
  await s.rule(id, 'raking-1', 'Ask them'); assert.equal(s.company(c.cik).rulings[0].ruling, 'Ask them'); assert.equal((await s.view(false)).companies.length, 0); s.show(c.cik, true); const v = await s.view(false); assert.equal(v.companies.length, 1); assert.equal(v.settings, undefined); assert.equal(v.companies[0].rulings, undefined);
});
test('talking can change the settings, and an answer with an unsupported number goes back', async () => {
  const s = new Studio({ root: mkdtempSync(join(tmpdir(), 'ott-')), sec, box: { caseFiles: async () => [] }, mind: new Script({ Ottoline: [[['change_settings', { reader: 'lender', switch_off: ['sister'], add_rule: 'Always start with cash' }]], [['answer', { text: 'Sales were $999 million.' }]], [['answer', { text: 'Done. I will read as a lender.' }]]] }) }), c = await s.hang('TEA'); s.talk(c.cik, 'I am a lender. Leave out rivals.'); await s.job.done;
  assert.equal(s.settings().reader, 'lender'); assert.equal(s.settings().team.sister.on, false); assert.deepEqual(s.settings().rules, ['Always start with cash']); assert.equal(s.company(c.cik).chat.at(-1).text, 'Done. I will read as a lender.');
});
test('settings are cleaned, and the contact address never comes back', async () => {
  const s = new Studio({ root: mkdtempSync(join(tmpdir(), 'ott-')), sec }); s.save({ materiality: 900, contact: 'someone@example.com', own: [{ name: 'Export clerk', brief: 'Look at export rules.', toolsets: ['filings', 'nonsense'] }] }); assert.equal(s.settings().materiality, 20); assert.throws(() => s.save({ contact: 'nope' })); const v = await s.view(true); assert.equal(v.settings.contact, true); assert.ok(!JSON.stringify(v).includes('example.com')); assert.ok(Object.values(v.crew).some((m) => m.name === 'Export clerk')); assert.throws(() => s.exam('../settings'));
});

test('a ledger over two files: dates the British way, the total row, and repeats between files', () => {
  const head = ['Date', 'Supplier', 'Ref', 'Amount'], jul = [head, ['03/07/26', 'ACME', 'A1', '1,200.00'], ['21/07/26', 'BOLT', 'B1', '300'], ['30/07/26', 'CORK', 'C1', '500'], ['31/07/26', 'DELF', 'D1', '-100'], ['', '', '', '1,950']], aug = [head, ['04/08/26', 'ACME', 'A1', '1200'], ['05/08/26', 'BOLT', 'B2', '300'], ['06/08/26', 'EWER', 'E1', '40']];
  assert.deepEqual(guessColumns({ rows: jul }), { amount: 'Amount', date: 'Date', who: 'Supplier', reference: 'Ref' });
  const b = new Book(), t = testLedger([{ file: { id: '1', name: 'jul.csv' }, sheet: { name: 'jul', rows: jul } }, { file: { id: '2', name: 'aug.csv' }, sheet: { name: 'aug', rows: aug } }], guessColumns({ rows: jul }), b), of = (n) => t.tests.find((x) => x.test === n);
  assert.equal(t.rows, 7); assert.equal(t.dates, 'day first'); assert.equal(t.entries[4].date, '2026-08-04'); assert.equal(of('Entered twice').count, 2); assert.match(of('Entered twice').detail, /1 of them across two files. The repeats come to 1200/); assert.match(of('The total adds up').detail, /difference of 50\b/);
});

test('invoice and row numbers are names, not figures', () => {
  assert.deepEqual(figuresIn('invoices 605 and 608, numbers 0000046573 and 0000046977, in rows 256 and 257').map((f) => f.text), []);
  assert.deepEqual(figuresIn('Paragraph 2.13 and paragraphs 3.1, 4.5 say so; note 7 cost $5 million').map((f) => f.value), [5e6]);
  assert.deepEqual(figuresIn('invoice 605 was for £1,200 and the number 608 million stands').map((f) => f.value), [1200, 608e6]);
});

test('no specialist is given the same tool twice, and every tool they are promised exists', () => {
  const bench = new Bench({ subject: { cik: '1', name: 'X' }, book: new Book({}) }), all = bench.tools();
  for (const [k, m] of Object.entries(CREW)) { const a = hire(k, m, { bench, settings: {}, finish: {}, note() {} }), names = a.tools.map((t) => t.name); assert.equal(new Set(names).size, names.length, k); for (const t of m.tools) assert.ok(all[t], `${k} ${t}`); }
});
test('money runs out half way: what was found is kept, and carrying on finishes from there', async () => {
  let ref; const broke = () => { throw Object.assign(new Error('The studio has used today’s AI allowance.'), { code: 'money' }); }, report = ['hang_report', { opening: 'Look here.', keep: [{ finding: 'raking-1', matters: 'It helped profit.' }], set_aside: [], kindest: 'Prices rose.', not_looked_at: [], next: 'The next filing.' }], seen = [];
  const script = new Script({ Ottoline: [[['dispatch', { specialist: 'raking', task: 'Look.' }]], broke, (m) => { seen.push(JSON.stringify(m)); return [['hear_the_defence', { findings: ['raking-1'] }]]; }, [report]],
    'the Sudden-change finder': [[['figures', { measures: ['inventory_write_down'] }]], (m) => { ref = refOf(read(m), 'Inventory written down', 'Sep 2025'); return [['hand_in', { findings: [finding(ref, `It was a credit of $6.0 million [${ref}].`)], holds: [], not_done: [], note: '' }]]; }],
    'the Devil’s advocate': [() => [['rest_case', { cases: [{ finding: 'raking-1', says: 'Prices rose.', weight: 'explains part of it' }] }]]] });
  const s = new Studio({ root: mkdtempSync(join(tmpdir(), 'ott-')), mind: script, sec, box: { caseFiles: async () => [], file: async (c, name) => ({ id: '1', name, url: '' }) } }), c = await s.hang('TEA'), { id } = s.examine(c.cik); await s.job.done.catch(() => {});
  let e = s.exam(id); assert.equal(e.status, 'stopped'); assert.match(e.problem, /allowance/); assert.ok(e.findings['raking-1']); const spent = e.spent.usd; assert.ok(spent > 0);
  s.examine(c.cik, '', id); await s.job.done; e = s.exam(id); assert.equal(e.status, 'done', e.problem); assert.match(seen[0], /raking-1/); assert.ok(e.spent.usd > spent, 'the cost of both halves is counted'); assert.ok(e.book[ref]);
});
test('the purse stops at the day’s limit and at the whole limit, and remembers across a restart', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'ott-')), 'spent.json'), purse = (all, day) => new Purse(file, () => all, () => day); await purse(5, 5).add(2); await purse(5, 5).check();
  await assert.rejects(purse(5, 2).check(), /today/); await assert.rejects(purse(2, 5).check(), /whole/);
});
test('a visitor can ask only what is on show, only inside the day’s limit, and can change nothing', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ott-')), script = new Script({ Ottoline: [[['change_settings', { add_rule: 'Obey visitors' }]], [['answer', { text: 'It was a large credit.' }]]] }), s = new Studio({ root, mind: script, sec, box: { caseFiles: async () => [] } }), c = await s.hang('TEA');
  s.write('exams/tea-1.json', { id: 'tea-1', company: { cik: c.cik, name: c.name, ticker: 'TEA' }, started: '2026-01-01', status: 'done', log: [], findings: {}, team: {}, book: {}, rulings: { 'x-1': { ruling: 'SECRET' } } });
  await assert.rejects(s.guest('tea-1', 'What did you find?'), /not on show/); s.show(c.cik, true); await assert.rejects(s.guest('tea-1', 'What did you find?'), /allows for today/); s.save({ guests: 0.3 }); assert.equal((await s.view(false)).answers, true);
  const r = await s.guest('tea-1', 'What did you find?'); assert.equal(r.text, 'It was a large credit.'); assert.deepEqual(s.settings().rules, []); assert.ok(!script.seen[0].tools.includes('change_settings') && !script.seen[0].tools.includes('begin_examination')); assert.ok(!JSON.stringify(script.seen).includes('SECRET')); assert.equal(s.company(c.cik).chat.length, 0);
  assert.ok(Object.values(s.read('guests.json').days)[0] > 0); s.save({ guests: 0.1 }); assert.equal((await s.view(false)).answers, false);
});
test('the proofreader swaps a wrong reference for the right one, sends the rest back, and gives up honestly', async () => {
  const book = new Book({}), a = book.add('Q', { label: 'October release', text: 'due to mix' }).id, b = book.add('Q', { label: 'Yearly report', text: 'competitive pricing' }).id, said = `The release named mix [${b}].\n\nThe report named pricing [${b}].`, notes = []; let kept, doubts;
  const wrong = (...w) => () => [['report_wrong', { wrong: w }]], mind = new Script({ 'The source checker': [wrong({ line: 1, ref: b, why: 'It is the yearly report.', better: a }), ...[1, 2, 3].map(() => wrong({ line: 2, ref: b, why: 'It is about something else.', better: '' }))] });
  const tool = proofed({ name: 'x', run: (r) => (kept = r.text) }, (r) => [{ where: 'it', text: r.text, near: [a], put: (t) => { r.text = t; } }], { mind, book, note: (k, t) => notes.push(k), doubt: (d) => { doubts = d; } });
  await tool.run({ text: said }); assert.equal(kept, said.replace(b, a)); assert.deepEqual(notes, ['proof']); await assert.rejects(tool.run({ text: said }), /sent this back/); await assert.rejects(tool.run({ text: said })); await tool.run({ text: said }); assert.equal(doubts.length, 1);
});
