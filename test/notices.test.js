import test from 'node:test';
import assert from 'node:assert/strict';
import { readNotices, sentences } from '../src/notices.js';
import { Book } from '../src/book.js';

test('a sentence does not end at Inc.', () => assert.deepEqual(sentences('Acme Inc. Limited sold it. The rest stayed.'), ['Acme Inc. Limited sold it.', 'The rest stayed.']));

const late = (texts, then = []) => {
  const f = { id: 'n1', form: 'NT 10-Q', filed: '2026-12-04', period: '2026-10-31', url: 'https://example.com/n1' }, book = new Book();
  const tests = [{ test: 'A late report', result: 'stands out', notice: 'n1', detail: 'Told.', figures: [], sides: { second: 'late', what: 'It was late.', innocent: 'x', question: 'y', pairs: [] } }];
  return readNotices(tests, { sec: { text: async () => { if (!texts) throw new Error('gone'); return { passages: texts.map((text, i) => ({ n: i + 1, text })) }; } }, cik: '1', book, filings: [...then, f], name: 'Acme' }).then(([t]) => ({ t, said: Object.values(book.entries).find((e) => e.id[0] === 'Q')?.text }));
};
test('a late report shows the company’s own reason, and when the report came', async () => {
  const { t, said } = await late(['Acme identified material weaknesses in its internal control, relating to the following:', '•Acme did not keep effective controls over its related parties and their contracts.', 'These material weaknesses did not result in a misstatement of any earlier statements.'], [{ id: 'q', form: '10-Q', filed: '2026-12-09' }]);
  assert.match(t.sides.what, /5 days later/); assert.match(t.sides.innocent, /no figure/); assert.match(t.sides.second, /weakness/); assert.match(said ?? '', /did not keep effective controls/);
});
test('boilerplate alone, or a notice that cannot be read, leaves the plain result', async () => {
  for (const x of [['State below in reasonable detail why the form could not be filed within the prescribed time period.'], null]) { const { t } = await late(x); assert.equal(t.sides.second, 'late'); assert.match(t.sides.what, /not come yet/); }
});
