// The list of filings says that a report was late, or that an auditor left. The notice itself says why. This reads it and
// puts the company's own reason, word for word, on the right-hand side. It is code: the first sentence that fits is used.
const day = (d) => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
// Printed on every form, so it says nothing about this company.
const FORM = /\bPart III\b|paragraph \(|Rule 12b|State below|check box|if applicable|prescribed time period|attach extra sheets|the undersigned|Item [34]\.0\d|Yes\b.{0,6}\bNo\b|incorporated (?:herein )?by reference|exhibit|pursuant to the requirements|furnished|letter addressed to the/i;
const DENIED = /\b(?:no|not|never|nor|without)\b[^.;]{0,80}(?:material weakness|restat|misstat|error)/i;

const KINDS = {
  'A late report': [
    [/material weakness/i, { second: 'and the company named a weakness in its own checks', matters: 'It says that its own checks on its accounts had a serious gap, so a mistake in them could be missed.', innocent: 'A gap in the checks does not mean that any figure is wrong. The report itself says whether one changed.', question: (d) => `What caused the weakness named in your notice of ${d}, which figures did it touch, and when will it be fixed?` }],
    [/\brestat|misstate?ment|\berrors?\b/i, { second: 'and the company was correcting its figures', matters: 'It says that figures already given out may have to be put right.', innocent: 'Some corrections move a figure from one line to another and leave cash and profit as they were.', question: (d) => `Which figures were being corrected when you sent the notice of ${d}, and what did they change to?` }],
    [/investigation|inquiry|special committee/i, { second: 'and an investigation was open', matters: 'The report had to wait for questions that someone was still looking into.', innocent: 'An investigation can end without finding anything, and without changing a figure.', question: (d) => `What was the investigation in your notice of ${d} about, and did any figure change because of it?` }],
    [/(?:additional|more|sufficient) time|(?:unable|not able) to (?:file|complete|finali[sz]e)|(?:complete|finali[sz]e|completing|finali[sz]ing)\b.{0,80}(?:audit|review|statements|procedures)/i, {}],
  ],
  'Accounts withdrawn': [[/no longer be relied|not be relied|should not rely/i, {}]],
  'A new auditor': [[/\bresign/i, { second: 'and then the auditor resigned', matters: 'When an auditor leaves by its own choice, the reason matters. The notice has to report any disagreement.' }], [/dismiss|(?:not|decided not) to (?:re-?appoint|renew)|\bengaged\b|\bappointed\b|declined to stand/i, {}]],
};
/** Whole sentences. A full stop after a short form, such as Inc. or No., does not end one. */
export const sentences = (text) => text.replace(/\s+/g, ' ').split(/(?<=[.;:])(?<!\b(?:Inc|Corp|Co|Ltd|No|Mr|Ms|Mrs|Dr|U\.S|vs|Jr|Sr)\.)\s+(?=[A-Z“"•(])/).map((s) => s.replace(/^[•\-–\s]+/, '').replace(/[;:]$/, '.').trim());

export async function readNotices(tests, { sec, cik, book, filings, name }) {
  await Promise.all(tests.filter((t) => t.result === 'stands out' && t.notice && KINDS[t.test]).map(async (t) => {
    const f = filings.find((x) => x.id === t.notice), said = [];
    if (t.test === 'A late report') { const came = filings.filter((x) => /^10-[KQ]/.test(x.form) && x.filed >= f.filed).at(-1), days = came && Math.round((Date.parse(came.filed) - Date.parse(f.filed)) / 864e5); said.push(came ? (days ? `It came on ${day(came.filed)}, ${days} ${days === 1 ? 'day' : 'days'} later.` : 'It came the same day.') : 'It has not come yet.'); }
    try {
      const doc = await sec.text(cik, f.id), all = doc.passages.flatMap((p) => sentences(p.text).filter((s) => s.length > 40 && s.length < 520 && !FORM.test(s)).map((s) => ({ s, n: p.n }))), [hit, more] = (() => { for (const [re, x] of KINDS[t.test]) { const s = all.find(({ s }) => re.test(s) && !DENIED.test(s)); if (s) return [s, x]; } return []; })();
      // “… relating to the following” says nothing until the list begins, so the first point of the list is shown.
      const first = hit && /\bfollowing\.$/.test(hit.s) && doc.passages.find((p) => p.n === hit.n + 1), point = first && sentences(first.text)[0]; if (point?.length > 40 && point.length < 520) Object.assign(hit, { s: point, n: first.n });
      if (hit) {
        const id = book.add('Q', { key: `${f.id}|${hit.n}|${hit.s}`, label: `${name}, ${f.form} filed ${f.filed}`, text: hit.s, end: f.period, how: `passage ${hit.n}`, filing: f.id, form: f.form, filed: f.filed, url: `${f.url}#:~:text=${encodeURIComponent(hit.s.split(' ').slice(0, 8).join(' ')).replace(/-/g, '%2D')}` }).id;
        t.figures.push(id); const p = t.sides.pairs.at(-1); if (p) { p.right = id; } else t.sides.pairs = [{ left: t.figures[0], left_is: '', right: id, right_is: day(f.filed) }];
        const { question, ...words } = more; Object.assign(t.sides, words, question ? { question: question(day(f.filed)) } : {}); t.sides.right = 'What the notice says';
        if (t.test === 'A late report' && all.some(({ s }) => /weakness(?:es)? did not result in (?:a|any) (?:material )?misstatement/i.test(s))) t.sides.innocent = 'The company says that no figure it had already given out was wrong because of it.';
        if (t.test === 'A new auditor') { const none = all.find(({ s }) => /\bno (?:such )?(?:“|")?disagreements?|not (?:have|had) any disagreements?|no reportable events/i.test(s)); if (none) t.sides.innocent = 'The notice says that there was no disagreement. Companies also change auditors to save money, or by rule after some years.'; }
      }
    } catch { /* The list of filings still stands by itself. */ }
    if (said.length) { t.sides.what = `${t.sides.what} ${said.join(' ')}`; t.detail = `${t.detail} ${said.join(' ')}`; }
  }));
  return tests;
}
