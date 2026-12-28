import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Book, calculate, figuresIn, unsupported, wrongWay } from '../src/book.js';
import { Bench } from '../src/bench.js';
import { misfit, Mind, Purse } from '../src/claude.js';
import { ACCUSES, CREW, hire } from '../src/crew.js';
import { Figures } from '../src/figures.js';
import { quotePaper, searchPapers, testRule } from '../src/papers.js';
import { readPdf } from '../src/pdf.js';
import { plainWords } from '../src/plain.js';
import { proofed } from '../src/proof.js';
import { compareWording, toPassages } from '../src/passages.js';
import { readCsv, readDocx, readXlsx, unzip, writeDocx, zip } from '../src/sheets.js';
import { Clock } from '../src/clock.js';
import { Studio } from '../src/studio.js';
import { testQuarters } from '../src/quick.js';
import { guessColumns, testLedger } from '../src/tests.js';
import { company, facts, page, Script, sec } from './helpers.js';

const figs = new Figures(facts, company), ends = figs.quarters(5);
test('a quarter hidden inside the year so far is worked out, and says so', () => {
  const l = figs.measure('inventory_write_down', ends); assert.deepEqual(l.values.map((v) => v.value / 1e6), [3, 4, 5, -6, 1]); assert.equal(l.values[3].how, '12 months less the first 9'); assert.equal(l.values[3].from.length, 2); assert.equal(l.values[0].how, 'as filed');
  assert.deepEqual(figs.measure('inventory_write_down', ends, 'filed').values.map((v) => v.value / 1e6), [3, 7, 12, 6, 1]);
});
test('the quick checks find the credit, the margin jump and profit ahead of cash, and name both sides', () => {
  const book = new Book(), all = testQuarters(figs, book, { filings: company.filings }), of = (n) => all.find((x) => x.test === n); for (const n of ['A cost that became a gain', 'Profit and cash']) assert.equal(of(n).result, 'stands out', n);
  for (const t of all.filter((x) => x.result === 'stands out')) { for (const k of ['first', 'second', 'left', 'right', 'what', 'matters', 'innocent', 'question']) assert.ok(t.sides[k]?.length > 2, `${t.test}: ${k}`); for (const p of t.sides.pairs) assert.ok(book.get(p.left) && book.get(p.right)); assert.doesNotMatch(JSON.stringify(t.sides), /NaN|undefined|null|Infinity/); assert.ok(!ACCUSES.test(JSON.stringify(t.sides))); }
  assert.equal(of('The sums agree').result, 'holds'); assert.equal(of('A new auditor').result, 'holds'); assert.equal(testQuarters(figs, new Book(), { trade: 'State Commercial Banks' }).find((x) => x.test === 'Profit and cash').result, 'could not run');
});
test('the list of filings says when accounts were withdrawn or came late', () => {
  const filings = [{ id: 'n', form: 'NT 10-K', filed: '2026-02-01', items: '', url: 'u' }, { id: 'w', form: '8-K', filed: '2026-01-05', items: '4.02,9.01', url: 'u' }, { id: 'o', form: '8-K', filed: '2020-01-05', items: '4.01', url: 'u' }, ...company.filings], all = testQuarters(figs, new Book(), { filings, today: '2026-12-28' }), of = (n) => all.find((x) => x.test === n);
  assert.equal(of('Accounts withdrawn').result, 'stands out'); assert.equal(of('A late report').result, 'stands out'); assert.equal(of('A new auditor').result, 'holds', 'six years ago is not news');
});
test('a year’s figure labelled as one quarter is not believed, and the sales line that fits is used', () => {
  const f = structuredClone(facts), g = f.facts['us-gaap'], rows = g.NetIncomeLoss.units.USD, whole = rows.find((r) => r.start === '2024-10-01' && r.end === '2025-09-30'); rows.push({ ...whole, start: '2025-07-01' });
  const l = new Figures(f, company).measure('net_income', ends); assert.equal(l.values[3].value, 20e6); assert.match(l.values[3].how, /less the first/);
  g.RevenueFromContractWithCustomerExcludingAssessedTax = structuredClone(g.Revenues); for (const r of g.RevenueFromContractWithCustomerExcludingAssessedTax.units.USD) r.val *= 0.4; assert.equal(new Figures(f, company).measure('sales', ends).tag, 'Revenues');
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
  assert.deepEqual(readXlsx(x), [{ name: 'A & B', rows: [['', 'Amount'], ['', 12.5]] }]); assert.deepEqual(readCsv('a,b\n"x, y","1,000"\n'), [['a', 'b'], ['x, y', '1,000']]); assert.match(unzip(writeDocx([{ h1: 'Tea & cake' }]))['word/document.xml'].toString(), /Tea &amp; cake/); assert.match(readDocx(writeDocx([{ h1: 'Tea & cake' }])), /^Tea & cake/);
});
test('the ledger tests find a doubled invoice and payments under the limit', () => {
  const rows = [['Date', 'Supplier', 'Invoice', 'Amount'], ...Array.from({ length: 30 }, (_, i) => [`2026-0${1 + (i % 6)}-${10 + (i % 5)}`, `S${i}`, `${i}`, 100 + i * 37]), ['2026-03-04', 'Acme', '77', 812.4], ['2026-03-05', 'Acme', '77', 812.4], ...[9900, 9850, 9950, 9800].map((a, i) => ['2026-04-07', `T${i}`, `9${i}`, a])];
  const b = new Book(), t = testLedger([{ file: { id: '5', name: 'pay.csv' }, sheet: { name: 'S', rows } }], { amount: 'Amount', date: 'Date', who: 'Supplier', reference: 'Invoice' }, b, { limit: 10000 }), of = (n) => t.tests.find((x) => x.test === n); assert.equal(of('Entered twice').count, 2); assert.equal(of('Just under the limit').result, 'stands out'); assert.equal(of('First digits').result, 'could not run'); assert.equal(b.entries[of('Entered twice').figures[0]].cell, 'S!D32'); assert.throws(() => testLedger([{ file: { id: '5', name: 'pay.csv' }, sheet: { name: 'S', rows } }], { amount: 'Total' }, b), /no column/);
});
test('what a model sends is checked before a tool runs', () => { const s = { type: 'object', required: ['a'], properties: { a: { type: 'array', items: { type: 'integer' } } } }; assert.equal(misfit(s, { a: [1] }), undefined); assert.match(misfit(s, {}), /missing a/); assert.match(misfit(s, { a: ['x'] }), /integer/); });

