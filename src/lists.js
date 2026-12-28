// Payment lists with known answers. Each list is an ordinary year of a small business, with a few problems planted in it and
// many harmless things that look like problems. Every amount is made up, and the same number always gives the same list.
const NAMES = ['Harbour Cleaning Ltd', 'Quill Paper', 'Lamp & Co', 'Northgate Couriers', 'Bright Signs Ltd', 'Orchard Catering', 'Fenwick IT Services', 'Marlow Legal LLP', 'Peak Waste', 'Tern Plumbing', 'Cobalt Print', 'Aster Training', 'Dale Electrical', 'Pike Security', 'Rowan Interiors', 'Slate Roofing Ltd', 'Vale Stationery', 'Wren Marketing', 'Larch Timber', 'Moss Gardens'];
export const chance = (n) => { let a = n * 2654435761 >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** What can be wrong. Each plants its own rows and returns those a careful person would want to be shown. */
const PLANTS = {
  'one bill paid twice, weeks apart': (l) => { const x = l.pick((y) => y.amount > 300); return [x, l.add({ ...x, date: l.later(x.date, 20 + l.int(25)) })]; },
  'one bill paid twice, its number typed another way': (l) => { const x = l.pick((y) => y.amount > 300); return [x, l.add({ ...x, ref: l.r() < 0.5 ? x.ref.replace('-', ' ') : x.ref.replace(/^[A-Z]+-/, ''), date: l.later(x.date, 9 + l.int(20)) })]; },
  'one bill paid twice, under two supplier names': (l) => { const x = l.pick((y) => y.amount > 300); return [x, l.add({ ...x, who: x.who.replace(/ Ltd$| LLP$/, '') === x.who ? `${x.who} Limited` : x.who.replace(/ Ltd$| LLP$/, ''), date: l.later(x.date, 12) })]; },
  'one bill paid twice, two figures swapped': (l) => { const x = l.pick((y) => y.amount > 1000 && String(Math.trunc(y.amount))[1] !== String(Math.trunc(y.amount))[2]), s = String(Math.trunc(x.amount)); return [x, l.add({ ...x, amount: Math.round((+(s[0] + s[2] + s[1] + s.slice(3)) + x.amount - Math.trunc(x.amount)) * 100) / 100, date: l.later(x.date, 6) })]; },
  'one job split to stay under the limit': (l) => { const who = l.supplier(), d = l.day(); return [0, 1, 2].map((i) => l.add({ who, amount: l.limit - 20 - l.int(160), date: l.later(d, i), ref: l.ref(who) })); },
  'a supplier whose bills are numbered one after another': (l) => { const n = 101 + l.int(50); return Array.from({ length: 7 }, (_, i) => l.add({ who: 'Kestrel Consulting', amount: 1800 + l.int(900), date: l.later('2026-02-03', i * 33), ref: `KC-${n + i}` })); },
  'a name one letter from a known supplier': (l) => { const who = l.supplier(), i = 2 + l.int(3), y = who.slice(0, i) + (who[i] === 'a' ? 'e' : 'a') + who.slice(i + 1); return [l.add({ who: y, amount: 2400 + l.int(2000), date: l.day(), ref: `P-${900 + l.int(90)}` })]; },
  'a payment ten times its usual size': (l) => { const who = l.steady[0]; const same = l.rows.filter((x) => x.who === who.who); return [l.add({ ...same[0], amount: same[0].amount * 10, date: l.later(same[4].date, 3), ref: l.ref(who.who) })]; },
};
/** What looks wrong and is not. */
const HARMLESS = {
  'rent, the same each month': (l) => Array.from({ length: 12 }, (_, i) => l.add({ who: 'Castle Estates', amount: 2150, date: `2026-${String(i + 1).padStart(2, '0')}-01`, ref: `RENT-${String(i + 1).padStart(2, '0')}` })),
  'five places on one course, booked the same day': (l) => { const d = l.day(); return Array.from({ length: 5 }, () => l.add({ who: 'Aster Training', amount: 195, date: d, ref: l.ref('Aster Training') })); },
  'a bill taken back by a credit and sent again': (l) => { const x = l.pick((y) => y.amount > 300); return [l.add({ ...x, amount: -x.amount, date: l.later(x.date, 4), ref: `CR-${x.ref}` }), l.add({ ...x, date: l.later(x.date, 6) })]; },
  'two suppliers who use the same bill number': (l) => ['Peak Waste', 'Lamp & Co'].map((who, i) => l.add({ who, amount: 84 + i * 31, date: l.day(), ref: 'INV-1001' })),
  'weekly fruit, always the same price': (l) => Array.from({ length: 20 }, (_, i) => l.add({ who: 'Green Basket', amount: 42.5, date: l.later('2026-01-05', i * 7), ref: `GB${2200 + i * 13}` })),
  'a deposit and an equal last part': (l) => { const d = l.day(); return [l.add({ who: 'Rowan Interiors', amount: 3300, date: d, ref: 'RI-77A' }), l.add({ who: 'Rowan Interiors', amount: 3300, date: l.later(d, 41), ref: 'RI-77B' })]; },
  'two real suppliers with alike names': (l) => ['Dale Electrical', 'Dale Electronics'].flatMap((who) => [0, 1, 2].map(() => l.add({ who, amount: 100 + l.int(900), date: l.day(), ref: l.ref(who) }))),
};
export const KINDS = { planted: Object.keys(PLANTS), harmless: Object.keys(HARMLESS) };

export function makeList(n) {
  const r = chance(n), int = (k) => Math.floor(r() * k), rows = [], seen = {}, limit = 5000;
  const l = { r, int, rows, limit, day: () => `2026-${String(1 + int(12)).padStart(2, '0')}-${String(1 + int(27)).padStart(2, '0')}`, later: (d, k) => new Date(Date.parse(d) + k * 864e5).toISOString().slice(0, 10), supplier: () => NAMES[int(NAMES.length)], ref: (who) => { const k = (seen[who] ??= 1000 + int(8000)); seen[who] = k + 1 + int(60); return `${who.replace(/[^A-Z]/g, '').slice(0, 2)}-${seen[who]}`; }, add: (x) => { rows.push({ ...x }); return rows.at(-1); }, pick: (f) => { const all = rows.filter((x) => f(x) && !x.used && !x.steady && x.amount > 0), x = all[int(all.length)]; x.used = true; return x; } };
  l.steady = [{ who: 'Pike Security', amount: 640 }, { who: 'Fenwick IT Services', amount: 385 }]; for (const s of l.steady) for (let i = 0; i < 12; i++) l.add({ ...s, date: `2026-${String(i + 1).padStart(2, '0')}-15`, ref: l.ref(s.who), steady: true });
  for (let i = 0; i < 170; i++) { const who = l.supplier(); l.add({ who, amount: Math.round((60 + 4200 * r() ** 3) * 100) / 100, date: l.day(), ref: l.ref(who) }); }
  const some = (all, k) => [...all].map((x) => [r(), x]).sort((a, b) => a[0] - b[0]).slice(0, k).map((x) => x[1]), plants = some(KINDS.planted, 3), decoys = some(KINDS.harmless, 4), planted = [], harmless = [];
  for (const k of decoys) harmless.push({ kind: k, rows: HARMLESS[k](l) }); for (const k of plants) planted.push({ kind: k, rows: PLANTS[k](l) });
  const order = [...rows].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)), at = (x) => order.indexOf(x) + 2, out = (g) => g.map((x) => ({ kind: x.kind, rows: x.rows.map(at) }));
  return { n, limit, sheet: { name: 'list', rows: [['Date', 'Supplier', 'Number', 'Amount'], ...order.map((x) => [x.date, x.who, x.ref, x.amount])] }, planted: out(planted), harmless: out(harmless) };
}
/** Marks one list. A planted problem counts as found when a test points at two of its rows, or at its only one. */
export function markList(list, tests) {
  const odd = tests.filter((t) => t.result === 'stands out' && t.rows?.length), hit = (g) => odd.filter((t) => { const n = g.rows.filter((r) => t.rows.some((x) => +x.split('|')[1] === r)).length; return n >= Math.min(2, g.rows.length); }).map((t) => t.test);
  const known = new Set(list.planted.flatMap((g) => g.rows)), stray = odd.flatMap((t) => t.rows.map((x) => +x.split('|')[1]).filter((r) => !known.has(r)).map((r) => [t.test, r]));
  return { found: list.planted.map((g) => ({ kind: g.kind, by: hit(g) })), fooled: list.harmless.map((g) => ({ kind: g.kind, by: hit(g) })), stray };
}
