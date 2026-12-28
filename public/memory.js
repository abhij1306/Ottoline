// What Ottoline remembers about a visitor. It lives in the visitor's own browser and nowhere else: which companies they
// looked at and what those looked like then, what they asked, and which questions they want to keep open. Files they give
// her are not a part of it. Of these, only what she found is kept, and only when the visitor says so.
const KEY = 'ottoline-remembers', EMPTY = () => ({ v: 1, seen: {}, files: null });
let held = null; const cut = (t, n) => (t.length > n ? `${t.slice(0, n - 2).replace(/\s\S*$/, '')} …` : t);
function read() { if (held) return held; try { const m = JSON.parse(localStorage.getItem(KEY)); held = m?.v === 1 && m.seen ? m : EMPTY(); } catch { held = EMPTY(); } return held; }
function write() { try { localStorage.setItem(KEY, JSON.stringify(held)); return true; } catch { return false; } }
/** Another tab may have erased or added something. */
addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) held = null; });

export const memory = {
  companies: () => Object.values(read().seen).sort((a, b) => (a.at < b.at ? 1 : -1)), of: (cik) => read().seen[cik] ?? null, files: () => read().files, any: () => !!(read().files || Object.keys(read().seen).length),
  /** Notes how a company looks today, and gives back how it looked the last time. */
  look(cik, now) { const m = read(), old = m.seen[cik] ? structuredClone(m.seen[cik]) : null; m.seen[cik] = { asked: [], open: [], ...old, ...now, cik, at: new Date().toISOString(), first: old?.first ?? new Date().toISOString() }; const all = memory.companies(); for (const x of all.slice(12)) delete m.seen[x.cik]; write(); return old; },
  asked(cik, q, a) { const c = read().seen[cik]; if (!c) return; c.asked = [...c.asked.filter((x) => x.q !== q), { q: cut(q, 240), a: cut(a, 600), at: new Date().toISOString() }].slice(-6); write(); },
  /** Keeps a question open, or lets it go when it is already kept. */
  keep(cik, x) { const c = read().seen[cik]; if (!c) return false; const had = c.open.some((y) => y.id === x.id); c.open = had ? c.open.filter((y) => y.id !== x.id) : [...c.open, { ...x, at: new Date().toISOString() }].slice(-8); write(); return !had; },
  keepFiles(x) { read().files = { ...x, at: new Date().toISOString() }; return write(); }, dropFiles() { read().files = null; write(); }, drop(cik) { delete read().seen[cik]; write(); },
  erase() { held = EMPTY(); try { localStorage.removeItem(KEY); } catch { /* nothing was kept */ } },
};
/** What is different between the last visit and now, in plain sentences. Both sides were worked out by code. */
export function since(old, now, say) {
  if (!old || !now) return null; const fresh = old.newest?.id !== now.newest?.id, was = new Map((old.odd ?? []).map((x) => [x.id, x.title])), is = new Map((now.odd ?? []).map((x) => [x.id, x.title])), moves = [];
  if (fresh) for (const [k, label] of [['net_income', 'Profit'], ['sales', 'Sales'], ['cash_from_operations', 'Cash from the business']]) { const a = old.year?.[k], b = now.year?.[k]; if (typeof a === 'number' && typeof b === 'number' && Math.abs(b - a) > Math.abs(a) * 0.02) moves.push(`${label} over four quarters went from ${say(a)} to ${say(b)}.`); }
  return { fresh, moves, came: fresh ? [...is].filter(([k]) => !was.has(k)).map(([, t]) => t) : [], went: fresh ? [...was].filter(([k]) => !is.has(k)).map(([, t]) => t) : [], open: (old.open ?? []).map((x) => ({ ...x, still: is.has(x.id) })), asked: old.asked?.at(-1) ?? null };
}
