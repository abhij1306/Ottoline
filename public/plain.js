// Everyday questions and their answers. The server works them out from the filed figures; this file knows how people ask
// them, and lays the answers out.
import { h, slip, told, worth } from './evidence.js';

export const ASKS = { health: 'Is it healthy?', profit: 'Where does the profit come from?', changed: 'What changed in a year?' };
const THEM = '(?:they|them|it|he|she|(?:the|this|that) (?:company|business|firm|one)|things)';
/** The ways people put each question. `NAME` stands where a company may be named. */
const WAYS = [
  ['health', [`(?:is|are) NAME (?:still |really |actually |financially )*(?:healthy|safe|sound|solid|stable|strong|weak|fine|ok|okay|good|in trouble|in danger|in good (?:shape|health)|in bad shape|at risk|struggling|broke|bankrupt|going (?:bust|bankrupt|under|broke)|about to (?:go (?:bust|bankrupt|under)|collapse|fail)|a good (?:company|business)|doing (?:well|ok|okay|fine|badly))(?: financially)?`, `how (?:healthy|safe|strong|solid|good|risky) (?:is|are) NAME`, `how (?:is|are) NAME (?:doing|getting on)`, `(?:can|could|will) NAME (?:still )?(?:pay (?:its|their|my|our|the) (?:bills?|debts?|suppliers|invoices?|staff|loans?)(?: back)?|pay (?:me|us)(?: back)?|survive|go (?:bust|bankrupt|under)|run out of (?:cash|money))`, `should i (?:worry|be worried)(?: about NAME)?`, `(?:i work (?:there|for NAME)|NAME owes? (?:me|us) money)(?:[,.;] .*)?`, `(?:should|would|could) (?:i|you|we) (?:buy|sell|hold|invest in|trust|lend to|work for|supply)(?: (?:shares|stock) (?:in|of))?(?: NAME)?(?: shares| stock)?(?: now)?`, `is NAME (?:stock |shares )?(?:a (?:good |safe )?(?:buy|investment)|worth (?:buying|it))`, `give NAME a (?:health )?check-?up`]],
  ['profit', [`where (?:does|do|did|is|are) (?:the |its |their |NAME(?:['’]s)? )?(?:profits?|money|earnings) (?:come|coming) from`, `how (?:does|do|did) NAME (?:make|earn)(?: (?:its|their|a|the|any))? (?:money|profits?|living)`, `what (?:happens to|becomes of) (?:each|every|a) (?:dollar|\\$ ?100|hundred dollars)(?: .*)?`, `where does (?:the|its|their) money go`, `why (?:is|are|did) (?:the |its |their )?(?:profits?|earnings) (?:up|down|rise|fall|grow|drop|so (?:high|low))`]],
  ['changed', [`what(?:['’]s| has| is|)? (?:changed|different|new)(?: (?:at|with|for|about) NAME)?(?: (?:in|over|since|from|this|the)(?: the| a)? ?(?:last |past )?(?:year|12 months|twelve months))?`, `how (?:has|have) NAME changed(?: .{0,30})?`]],
].map(([k, l]) => [k, l.map((t) => new RegExp(`^(?:so |and |hi |hey |please |tell me |can you tell me |i want to know )*${t.replaceAll('NAME', `(${THEM}|.{2,40}?)`)}$`, 'i'))]);
const SELF = new RegExp(`^${THEM}$`, 'i'), NOT = /^(?:my|your|our|these|those|the|a|an|there|that|what|who|i|we|you|everything|anything|finding.*|.*\b(?:payments?|invoices?|list|files?|contract|supplier|call|auditor|numbers?|figures?)\b.*)$/i;
/** What a sentence asks and about whom, or null when it is not one of these questions. */
export function meant(words) {
  const w = words.replace(/[.?!\s]+$/, '').replace(/\s+/g, ' ').trim(); if (w.length > 120) return null;
  for (const [ask, list] of WAYS) for (const re of list) { const m = re.exec(w); if (!m) continue; const who = m.slice(1).find((x) => x && !SELF.test(x))?.replace(/['’]s$/, ''); if (who && NOT.test(who)) continue; return { ask, who, advice: /\b(?:buy|sell|invest\w*|hold|shares|stock)\b/i.test(w) }; }
  return null;
}
const mark = { true: 'yes', false: 'no', null: 'so' };
/** `hero` and `pairs` are the workspace's own two sides. */
export function plainly(x, B, { hero, pairs, say }) {
  const note = h('p.how', x.note), list = (t, all) => (all?.length ? h('div', h('h3', t), h('ul', all.map((y) => h('li', y)))) : null);
  if (x.of === 'health') return h('div', hero(x.first, x.second), h('section.read', h('dl.well', x.rows.map((r) => h('div', { class: mark[r.good] }, h('dt', r.ask), h('dd', h('b', r.word), h('p', told(r.text, B)))))), note));
  if (x.of === 'profit') {
    const most = Math.max(100, ...x.rows.map((r) => Math.abs(B[r.now].value))), n = (v) => `${v < 0 ? '−' : ''}${x.cur}${Math.abs(v).toFixed(Math.abs(v) < 10 ? 1 : 0)}`;
    return h('div', hero(x.first, x.second), h('section.read', h('p.what', told(x.text, B)), h('h3', `What becomes of each ${x.cur}100 it sells`), h('div.hundred', x.rows.map((r) => { const v = B[r.now].value, gain = !r.total && v < 0; return h('button', { type: 'button', class: `${r.total ? 'total' : ''}${gain ? ' gain' : ''}`, onclick: () => slip(r.now, B) }, h('span', gain ? r.label.replace(/^Interest and anything/, 'Added from') : r.label), h('i', { style: `--w:${Math.max(0.6, (Math.abs(v) / most) * 100).toFixed(1)}%` }), h('b', gain ? `+${n(-v)}` : n(v)), h('small', r.then ? `${n(gain || B[r.then].value < 0 && !r.total ? -B[r.then].value : B[r.then].value)} a year before` : '')); })), note));
  }
  return h('div', hero(x.first, x.second, x.rows.length ? [x.left, x.right] : [], x.rows.length ? pairs(x.rows.map((r) => ({ left: r.left, right: r.right, left_is: r.label, right_is: r.label })), B, true) : null), h('section.read', x.fresh?.length || x.gone?.length ? h('div.three.two', list('Stands out now, and did not a year ago', x.fresh), list('Stood out a year ago, and no longer does', x.gone)) : h('p.what', 'My checks point at nothing that they did not point at a year ago.'), note));
}