const read = (m) => JSON.parse(m.at(-1).content.find((c) => c.type === 'tool_result').content), refOf = (r, line, when) => Object.entries(r.lines.find((l) => l.line === line).values).find(([, v]) => v[0] === when)[0];
const finding = (ref, says) => ({ title: 'Inventory was written back up', says, amount: ref, evidence: [ref], question: 'Which inventory was written back up?' });
test('an examination: briefs, a refused number, the normal explanation, the report, a ruling, Box', async () => {
  let ref; const filed = [], script = new Script({
    Ottoline: [[['dispatch', { specialist: 'raking', task: 'Look at the write-down.', tell: 'Someone looks into it.' }], ['dispatch', { specialist: 'ledger', task: 'Look at the files.', tell: 'Someone looks into it.' }]], [['hang_report', { opening: 'Look here.', keep: [{ finding: 'raking-1', matters: 'It helped profit.' }], set_aside: [], kindest: 'Prices rose.', not_looked_at: [], next: 'The next filing.' }]], [['hear_the_explanations', { findings: ['raking-1'] }]], [['hang_report', { opening: 'Look here.', keep: [{ finding: 'raking-1', matters: 'It helped profit.' }], set_aside: [], kindest: 'Prices rose.', not_looked_at: [], next: 'The next filing.' }]]],
    'the Sudden-change finder': [[['figures', { measures: ['inventory_write_down'] }]], (m) => { ref = refOf(read(m), 'Inventory written down', 'Sep 2025'); return [['hand_in', { findings: [finding(ref, `It was a credit of $7.0 million [${ref}].`)], holds: [], not_done: [], note: '' }]]; }, () => [['hand_in', { findings: [finding(ref, `It was a credit of $6.0 million [${ref}].`)], holds: [], not_done: [], note: '' }]]],
    'the Explanation finder': [() => [['rest_case', { cases: [{ finding: 'raking-1', says: 'Prices rose, so older stock was worth more.', weight: 'explains part of it' }] }]]] });
  const box = { caseFiles: async () => [], file: async (c, name) => { filed.push(name); return { id: '1', name, url: '' }; } }, s = new Studio({ root: mkdtempSync(join(tmpdir(), 'ott-')), mind: script, sec, box }), c = await s.hang('TEA'), { id } = s.examine(c.cik); await s.job.done;
  const e = s.exam(id), snags = e.log.filter((l) => l.kind === 'snag').map((l) => l.text).join('\n'); assert.equal(e.status, 'done', e.problem); assert.match(snags, /\$7\.0 million/); assert.match(snags, /explanation finder has not been heard/); assert.match(snags, /should be one of plumb/); assert.equal(e.findings['raking-1'].defence.weight, 'explains part of it'); assert.deepEqual(filed.map((f) => f.slice(11)), ['Report.docx', 'Evidence.csv']);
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
  const script = new Script({ Ottoline: [[['dispatch', { specialist: 'raking', task: 'Look.', tell: 'Someone looks into it.' }]], broke, (m) => { seen.push(JSON.stringify(m)); return [['hear_the_explanations', { findings: ['raking-1'] }]]; }, [report]],
    'the Sudden-change finder': [[['figures', { measures: ['inventory_write_down'] }]], (m) => { ref = refOf(read(m), 'Inventory written down', 'Sep 2025'); return [['hand_in', { findings: [finding(ref, `It was a credit of $6.0 million [${ref}].`)], holds: [], not_done: [], note: '' }]]; }],
    'the Explanation finder': [() => [['rest_case', { cases: [{ finding: 'raking-1', says: 'Prices rose.', weight: 'explains part of it' }] }]]] });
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

test('a fall is not a rise, and other figures in the sentence are left alone', () => {
  const b = new Book({}), a = b.add('F', { label: 'Sales', value: 90, unit: 'USD' }).id, c = b.add('S', { label: 'Sales, change over the year', value: -5.2, unit: '%' }).id, d = b.add('S', { label: 'Cash, change over the year', value: 8, unit: '%' }).id;
  assert.equal(wrongWay(`Sales rose 5.2% [${c}].`, b).length, 1); assert.equal(wrongWay(`Cash fell by 8% [${d}].`, b).length, 1);
  for (const t of [`Sales fell 5.2% [${c}].`, `Cash grew 8% [${d}] while sales fell 5.2% [${c}].`, `The change was -5.2% [${c}].`, `Costs rose. Sales moved 5.2% [${c}].`, `Sales rose to $90 [${a}].`]) assert.deepEqual(wrongWay(t, b), [], t);
});
const pay = (rows) => { const b = new Book(), t = testLedger([{ file: { id: '1', name: 'p.csv' }, sheet: { name: 'S', rows: [['Date', 'Supplier', 'Invoice', 'Amount'], ...rows] } }], { amount: 'Amount', date: 'Date', who: 'Supplier', reference: 'Invoice' }, b); return (n) => t.tests.find((x) => x.test === n); };
test('a repeat that a credit took back is not raised, and one credit answers for one repeat', () => {
  const of = pay([['2026-09-02', 'ACME', 'A1', 500], ['2026-09-02', 'ACME', 'A2', 500], ['2026-09-05', 'ACME', 'C1', -500], ['2026-09-06', 'ACME', 'A7', 500], ['2026-09-06', 'ACME', 'A8', 500], ['2026-09-01', 'BOLT', 'C2', -70], ['2026-09-03', 'BOLT', 'B1', 70], ['2026-09-03', 'BOLT', 'B2', 70]]), t = of('Same day, same sum, new number');
  assert.equal(t.count, 4, 'the second pair, and the pair whose only credit is older'); assert.match(t.detail, /2 sets.*1 more set was taken back/);
});
test('one invoice under two spellings or two supplier records is found', () => {
  const of = pay([['2026-01-02', 'ACME LTD', 'INV-00123', 900], ['2026-02-09', 'Acme Limited', 'inv 123', 900], ['2026-01-02', 'BOLT', 'B-77', 40], ['2026-03-02', 'BOLT', 'B-78', 40], ['2026-03-04', 'CORK', '12', 40], ['2026-03-05', 'DELF', '12', 40]]); assert.equal(of('One invoice, written two ways').count, 2); assert.equal(of('Entered twice').result, 'holds');
});
test('a list that starts at a set amount is not held to the usual digits', () => {
  const rows = (f) => Array.from({ length: 400 }, (_, i) => ['2026-01-05', `S${i}`, `n${i}`, f(i)]); assert.match(pay(rows((i) => 25000 + i * 91))('First digits').why, /set minimum/); assert.equal(pay(rows((i) => 10 ** (1 + (i / 400) * 5)))('First digits').result, 'holds');
});
test('a test without enough quarters says it could not run, not that all is well', () => {
  const few = new Figures(facts, { ...company }), all = testQuarters(few, new Book({}), { quarters: 3 }), of = (n) => all.find((x) => x.test === n); assert.equal(of('Profit and cash').result, 'could not run'); assert.equal(of('Unsold stock').result, 'could not run'); assert.equal(of('Profit on each sale').result, 'could not run');
});

const hung = (more = {}) => ({ opening: 'Look here.', keep: [{ finding: 'raking-1', matters: 'It helped profit.', ...more }], set_aside: [], kindest: 'Prices rose.', not_looked_at: [], next: 'The next filing.' });
const studioWith = async (script) => { const s = new Studio({ root: mkdtempSync(join(tmpdir(), 'ott-')), mind: new Script(script), sec, box: { caseFiles: async () => [], file: async (c, name) => ({ id: '1', name, url: '' }) } }); return { s, c: await s.hang('TEA') }; };
const looks = [['figures', { measures: ['inventory_write_down'] }]], hands = (m) => { const ref = refOf(read(m), 'Inventory written down', 'Sep 2025'); return [['hand_in', { findings: [finding(ref, `It was a credit of $6.0 million [${ref}].`)], holds: [], not_done: [], note: '' }]]; };
test('a finding the defence calls wrong can’t be kept without a reason, and the reason is shown', async () => {
  const { s, c } = await studioWith({ Ottoline: [[['dispatch', { specialist: 'raking', task: 'Look.', tell: 'Someone looks into it.' }]], [['hear_the_explanations', { findings: ['raking-1'] }]], [['hang_report', hung()]], [['hang_report', hung({ despite: 'The note names no other cause.' })]]], 'the Sudden-change finder': [looks, hands], 'the Explanation finder': [() => [['rest_case', { cases: [{ finding: 'raking-1', says: 'It misreads the line.', weight: 'the finding is wrong' }] }]]] });
  const { id } = s.examine(c.cik); await s.job.done; const e = s.exam(id); assert.equal(e.status, 'done', e.problem); assert.ok(e.log.some((l) => l.kind === 'snag' && /Set it aside, send it back/.test(l.text))); assert.match(e.report.keep[0].despite, /no other cause/);
});
test('a specialist who breaks off half way: Ottoline is shown what stands, with the doubt about its source', async () => {
  let told; const { s, c } = await studioWith({ Ottoline: [[['dispatch', { specialist: 'raking', task: 'Look.', tell: 'Someone looks into it.' }]], (m) => { told = JSON.stringify(m.at(-1)); return [['hang_report', { ...hung(), keep: [], set_aside: [{ finding: 'raking-1', why: 'Its source is in doubt.' }] }]]; }], 'the Sudden-change finder': [looks, hands, () => { throw new Error('The line dropped.'); }], 'The source checker': [() => [['report_wrong', { wrong: [{ line: 1, ref: 'F1', why: 'no', better: '' }, ...[...Array(300).keys()].map((i) => ({ line: 1, ref: `F${i}`, why: 'It is about another year.', better: '' }))] }]], ...Array(5).fill(() => [['report_wrong', { wrong: [] }]])] });
  const { id } = s.examine(c.cik); await s.job.done; const e = s.exam(id); assert.equal(e.status, 'done', e.problem); assert.match(told, /did not finish with it/); assert.match(told, /raking-1/); assert.match(told, /another year/); assert.equal(e.findings['raking-1'].doubts.length, 1);
});
test('carrying on: a specialist sent out again is given what they had handed in before', async () => {
  const broke = () => { throw Object.assign(new Error('Out of money.'), { code: 'money' }); }; let brief; const { s, c } = await studioWith({ Ottoline: [[['dispatch', { specialist: 'raking', task: 'Look.', tell: 'Someone looks into it.' }]], broke, [['dispatch', { specialist: 'raking', task: 'Look again.', tell: 'Someone looks into it.' }]], broke], 'the Sudden-change finder': [looks, hands, (m) => { brief = JSON.stringify(m); return broke(); }] });
  const { id } = s.examine(c.cik); await s.job.done.catch(() => {}); s.examine(c.cik, '', id); await s.job.done.catch(() => {}); assert.match(brief, /already handed in/); assert.match(brief, /Inventory was written back up/); assert.ok(s.exam(id).findings['raking-1']);
});
test('a plain version that would mislead goes back, and is written later if the money ran out', async () => {
  const pairs = [{ left: 'F1', left_is: 'June', right: 'F2', right_is: 'September' }], words = (headline) => ({ verdict: 'One thing is worth asking about.', findings: [{ finding: 'x-1', first: headline, second: 'in one quarter', left: 'The quarter before', right: 'This quarter', pairs, what: 'Stock was marked up.', matters: 'Profit may not repeat.', innocent: 'Prices may have risen.', question: 'Which stock was it?' }] });
  const { s, c } = await studioWith({ Ottoline: [[['explain', words('The company hid a loss')]], [['explain', words('Old stock was marked up again')]]], 'The plain-words checker': [[['report_misleading', { misleads: [{ finding: 'x-1', part: 'headline', why: 'The original names no loss.' }] }]], [['report_misleading', { misleads: [] }]]] }), book = {}, f = new Book(book).add('F', { label: 'Write-down', value: -6e6, unit: 'USD' }).id; new Book(book).add('F', { label: 'Write-down, September', value: 2e6, unit: 'USD' });
  s.write('exams/tea-1.json', { id: 'tea-1', company: { cik: c.cik, name: c.name, ticker: 'TEA' }, started: '2026-01-01', status: 'done', log: [], team: {}, spent: { usd: 1 }, book, report: { opening: 'Look.', keep: [{ finding: 'x-1', matters: 'Profit.' }], set_aside: [] }, findings: { 'x-1': { id: 'x-1', by: 'raking', title: 'T', says: 'S', question: 'Q', amount: f, evidence: ['F2'] } } });
  s.explain('tea-1'); await s.job.done; const e = s.exam('tea-1'); assert.equal(e.plain?.findings['x-1'].headline, 'Old stock was marked up again in one quarter'); assert.equal(e.plain.findings['x-1'].pairs[0].right, 'F2'); assert.ok(e.spent.usd > 1); assert.throws(() => s.explain('nope-1'));
});
test('a dropped line is tried again, and a refused request is not', async () => {
  const mind = (errors) => { let n = 0; const m = new Mind({ client: { beta: { messages: { stream: () => ({ finalMessage: async () => { const e = errors[n++]; if (e) throw e; return { usage: {}, n }; } }) } } }, purse: { check() {}, add() {} }, pause: 0 }); return m.turn({ messages: [] }); }, err = (status) => Object.assign(new Error('x'), { status });
  assert.equal((await mind([err(529), err(undefined)])).message.n, 3); await assert.rejects(mind([err(400), null])); await assert.rejects(mind([err(529), err(529), err(529), err(529)]), /could not answer/);
});

test('nothing is on a clock until the owner switches it on, and switching it off removes it', async () => {
  let made = null; const calls = [], clock = new Clock(async (a) => { calls.push(a); if (a[0] === 'create') made = a; if (a[0] === 'delete') made = null; return a[0] === 'list' ? JSON.stringify({ data: made ? [{ name: 'new-filings' }] : [] }) : ''; });
  const root = mkdtempSync(join(tmpdir(), 'ott-')), s = new Studio({ root, sec: { company: async () => ({ filings: [] }) }, clock });
  assert.equal(s.settings().porter.on, false); s.save({ porter: { on: true, begins: true } }); assert.equal(s.settings().porter.on, false, 'saving other settings cannot start the clock'); new Studio({ root, clock }); assert.deepEqual(calls, []);
  assert.deepEqual(await s.porter(true), ['The daily check is off.']); assert.deepEqual(await s.porter(), []);
  await s.schedule({ on: true, at: '09:00', zone: 'Asia/Kolkata' }); assert.equal(made[3], '30 3 * * *'); assert.equal(s.settings().porter.on, true);
  await s.schedule({ on: true, at: '00:15', zone: 'Asia/Kolkata' }); assert.equal(calls.at(-2)[3], '45 18 * * *'); assert.equal(calls.at(-1)[0], 'resume');
  await assert.rejects(s.schedule({ on: true, at: '9 am' }), /Choose a time/); await s.schedule({ on: false }); assert.equal(made, null); assert.equal(s.settings().porter.on, false);
  const broken = new Studio({ root, clock: new Clock(async () => { throw new Error('no Sprite'); }) }); await assert.rejects(broken.schedule({ on: true }), /no Sprite/); assert.equal(broken.settings().porter.on, false);
});

test('what the owner says during an examination is read before the next step, and an unread word is answered after it', async () => {
  const report = ['hang_report', { opening: 'Nothing to raise.', keep: [], set_aside: [], kindest: 'All is well.', not_looked_at: [], next: 'The next filing.' }], held = []; let s, c;
  const mind = new Script({ Ottoline: [() => { s.talk(c.cik, 'Look at the refunds.'); return [['tell_owner', { text: 'Profit rose, so I start there.' }]]; }, (m) => { held.push(JSON.stringify(m)); s.talk(c.cik, 'And the stock.'); return [report]; }, [['answer', { text: 'I will look at the stock next time.' }]]] });
  s = new Studio({ root: mkdtempSync(join(tmpdir(), 'ott-')), mind, sec, box: { caseFiles: async () => [], file: async () => ({}) } }); c = await s.hang('TEA'); const { id } = s.examine(c.cik); await s.job.done; await s.job?.done;
  assert.match(held[0], /Look at the refunds/); assert.doesNotMatch(held[0], /And the stock/); const log = s.exam(id).log; assert.ok(log.some((l) => l.kind === 'hears')); assert.ok(log.some((l) => l.kind === 'tells' && /start there/.test(l.text)));
  const chat = s.company(c.cik).chat; assert.deepEqual(chat.map((m) => m.text), ['Look at the refunds.', 'And the stock.', 'I will look at the stock next time.']);
});
test('she lays things out, corrects a finding, remembers, and may only propose what costs money', async () => {
  const s = new Studio({ root: mkdtempSync(join(tmpdir(), 'ott-')), sec, box: { caseFiles: async () => [] }, mind: new Script({ Ottoline: [[['set_beside', { rival: 'TEA' }], ['lay_out', { what: 'finding', finding: 'plumb-1' }], ['remember', { fact: 'They sold the kiln in May.' }], ['correct_finding', { finding: 'plumb-1', outcome: 'withdrawn', why: 'The owner showed that it was one bill.' }], ['propose', { what: 'spending', a_run: 9 }]], [['answer', { text: 'You are right, and I took it out.' }]]] }) }), c = await s.hang('TEA');
  const id = 'tea-20260101000000'; s.write(`exams/${id}.json`, { id, status: 'done', started: '2026-01-01', company: { cik: c.cik, name: c.name, ticker: 'TEA' }, book: { F1: { id: 'F1', label: 'Stock', value: 5, unit: 'USD', how: 'as filed' } }, log: [], team: {}, findings: { 'plumb-1': { id: 'plumb-1', by: 'plumb', title: 'A bill twice', says: 'A bill is there twice.', amount: 'F1', evidence: ['F1'], question: 'Why?' } }, report: { opening: 'One thing.', keep: [{ finding: 'plumb-1', matters: 'Money.' }], set_aside: [], kindest: '', not_looked_at: [], next: '' } });
  const before = s.settings().limit; s.talk(c.cik, 'It was one bill.'); await s.job.done; const e = s.exam(id), last = s.company(c.cik).chat.at(-1);
  assert.equal(e.report.keep.length, 0); assert.equal(e.findings['plumb-1'].after.outcome, 'withdrawn'); assert.deepEqual(last.show.map((x) => x.what).sort(), ['beside', 'finding']); assert.ok(last.show.find((x) => x.beside).beside.rows.every((r) => last.book[r.left] && last.book[r.right])); assert.deepEqual(last.ask, { what: 'spending', a_run: 9 }); assert.equal(s.settings().limit, before); assert.match(s.company(c.cik).notes.join(), /kiln/);
});
test('two companies side by side: the same measures, worked out by code, and a plain refusal when too few figures exist', async () => {
  const s = new Studio({ root: mkdtempSync(join(tmpdir(), 'ott-')), sec }), { beside: r, book } = await s.beside('0000000001', 'TEA', false), stock = r.rows.find((x) => x.label === 'Days of stock'); assert.equal(Math.round(book[stock.left].value), 98); assert.equal(book[stock.left].from.length, 2); assert.equal(r.apart, 0); await assert.rejects(s.beside('0000000001', '', false), /Too few figures/);
});
/** The smallest PDF that holds words: one page for each list of lines. */
const pdfOf = (pages) => Buffer.from(`%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${10 + i * 2} 0 R`).join(' ')}]>> endobj\n3 0 obj <</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>> endobj\n${pages.map((lines, i) => { const s = `BT /F1 12 Tf 72 720 Td ${lines.map((l) => `(${l.replace(/[()\\]/g, '\\$&')}) Tj 0 -16 Td`).join(' ')} ET`; return `${10 + i * 2} 0 obj <</Type/Page/Parent 2 0 R/Resources<</Font<</F1 3 0 R>>>>/Contents ${11 + i * 2} 0 R>> endobj\n${11 + i * 2} 0 obj <</Length ${Buffer.byteLength(s, 'latin1')}>> stream\n${s}\nendstream endobj`; }).join('\n')}\n%%EOF`, 'latin1');
const RULES_PDF = pdfOf([['An agreement between a bookshop and Harbour Cleaning Ltd for work in the evenings.', 'It starts on 1 January 2026 and ends on 30 June 2026.'], ['The total charge for any calendar month shall not', 'exceed \xa34,200, including materials.', 'Each invoice is paid within thirty days. Every payment needs a name under Approved by.']]);
const PAY = [['Date', 'Supplier', 'Invoice', 'Amount', 'Approved by', 'Invoice date'], ...[['05/01/2026', 4100], ['14/04/2026', 3900], ['25/04/2026', 1650], ['26/06/2026', 4200], ['26/07/2026', 4200]].map(([d, a], i) => [d, 'Harbour Cleaning Ltd', `${i}`, a, i ? 'R Osei' : '', i === 3 ? '01/05/2026' : d]), ['01/02/2026', 'Oak Lane', '9', 6200, 'M Lind', '01/02/2026']], MAP = { amount: 'Amount', date: 'Date', who: 'Supplier', reference: 'Invoice' };
test('exact words are checked against the page of a PDF, and put on the right page', () => {
  const pages = readPdf(RULES_PDF), f = { id: '7', name: 'Contract.pdf', kind: 'pdf', pages }, b = new Book(); assert.equal(pages.length, 2); assert.match(pages[1], /£4,200/);
  const { id, page: at } = quotePaper(f, { page: 1, words: 'any calendar month shall not exceed £4,200', label: 'the monthly limit', value: 4200, unit: 'GBP' }, b); assert.equal(at, 2); const e = b.entries[id]; assert.equal(e.exact, true); assert.match(e.before, /total charge for$/); assert.match(e.after, /^, including/); assert.match(e.label, /page 2/);
  assert.throws(() => quotePaper(f, { words: 'any calendar month shall not exceed £5,200', label: 'x' }, b), /not in/); assert.throws(() => quotePaper(f, { words: 'exceed £4,200, including materials', label: 'x', value: 5000, unit: 'GBP' }, b), /number/);
  assert.equal(searchPapers([f], ['materials'])[0].page, 2); assert.equal(readPdf(Buffer.from('not a pdf')), null); assert.match(b.entries[quotePaper({ id: '8', name: 'Scan.pdf', pages: null }, { page: 3, words: 'No more than ten', label: 'x' }, b).id].how, /read by eye/);
});
test('a rule from a paper is held against every payment, and only what the paper says can be tested', () => {
  const f = { id: '7', name: 'Contract.pdf', kind: 'pdf', pages: readPdf(RULES_PDF) }, b = new Book(), q = (words) => quotePaper(f, { words, label: 'a rule' }, b).id, parts = [{ file: { id: '5', name: 'pay.csv' }, sheet: { name: 'S', rows: PAY } }], run = (o) => testRule(parts, MAP, b, 'GBP', { party: 'Harbour Cleaning', ...o });
  const month = q('The total charge for any calendar month shall not exceed £4,200'), m = run({ rule: month, breaks: 'over', limit: 4200, per: 'month' }); assert.equal(m.count, 1); assert.equal(b.entries[m.total].value, 5550); assert.equal(m.rows.length, 2); assert.equal(m.checked, 5); assert.match(m.sides.items[0].is, /Apr 2026/); assert.throws(() => run({ rule: month, breaks: 'over', limit: 4000 }), /do not state 4000/);
  const term = run({ rule: q('ends on 30 June 2026'), breaks: 'dates', to: '2026-06-30' }); assert.equal(term.count, 1); assert.deepEqual(term.rows, ['5|6']); assert.doesNotMatch(term.detail, /worked out/);
  assert.equal(run({ rule: q('Every payment needs a name under Approved by'), breaks: 'blank', columns: ['Date', 'approved by'] }).count, 1); assert.equal(run({ rule: q('Each invoice is paid within thirty days'), breaks: 'late', days: 30, column: 'Invoice date' }).count, 1); assert.equal(run({ rule: month, breaks: 'over', limit: 4200 }).result, 'holds'); assert.throws(() => run({ rule: month, breaks: 'over', limit: 4200, party: 'Nobody' }), /No entries match/);
});
test('a rule she tested is laid out, kept, and held against the next files without AI', async () => {
  const csv = (rows) => Buffer.from(rows.map((r) => r.join(',')).join('\n')), files = { 1: ['pay.csv', csv(PAY)], 2: ['Contract.pdf', RULES_PDF] }, box = { caseFiles: async () => Object.entries(files).map(([id, [name, d]]) => ({ id, name, size: d.length })), open: async (c, id) => { const [name, d] = files[id]; return name.endsWith('.pdf') ? { id, name, kind: 'pdf', pages: readPdf(d) } : { id, name, kind: 'sheets', sheets: [{ name, rows: readCsv(d.toString()) }] }; } };
  let rule; const s = new Studio({ root: mkdtempSync(join(tmpdir(), 'ott-')), sec, box, mind: new Script({ Ottoline: [[['search_papers', { words: ['calendar month'] }]], [['quote_paper', { file: '2', page: 2, words: 'any calendar month shall not exceed £4,200', label: 'the monthly limit' }]], (m) => [['test_rule', { rule: rule = read(m).id, files: ['1'], ...MAP, breaks: 'over', limit: 4200, per: 'month', party: 'Harbour Cleaning' }]], () => [['answer', { text: `One month goes over the limit in the contract [${rule}].` }]]] }) }), c = s.hangOwn('Lantern Books', 'GBP');
  s.talk(c.cik, 'Hold the payments against the contract.'); await s.job.done; const now = s.company(c.cik), last = now.chat.at(-1); assert.equal(last.failed, undefined, last.text); assert.equal(last.show[0].what, 'rule'); assert.equal(last.book[rule].exact, true); assert.equal(now.keeps.length, 1);
  files[1][1] = csv([...PAY, ['20/06/2026', 'Harbour Cleaning Ltd', '77', 900, 'R Osei', '20/06/2026']]); const e = await s.easel(c.cik, true), t = e.tests.find((x) => x.rule); assert.equal(t.count, 2); assert.equal(e.book[t.rule].exact, true);
  files[2][1] = pdfOf([['A new agreement that says something else about the work in the evenings.']]); assert.match((await s.easel(c.cik, true)).tests.find((x) => /^Rule/.test(x.test)).why, /not in Contract/);
});
test('after a stop, she and her specialists go on from their own conversations, which are deleted at the end', async () => {
  const seen = {}, broke = () => { throw Object.assign(new Error('You stopped the examination.'), { code: 'stopped' }); }, sends = ['dispatch', { specialist: 'raking', task: 'Look.', tell: 'Someone looks into it.' }];
  const { s, c } = await studioWith({ Ottoline: [[['figures', { measures: ['sales'] }]], [sends], (m) => { seen.lead = structuredClone(m); return [sends]; }, broke], 'the Sudden-change finder': [looks, broke, (m) => { seen.mate = structuredClone(m); return broke(); }] });
  const { id } = s.examine(c.cik); await s.job.done.catch(() => {}); assert.equal(s.exam(id).status, 'stopped'); s.examine(c.cik, '', id); await s.job.done.catch(() => {});
  const roles = (m) => m.map((x) => x.role).join(); assert.equal(roles(seen.lead), 'user,assistant,user'); assert.match(JSON.stringify(seen.lead[2]), /tool_result.*interrupted here/); assert.equal(roles(seen.mate), 'user,assistant,user'); assert.match(JSON.stringify(seen.mate[0]), /The filed figures by quarter/); assert.doesNotMatch(JSON.stringify(seen.mate[2]), /The filed figures by quarter/);
});
test('she begins with three specialists at most, and sends others once she has read what came back', async () => {
  const go = (k) => ['dispatch', { specialist: k, task: 'Look.', tell: 'Someone looks into it.' }], none = () => [['hand_in', { findings: [], holds: [], not_done: [], note: '' }]], names = Object.fromEntries(['raking', 'plumb', 'scales', 'provenance'].map((k) => [`the ${CREW[k].name}`, [none]])); let said;
  const { s, c } = await studioWith({ Ottoline: [['raking', 'plumb', 'scales', 'provenance'].map(go), (m) => { said = JSON.stringify(m.at(-1)); return [go('provenance')]; }, [['hang_report', { opening: 'All fits.', keep: [], set_aside: [], kindest: 'None needed.', not_looked_at: [], next: 'The next filing.' }]]], ...names }); const { id } = s.examine(c.cik); await s.job.done; const e = s.exam(id);
  assert.equal(e.status, 'done', e.problem); assert.match(said, /Three at a time/); assert.deepEqual(Object.keys(e.team).sort(), ['plumb', 'provenance', 'raking', 'scales']); assert.equal(s.read(`minds/${id}/ottoline.json`), null);
});
