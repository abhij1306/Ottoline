import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Book } from '../src/book.js';
import { amountsIn, callTest, cutTurns, Ear, forbids, mp3, quoteCall, saidAbout, soundsOn, tidy, whoSpeaks } from '../src/ear.js';
import { Figures } from '../src/figures.js';
import { company, facts } from './helpers.js';

/** Words as Deepgram gives them: one second each, all clearly heard unless said otherwise. */
const heard = (lines, dim = {}) => { let at = 0; return lines.flatMap(([speaker, text]) => text.split(' ').map((w) => ({ word: w.toLowerCase(), punctuated_word: w, start: at++, end: at, confidence: dim[w] ?? 0.99, speaker }))); };
const CALL = [[0, 'Welcome to the Teacup Works 4th quarter fiscal year 20 25 earnings call. All participants are in listen only mode. I hand over to Ann Lee, CEO of Teacup Works.'], [1, 'Thank you. I am Ann Lee, CEO. Quarterly revenue was 140,000,000, which is a record. Gross margin was 20% for the quarter. Net income was 14,000,000. The full results are in our 10 k filing.']];
const callOf = (lines = CALL, dim) => { const turns = cutTurns(tidy(heard(lines, dim))); return { id: 'a'.repeat(14), url: 'https://teacup.example/q4.mp3', page: 'https://teacup.example/investors', title: 'fourth quarter 2025 earnings call', length: 120, who: whoSpeaks(turns), turns }; };
const frame = (n) => { const b = Buffer.alloc(n); b.set([0xff, 0xfb, 0x50, 0xc4]); return b; };

test('small numbers and years read as people say them', () => { const t = tidy(heard([[0, 'In 20 26 the 1st of 2 plans, press star 1 for Q4.']])).map((w) => w.t).join(' '); assert.equal(t, 'In 2026 the first of two plans, press star 1 for Q4.'); });
test('a company that reserves its call is recognised, and an ordinary notice is not', () => {
  assert.match(forbids('Welcome. The content of today’s call is our property. It can’t be reproduced or transcribed without our prior written consent. Now to sales.'), /reproduced or transcribed/);
  assert.equal(forbids('This conference is being recorded. Actual results may not match our forecasts.'), null);
});
test('links to sound are found with their page, once each', () => { const s = soundsOn('<h3>Q4 call</h3><a href="/a/q4.mp3?hsLang=en">Listen</a><audio src="/a/q4.mp3"></audio><a href="http://x.example/b.mp3">old</a>', 'https://teacup.example/investors'); assert.deepEqual(s.map((x) => x.url), ['https://teacup.example/a/q4.mp3']); assert.match(s[0].label, /Q4 call/); });
test('the rate of an MP3 is read from its first frame', () => assert.equal(mp3(frame(500)).kbps, 64));
test('rounding reaches as far as the zeros that were spoken', () => { const [a, b] = amountsIn('It was 13,800,000 and rose to 51%.'); assert.equal(a.slack, 51000); assert.equal(b.percent, true); });
test('what was said is held against what was filed, and what was left out is named', () => {
  const book = new Book(), t = callTest(callOf(), new Figures(facts, company), book); assert.equal(t.result, 'stands out'); assert.match(t.sides.first, /used \$30\.0 million of cash/); assert.match(t.sides.second, /never mentions it/); assert.equal(t.same.length, 3); assert.match(t.sides.innocent, /in the filing/);
  const e = book.get(t.same[0].right); assert.equal(e.heard.src, 'https://teacup.example/q4.mp3'); assert.ok(e.heard.end > e.heard.start); assert.match(e.label, /^The chief executive/);
});
test('a number that was not heard clearly is refused, unless a filing confirms it', () => {
  const call = callOf(CALL, { '14,000,000.': 0.5 }), book = new Book(), n = call.turns.find((t) => t.who === 1).n; assert.throws(() => quoteCall(book, call, n, 'Net income was 14,000,000.'), /not clear/);
  const f = book.add('F', { label: 'Net income', value: 14e6, unit: 'USD' }).id; assert.equal(quoteCall(book, call, n, 'net income was 14,000,000', { filed: [f] }).text, 'Net income was 14,000,000.'); assert.throws(() => quoteCall(book, call, n, 'Net income was wonderful'), /not in that piece/);
});
test('a call is paid for once, within the limit, and left alone when the company says so', async () => {
  const size = 64 * 125 * 600; let lines = CALL, paid = 0; const get = async (url, init = {}) => { if (String(url).startsWith('http://dg')) { paid++; return Response.json({ metadata: { duration: 600 }, results: { channels: [{ alternatives: [{ words: heard(lines) }] }] } }); } return new Response(frame(65536), { status: 206, headers: { 'content-type': 'audio/mpeg', 'content-range': `bytes 0-65535/${size}` } }); };
  const at = () => new Ear({ base: 'http://dg', dir: mkdtempSync(join(tmpdir(), 'ear-')), limit: () => 0.2, get }), ear = at(), ask = { url: 'https://teacup.example/q4.mp3', cik: '0000000001', name: 'Teacup Works' };
  const one = await ear.listen(ask); assert.equal(paid, 2); assert.equal(one.title, 'fourth quarter 2025 earnings call'); assert.equal((await ear.listen(ask)).again, true); assert.equal(paid, 2); assert.equal(Ear.of(ear.dir, ask.cik).length, 1);
  await ear.listen({ ...ask, url: 'https://teacup.example/q3.mp3' }); await assert.rejects(ear.listen({ ...ask, url: 'https://teacup.example/q2.mp3' }), /left of what I may spend/);
  lines = [[0, 'This call may not be recorded or transcribed without our written consent. Good day to you all and welcome to this quarterly call of ours.']]; paid = 0; const shy = at(); await assert.rejects(shy.listen(ask), /stopped after four minutes/); await assert.rejects(shy.listen(ask), /do not listen/); assert.equal(paid, 1); assert.equal(Ear.of(shy.dir, ask.cik).length, 0);
  await assert.rejects(ear.listen({ ...ask, url: 'http://teacup.example/x.mp3' }), /https/);
});
test('what was said about a subject comes back word for word, and a garbled number is left out', () => {
  const call = callOf([...CALL, [2, 'Thank you, Ann. We expect sales to rise next year. Orders grew 1212% in the core business last year.']]), book = new Book(); let r = saidAbout(call, 'the year ahead', book); assert.equal(r.rows.length, 1); assert.equal(book.get(r.rows[0].id).text, 'We expect sales to rise next year.');
  r = saidAbout(call, 'orders', book); assert.equal(r.found, 1); assert.equal(r.rows.length, 0); assert.equal(saidAbout(call, 'lawsuits', book).found, 0); assert.equal(saidAbout(call, '(.*)+$', book).found, 0); assert.match(book.get(saidAbout(call, 'their sales', book).rows[0].id).text, /140,000,000/);
});
