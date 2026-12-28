// Ottoline's workspace. Every figure on the page is a reference into the evidence book, and pressing it shows where it came from.
const $ = (s, at = document) => at.querySelector(s);
/** h('p.note', {onclick}, 'text', child): text is always set as text, never as HTML. */
function h(spec, ...rest) {
  const [head, ...cls] = spec.split('.'), [tag, id] = head.split('#'), el = document.createElement(tag || 'div'); if (id) el.id = id; if (cls.length) el.className = cls.join(' ');
  for (const r of rest.flat(3)) { if (r === null || r === undefined || r === false) continue; if (r instanceof Node) el.append(r); else if (typeof r === 'object') for (const [k, v] of Object.entries(r)) { if (k.startsWith('on')) el[k] = v; else if (k === 'style') el.style.cssText = v; else if (v === true) el.setAttribute(k, ''); else if (v !== false && v !== undefined && v !== null) el.setAttribute(k, v); } else el.append(String(r)); }
  return el;
}
const s = (tag, a, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); e.append(...kids.filter((k) => k !== null)); return e; };
const put = (at, ...kids) => { at.replaceChildren(...kids.flat(3).filter((k) => k !== null && k !== undefined && k !== false)); return at; };
const ask = async (path, body) => { const r = await fetch(`/api/${path}`, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), j = await r.json().catch(() => ({ error: 'The studio did not answer.' })); if (!r.ok) throw new Error(j.error); return j; };
let timer; const tell = (t) => { const n = $('#notice'); n.textContent = t; n.hidden = false; clearTimeout(timer); timer = setTimeout(() => (n.hidden = true), 6000); };
const act = (fn) => async (ev) => { const b = ev?.currentTarget; if (b instanceof HTMLButtonElement) b.disabled = true; try { await fn(ev); } catch (e) { tell(e.message); } finally { if (b instanceof HTMLButtonElement) b.disabled = false; } };

const month = (d) => new Date(d).toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }), day = (d) => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const num = (x, d = 0) => x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }), sign = (v) => (v < 0 ? '−' : '');
/** A value in words, as large as it needs to be. */
function worth(e) {
  if (typeof e.value !== 'number') return `“${e.text}”`; const v = e.value, a = Math.abs(v), u = e.unit;
  if (u === 'USD') return `${sign(v)}$${a >= 1e9 ? `${num(a / 1e9, a < 1e11 ? 2 : 0)} billion` : a >= 1e6 ? `${num(a / 1e6, a < 1e8 ? 1 : 0)} million` : num(a, a < 100 && a % 1 ? 2 : 0)}`;
  if (u === '%') return `${sign(v)}${num(a, 1)}%`; return `${sign(v)}${num(a, a % 1 ? (a < 1 ? 3 : 1) : 0)}${['amount', 'count', 'pure'].includes(u) ? '' : ` ${u}`}`;
}
const brief = (e) => { const v = e.value, a = Math.abs(v); return e.unit === 'USD' ? `${sign(v)}${a >= 1e9 ? `${num(a / 1e9, 1)}bn` : `${num(a / 1e6)}m`}` : `${sign(v)}${num(a, a % 1 ? 1 : 0)}${e.unit === '%' ? '%' : ''}`; };

const S = { studio: null, cik: null, exam: null, id: null, view: 'easel', lamp: 0, finding: null, log: [], full: false, seat: null, look: null };
const here = () => S.studio?.companies.find((c) => c.cik === S.cik), book = () => S.exam?.book ?? {};

// ---------- evidence slips
const chip = (id, from) => h('button.ref', { type: 'button', title: from?.[id]?.label ?? 'Where this came from', 'aria-label': `Evidence ${id}`, onclick: () => slip(id, from) }, id);
/** Text with its references turned into buttons. */
const told = (text, from) => String(text ?? '').split(/(\[[FSQB]\d+(?:\s*,\s*[FSQB]\d+)*\])/).map((p) => (/^\[[FSQB]\d/.test(p) ? p.slice(1, -1).split(/\s*,\s*/).map((id) => chip(id, from)) : p));
const paras = (text) => String(text ?? '').split(/\n+/).filter(Boolean).map((p) => h('p', told(p)));
function slip(id, from) {
  const B = from ?? book(), d = $('#slip'); let depth = 0;
  const tree = (id) => {
    const e = B[id]; if (!e) return h('p.gone', `${id} is not on show here.`); const filings = (e.from ?? []).filter((x) => typeof x === 'object'), parts = (e.from ?? []).filter((x) => typeof x === 'string');
    return h('div.leaf', h('p.what', h('b', id), ' ', e.label), h('p.worth', worth(e)), e.text && typeof e.value === 'number' ? h('blockquote', e.text) : null,
      h('p.how', id[0] === 'S' ? ['Worked out by code: ', h('code', e.how)] : filings.length > 1 ? [`Not printed anywhere. ${e.how[0].toUpperCase()}${e.how.slice(1)}.`] : id[0] === 'Q' ? `Exact words, ${e.how}` : `${e.how[0].toUpperCase()}${e.how.slice(1)}`, e.cell ? `, cell ${e.cell.split('!').at(-1)}` : ''),
      filings.length ? h('ul.from', filings.map((f) => h('li', h('a', { href: f.url, target: '_blank', rel: 'noreferrer' }, `${f.form} filed ${day(f.filed)}`), h('small', `${f.start ? `${day(f.start)} to ` : ''}${day(f.end)} · ${f.concept}`)))) : null,
      e.url ? h('p', h('a', { href: e.url, target: '_blank', rel: 'noreferrer' }, id[0] === 'B' ? 'Open the file in Box' : 'Open the filing at these words')) : null,
      parts.length && depth++ < 14 ? h('div.under-it', h('small', 'Built from'), parts.map(tree)) : null);
  };
  put($('#slip-body'), tree(id)); if (!d.open) d.showModal(); d.scrollTop = 0;
}

// ---------- the canvas and its lens
const GROUPS = [['Quarter by quarter', ['sales', 'cost_of_sales', 'gross_profit', 'gross_margin', 'operating_income', 'net_income']], ['Cash flow, printed as the year so far', ['inventory_write_down', 'paid_ahead_change', 'cash_from_operations', 'capital_spending', 'buybacks']], ['On the last day', ['cash', 'receivables', 'inventory', 'finished_goods', 'payables', 'deferred_revenue', 'debt', 'equity', 'contracted_sales', 'purchase_commitments']]];
const LAMPS = [
  ['X-ray', 'Each quarter alone', 'Cash flow statements print the year so far, and a yearly report never shows its last quarter alone. The X-ray takes one filing from the next. Bright figures were never printed as such.'],
  ['Raking light', 'Change on the quarter before', 'Light from the side shows ridges. Each figure becomes its change on the quarter before, and the steepest ones stand out.'],
  ['Scale', 'As a part of sales', 'Each figure is weighed against that quarter’s sales, so a company that is growing fast can be compared with itself.']];
const cellOf = (ids) => { const set = new Set(), walk = (id) => { if (set.has(id)) return; set.add(id); for (const f of book()[id]?.from ?? []) if (typeof f === 'string') walk(f); }; ids.forEach(walk); return set; };
function canvas() {
  const E = S.exam?.easel; if (!E) return h('p.quiet', 'The easel is empty.'); const B = book(), by = Object.fromEntries(E.lines.map((l) => [l.key, l])), sales = by.sales?.quarter ?? [], odd = new Set((S.exam.tests ?? []).filter((t) => t.result === 'stands out').flatMap((t) => t.figures ?? []));
  const kept = S.exam.report?.keep.map((k) => S.exam.findings[k.finding]) ?? [], pins = new Map(); kept.forEach((f, i) => { for (const id of cellOf([f.amount])) if (!pins.has(id)) pins.set(id, [i + 1, f.id]); });
  const val = (id) => B[id]?.value, mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? 0;
  const paint = (lamp) => h('table', h('thead', h('tr', h('th', lamp < 0 ? 'US$ millions' : LAMPS[lamp][1]), E.ends.map((e) => h('th', month(e))))), GROUPS.map(([name, keys]) => {
    const rows = keys.filter((k) => by[k]); if (!rows.length) return null;
    return h('tbody', h('tr.sec', h('th', { colspan: E.ends.length + 1 }, name)), rows.map((k) => {
      const l = by[k], pc = k === 'gross_margin', ch = l.quarter.map((id, i) => (i && id && l.quarter[i - 1] && val(l.quarter[i - 1]) ? (pc ? val(id) - val(l.quarter[i - 1]) : ((val(id) - val(l.quarter[i - 1])) / Math.abs(val(l.quarter[i - 1]))) * 100) : null)), usual = mid(ch.filter((x) => x !== null).map(Math.abs));
      return h('tr', { 'data-k': k }, h('th', { scope: 'row' }, l.label), E.ends.map((_, i) => {
        const q = l.quarter[i], p = l.printed[i]; let t = '–', hot = false, under = '';
        if (lamp < 0) { if (p) { t = pc ? `${num(val(p), 1)}%` : `${sign(val(p))}${num(Math.abs(val(p)) / 1e6)}`; const m = B[p].months; if (m > 3) under = `${m} mo`; const pin = pins.get(q) ?? pins.get(p); return h('td', { 'data-id': p }, pin ? h('button.pin', { type: 'button', 'aria-label': `Finding ${pin[0]}`, onclick: (e) => { e.stopPropagation(); choose(pin[1], true); } }, pin[0]) : null, t, under ? h('sup', under) : null); } }
        else if (lamp === 0) { if (q) { t = pc ? `${num(val(q), 1)}%` : `${sign(val(q))}${num(Math.abs(val(q)) / 1e6)}`; hot = q !== p; } }
        else if (lamp === 1) { if (ch[i] !== null) { t = `${ch[i] > 0 ? '+' : sign(ch[i])}${Math.abs(ch[i]) >= 1000 ? 'over 1,000' : num(Math.abs(ch[i]), pc ? 1 : 0)}${pc ? ' pts' : '%'}`; hot = Math.abs(ch[i]) > (pc ? 3 : 40) && Math.abs(ch[i]) >= usual; } }
        else if (q && !pc && sales[i] && val(sales[i])) { const x = (val(q) / val(sales[i])) * 100; t = `${sign(x)}${num(Math.abs(x), Math.abs(x) < 10 ? 1 : 0)}%`; hot = odd.has(q); } else if (pc && q) t = `${num(val(q), 1)}%`;
        return h(`td${hot ? '.hot' : ''}${odd.has(q) && lamp === 0 ? '.odd' : ''}`, t);
      }));
    }));
  }));
  const ring = h('div.ring', { tabindex: 0, role: 'application', 'aria-label': 'Lens. Move it with the arrow keys, or tick Light the whole canvas.' }), under = h('div.under', { 'aria-hidden': S.full ? 'false' : 'true' }, paint(S.lamp)), top = h('div.top', paint(-1)), cv = h(`div.cv${S.full ? '.full' : ''}`, { style: `--x:${S.at?.[0] ?? 75}%;--y:${S.at?.[1] ?? 30}%` }, top, under, ring), scroll = h('div.scroll', cv);
  const go = (x, y) => { const b = cv.getBoundingClientRect(); S.at = [Math.max(0, Math.min(100, ((x - b.left) / b.width) * 100)), Math.max(0, Math.min(100, ((y - b.top) / b.height) * 100))]; cv.style.setProperty('--x', `${S.at[0]}%`); cv.style.setProperty('--y', `${S.at[1]}%`); };
  cv.onpointermove = (e) => { if (e.pointerType === 'mouse' || ring.hasPointerCapture(e.pointerId)) go(e.clientX, e.clientY); };
  // A press opens the slip behind the figure that is showing: the printed one, or the quarter under the lens.
  cv.onclick = (e) => { const i = [...document.elementsFromPoint(e.clientX, e.clientY)].find((x) => x.matches?.('.top td')); go(e.clientX, e.clientY); if (!i) return; const l = by[i.parentNode.dataset.k], n = i.cellIndex - 1, id = S.lamp === 0 ? l.quarter[n] : l.printed[n]; if (id) slip(id); };
  ring.onpointerdown = (e) => ring.setPointerCapture(e.pointerId); ring.onkeydown = (e) => { const d = { ArrowLeft: [-40, 0], ArrowRight: [40, 0], ArrowUp: [0, -34], ArrowDown: [0, 34] }[e.key]; if (!d) return; e.preventDefault(); const b = ring.getBoundingClientRect(); go(b.left + b.width / 2 + d[0], b.top + b.height / 2 + d[1]); };
  const aim = (ids) => { const want = [...ids]; let k, n = -1; for (const id of want) { const l = E.lines.find((x) => x.quarter.includes(id) || x.printed.includes(id)); if (l && GROUPS.some(([, g]) => g.includes(l.key))) { k = l.key; n = Math.max(l.quarter.indexOf(id), l.printed.indexOf(id)); break; } } if (n < 0) return false; const td = $(`tr[data-k="${k}"]`, top).cells[n + 1], a = td.getBoundingClientRect(); scroll.scrollLeft += a.left - scroll.getBoundingClientRect().left - (scroll.clientWidth + $('th', top).offsetWidth) / 2 + a.width / 2; const c = td.getBoundingClientRect(); go(c.left + c.width / 2, c.top + c.height / 2); return true; };
  // Left alone, the lens waits over the figure most worth uncovering: one whose sign is not what was printed.
  S.aim = (ids) => { if (ids && aim(cellOf(ids))) return; let best, top = -1; for (const l of E.lines) if (GROUPS.some(([, g]) => g.includes(l.key))) l.quarter.forEach((q, i) => { if (!q || !l.printed[i] || q === l.printed[i]) return; const a = val(q), b = val(l.printed[i]), w = (Math.sign(a) !== Math.sign(b) ? 10 : 0) + (odd.has(q) ? 5 : 0) + i / 10; if (w > top) { top = w; best = q; } }); if (best) aim([best]); };
  return h('div', h('div.lamps', { role: 'group', 'aria-label': 'Lamps' }, LAMPS.map((l, i) => h('button', { type: 'button', 'aria-pressed': String(S.lamp === i), onclick: () => { S.lamp = i; easel(true); } }, l[0])), h('label', h('input', { type: 'checkbox', checked: S.full, onchange: (e) => { S.full = e.target.checked; easel(true); } }), 'Light the whole canvas')), h('div.frame', scroll), h('p.cap', LAMPS[S.lamp][2], ' Press any figure to see which filing it came from.'));
}

// ---------- charts drawn from the evidence book
function chart(c) {
  const B = book(), W = 660, H = 260, up = c.up.map((id) => B[id]).filter(Boolean), across = (c.across ?? []).map((id) => B[id]), against = (c.against ?? []).map((id) => B[id]).filter(Boolean); if (up.length < 2 || across.some((x) => !x)) return null;
  const v = [...up, ...against].map((e) => e.value), lo = Math.min(0, ...v), hi = Math.max(0, ...v), pad = (hi - lo) * 0.12 || 1, y = (n) => H - 40 - ((n - lo) / (hi - lo + pad)) * (H - 66), g = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${c.title}. ${up.map((e) => `${e.label}: ${worth(e)}`).join('; ')}` }), text = (x, yy, t, a = {}) => s('text', { x, y: yy, 'text-anchor': 'middle', ...a }, t), tip = (e) => s('title', {}, `${e.label}: ${worth(e)}`);
  const name = (e) => (e.end ? month(e.end) : B[(e.from ?? []).find((f) => B[f]?.end)]?.end ? month(B[(e.from ?? []).find((f) => B[f]?.end)].end) : (/((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w* \d{4})/.exec(e.label)?.[1] ?? '')), lab = up.map(name), short = lab.every(Boolean) && new Set(lab).size === lab.length;
  if (c.form === 'scatter') {
    const xs = across.map((e) => e.value), a = Math.min(...xs), b = Math.max(...xs), x = (n) => 50 + ((n - a) / (b - a || 1)) * (W - 130); g.append(s('line', { x1: 30, x2: W, y1: y(0), y2: y(0), class: 'axis' })); up.forEach((e, i) => g.append(s('circle', { cx: x(xs[i]), cy: y(e.value), r: i === up.length - 1 ? 8 : 6, class: i === up.length - 1 ? 'ink2' : 'ink1' }, tip(e)), text(x(xs[i]) + (x(xs[i]) > W - 140 ? 6 : 10), y(e.value) - 12, `${short ? lab[i] : i + 1}: ${brief(e)}`, { 'text-anchor': x(xs[i]) > W - 140 ? 'end' : 'start' })));
    g.append(text(W - 4, H - 8, `${across[0].label.split(',')[0]}, ${brief(across[xs.indexOf(a)])} to ${brief(across[xs.indexOf(b)])}, left to right`, { 'text-anchor': 'end' }));
  } else {
    const step = (W - 20) / up.length, two = against.length === up.length, w = Math.min(56, (step * 0.62) / (two ? 2 : 1)), mid = (i) => 10 + step * (i + 0.5); g.append(s('line', { x1: 6, x2: W - 6, y1: y(0), y2: y(0), class: 'axis' }));
    const set = (list, cls, off) => { if (c.form === 'line') g.append(s('polyline', { points: list.map((e, i) => `${mid(i)},${y(e.value)}`).join(' '), class: `${cls} path` })); list.forEach((e, i) => { const yy = y(e.value), z = y(0); g.append(c.form === 'line' ? s('circle', { cx: mid(i), cy: yy, r: 5, class: cls }, tip(e)) : s('rect', { x: mid(i) - w / 2 + off, y: Math.min(yy, z), width: w - 2, height: Math.max(1.5, Math.abs(yy - z)), rx: 2, class: cls }, tip(e)), text(mid(i) + off, e.value < 0 && c.form !== 'line' ? yy + 16 : yy - 8, brief(e))); }); };
    set(up, 'ink1', two && c.form === 'bars' ? -w / 2 : 0); if (two) set(against, 'ink2', c.form === 'bars' ? w / 2 : 0); up.forEach((e, i) => g.append(text(mid(i), H - 8, short ? lab[i] : e.label.split(',')[0].slice(0, Math.floor(step / 7)))));
  }
  const key = against.length ? h('p.key', h('i.k1'), `${up[0].company ?? up[0].label.split(',')[0]} `, h('i.k2'), against[0].company ?? against[0].label.split(',')[0]) : null; return h('figure', h('figcaption', c.title), key, h('div.scroll', g));
}

// ---------- the condition report
const choose = (id, jump) => { S.finding = id; S.at = null; easel(); S.aim?.([S.exam.findings[id].amount, ...S.exam.findings[id].evidence]); if (jump) $('#one')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
function report() {
  const e = S.exam, r = e.report, own = S.studio.owner; if (!r) return tests(e);
  const f = e.findings[S.finding] ?? e.findings[r.keep[0]?.finding], kept = r.keep.find((k) => k.finding === f?.id), rule = e.rulings?.[f?.id], holds = Object.values(e.team).flatMap((t) => t.holds ?? []), asks = own ? r.keep.filter((k) => e.rulings?.[k.finding]?.ruling === 'Ask them') : r.keep;
  return h('section.cond', h('h2', 'Condition report'), h('p.lead', `${r.keep.length ? `${r.keep.length} thing${r.keep.length === 1 ? '' : 's'} to explain` : 'Nothing to explain'}, examined ${day(r.at)}. Questions, not verdicts: no score, and no advice to buy or sell.`),
    f ? h('div.split', h('div#list', r.keep.map((k, i) => { const x = e.findings[k.finding]; return h('button', { type: 'button', 'aria-current': String(x.id === f.id), onclick: () => choose(x.id) }, h('b', `${i + 1}. ${x.title}`), h('span', `${worth(book()[x.amount])} · ${S.studio.crew[x.by]?.name ?? x.by}${e.rulings?.[x.id] ? ` · ${e.rulings[x.id].ruling}` : ''}`)); })),
      h('article#one', h('h3', f.title), paras(f.says), f.chart ? chart(f.chart) : null, h('p', h('b', 'Why it matters. '), told(kept.matters)), f.defence ? h('div.def', h('h4', `The defence: ${f.defence.weight}`), paras(f.defence.says)) : null, h('h4', 'What would settle it'), h('p', told(f.question)), checker(f),
        own ? [h('h4', 'Your ruling'), h('div.rule', { role: 'group', 'aria-label': 'Your ruling' }, S.studio.rulings.map((x) => h('button', { type: 'button', 'aria-pressed': String(rule?.ruling === x), onclick: act(async () => { const why = $('#why')?.value ?? ''; e.rulings = await ask('rule', { id: e.id, finding: f.id, ruling: rule?.ruling === x ? '' : x, why }); easel(true); tell(rule?.ruling === x ? 'Ruling removed.' : { Explained: 'She will not raise it again unless the figure moves.', 'Ask them': 'Its question is in the letter.', 'Keep watching': 'She will come back to it at the next filing.', 'Not important': 'She will leave things like this aside for this company.' }[x]); }) }, x))), h('label.why', 'Why, if she should know', h('input#why', { value: rule?.why ?? '', maxlength: 400 }))] : null)) : h('p', 'She found nothing worth raising.'),
    h('div.low', h('div', h('h3', 'The kindest reading'), paras(r.kindest), h('h3', 'Next time'), paras(r.next)), h('div', h('h3', 'Checked, and it holds'), holds.length ? h('ul', holds.map((x) => h('li', told(x)))) : h('p', 'Nothing was handed in under this heading.')),
      h('div', h('h3', 'Letter to the company'), asks.length ? [h('ol', asks.map((k) => h('li', told(e.findings[k.finding].question)))), h('button', { type: 'button', onclick: act(async (ev) => { await navigator.clipboard.writeText(asks.map((k, i) => `${i + 1}. ${e.findings[k.finding].question.replace(/\s?\[[FSQB\d,\s]+\]/g, '')}`).join('\n\n')); tell('Copied.'); }) }, 'Copy the questions')] : h('p', 'Rule “Ask them” on a finding and its question lands here.')), h('div', h('h3', 'Not looked at'), h('ul', [...r.not_looked_at, ...Object.values(e.team).flatMap((t) => t.not_done ?? [])].map((x) => h('li', told(x))))), r.set_aside.length ? h('div', h('h3', 'Set aside'), h('ul', r.set_aside.map((x) => h('li', h('b', `${e.findings[x.finding].title}. `), told(x.why))))) : null,
      own ? h('div', h('h3', 'In your Box'), e.filed?.length ? h('ul', e.filed.map((x) => h('li', h('a', { href: x.url, target: '_blank', rel: 'noreferrer' }, x.name)))) : h('p', e.box_problem ?? 'Not filed.'), h('button', { type: 'button', onclick: act(async () => { e.filed = await ask('refile', { id: e.id }); easel(true); tell('Filed in Box.'); }) }, 'File it with my rulings')) : null));
}
/** Anyone may try to get a wrong number past the check that every finding went through. */
const checker = (f) => { const t = h('textarea', { rows: 5, maxlength: 1500, 'aria-label': 'The finding, to change' }, f.says), out = h('p.verdict', { role: 'status' }); return h('details', h('summary', 'Try to get a wrong number past her'), h('p', 'Change any figure below. This is the same check each specialist’s work goes through before Ottoline sees it.'), t, h('button', { type: 'button', onclick: act(async () => { const { bad } = await ask(`check?id=${S.exam.id}&finding=${f.id}&text=${encodeURIComponent(t.value)}`); out.textContent = bad.length ? `Sent back. No evidence supports ${bad.join(', ')}.` : 'Let through. Every figure matches the evidence it cites.'; out.className = `verdict ${bad.length ? 'no' : 'yes'}`; }) }, 'Hand it in'), out); };
function tests(e) {
  const t = e.tests ?? [], odd = t.filter((x) => x.result === 'stands out'), row = (x) => h('li', h('b', `${x.test}. `), x.detail ?? x.why, ' ', (x.figures ?? []).slice(0, 5).map((id) => chip(id)));
  return h('section.cond', h('h2', 'What code notices by itself'), h('p.lead', S.studio.owner && here() ? (e.status === 'stopped' ? `Her examination stopped: ${e.problem} ` : 'Ottoline has not examined this company yet. ') : '', 'These tests ran just now on the filed figures, with no AI. They say where to look, not what it means.'), S.studio.owner && here() ? h('p', startForm(e)) : null,
    h('div.low', h('div', h('h3', 'Stands out'), odd.length ? h('ul', odd.map(row)) : h('p', 'Nothing.')), h('div', h('h3', 'Holds'), h('ul', t.filter((x) => x.result === 'holds').map(row))), h('div', h('h3', 'Could not run'), h('ul', t.filter((x) => x.result === 'could not run').map(row)))));
}
function startForm(e) {
  const c = here(), busy = S.studio.job, i = h('input', { placeholder: 'Anything to look at first? (optional)', 'aria-label': 'What to look at first', maxlength: 600 }), go = (id) => act(async () => { const r = await ask('examine', { cik: c.cik, focus: i.value, id }); S.view = 'studio'; S.id = r.id; await refresh(true); });
  return h('span.start', i, h('button.go', { type: 'button', disabled: !!busy, onclick: go() }, busy ? 'She is busy' : 'Examine this company'), e?.status === 'stopped' && Object.keys(e.findings ?? {}).length ? h('button', { type: 'button', disabled: !!busy, onclick: go(e.id) }, 'Carry on from where she stopped') : null, h('small', `Up to $${S.studio.settings.limit} of Claude, about 8 minutes.`));
}
function easel(still) {
  const m = $('#main'), y = scrollY; put(m, S.exam ? [S.studio.owner || !S.exam.report ? null : h('p.opening', h('b', 'Ottoline: '), told(S.exam.report.opening)), h('div.wrap', canvas()), report()] : h('div.wrap', h('p.quiet', S.studio.companies.length ? 'Fetching the figures…' : 'Nothing is on the wall yet. Name a company to begin.')));
  if (S.exam && !S.at) S.aim?.(S.finding ? [S.exam.findings[S.finding].amount, ...S.exam.findings[S.finding].evidence] : null); if (still) scrollTo(0, y);
}

// ---------- the studio: who did what, and when
let play = null;
function studio() {
  const e = S.exam, m = $('#main'); clearInterval(play); play = null; if (!e?.log?.length) return put(m, h('div.wrap.dark', h('h2', 'In the studio'), h('p', 'Nobody has worked on this company yet.'), S.studio.owner && here() ? startForm(e) : null));
  const log = e.log, t0 = Date.parse(log[0].at), live = e.status === 'working', t1 = Math.max(Date.parse(log.at(-1).at), t0 + 1000) + (live ? 4000 : 0), who = ['ottoline', ...new Set([...Object.keys(e.team ?? {}), ...log.map((l) => l.who)])].filter((x, i, a) => a.indexOf(x) === i), name = (k) => (k === 'ottoline' ? 'Ottoline' : (S.studio.crew[k]?.name ?? k)), pc = (t) => ((t - t0) / (t1 - t0)) * 100;
  const count = Object.keys(e.book).length, back = log.filter((l) => l.kind === 'snag').length, mins = Math.max(1, Math.round((t1 - t0) / 60000));
  const feed = h('ol.feed', { 'aria-live': 'off' }), head = h('div.head'), lanes = h('div.lanes', who.map((k) => h('button.lane', { type: 'button', 'aria-pressed': String(S.seat === k), onclick: () => { S.seat = S.seat === k ? null : k; studio(); } }, h('b', name(k)), h('small', k === 'ottoline' ? (live ? 'leading' : e.status) : (e.team?.[k]?.doing ?? '')), h('span.track', log.filter((l) => l.who === k).map((l) => h(`i.${l.kind}`, { style: `left:${pc(Date.parse(l.at))}%`, title: l.text }))))), h('div.heads', head));
  const show = (at) => { head.style.left = `${pc(at)}%`; const seen = log.filter((l) => Date.parse(l.at) <= at && (!S.seat || l.who === S.seat)); put(feed, seen.slice(-14).reverse().map((l) => h(`li.${l.kind}`, h('b', name(l.who)), ' ', l.kind === 'snag' ? 'was sent back: ' : l.kind === 'sends' ? 'to ' : l.kind === 'says' ? 'says: ' : '', told(l.text)))); lanes.style.setProperty('--now', `${pc(at)}%`); };
  const start = () => { clearInterval(play); let at = t0; const step = (t1 - t0) / 450; b.textContent = 'Stop the replay'; play = setInterval(() => { at += step; show(at); if (at >= t1) stop(); }, 100); }, stop = () => { clearInterval(play); play = null; b.textContent = 'Replay the examination in 45 seconds'; show(t1); }, b = h('button.go', { type: 'button', onclick: () => (play ? stop() : start()) }, 'Replay the examination in 45 seconds');
  const seat = S.seat && S.seat !== 'ottoline' ? e.team[S.seat] : null, made = Object.values(e.findings ?? {}).filter((f) => f.by === S.seat);
  put(m, h('div.wrap.dark', h('h2', live ? 'At work now' : 'How she worked it out'), h('p.lead', `${who.length} agents, ${mins} minute${mins === 1 ? '' : 's'}, ${num(count)} pieces of evidence entered${back ? `, and ${back} thing${back === 1 ? '' : 's'} sent back by the checks` : ''}. Each mark is something an agent really did. Press a name to follow one of them.`),
    e.problem ? h('p.problem', e.problem) : null, h('p.start', live ? (S.studio.owner ? h('button', { type: 'button', onclick: act(async () => { await ask('stop', {}); tell('She stops after the current step.'); }) }, 'Stop') : null) : b, S.studio.owner && e.spent?.usd ? h('small', `$${e.spent.usd.toFixed(2)} of Claude so far`) : null, !live && S.studio.owner && here() ? startForm(e) : null),
    lanes, h('div.pair', feed, S.seat ? h('div.seat', h('h3', name(S.seat)), S.seat === 'ottoline' ? h('p', 'Decides what is worth examining, writes each brief, sends work back, and chooses what you see.') : h('p', S.studio.crew[S.seat]?.does), seat?.task ? [h('h4', 'Her brief'), h('p', told(seat.task))] : null, made.length ? [h('h4', 'Handed in'), h('ul', made.map((f) => h('li', f.title)))] : null, seat?.note ? [h('h4', 'Their note'), h('p', told(seat.note))] : null) : null)));
  show(t1);
}

// ---------- settings
function settings() {
  const v = S.studio.settings, c = here(), team = structuredClone(v.team), own = structuredClone(v.own ?? []), save = (patch, words = 'Saved. It counts from the next examination.') => ask('save', patch).then(async () => { await refresh(false); tell(words); });
  const field = (label, input, note) => h('label.f', h('span', label), input, note ? h('small', note) : null), pick = (value, list, on) => h('select', { onchange: (e) => on(e.target.value) }, list.map(([k, t]) => h('option', { value: k, selected: k === value }, t))), tick = (on, label, fn) => h('label.tick', h('input', { type: 'checkbox', checked: on, onchange: act((e) => fn(e.currentTarget.checked)) }), label);
  const member = ([k, m]) => { const mine = own.find((o) => o.key === k); return h('div.member', tick(team[k]?.on !== false, m.name, (on) => save({ team: { [k]: { ...team[k], on } } })), h('p', m.does), h('details', h('summary', mine ? 'Change or remove' : 'Tell them something extra'), field('Extra instructions', h('textarea', { rows: 2, maxlength: 600, onchange: act((e) => save({ team: { [k]: { ...team[k], extra: e.currentTarget.value } } })) }, team[k]?.extra ?? '')), field('Which Claude they use', pick(team[k]?.model ?? 'light', [['light', 'Sonnet 5.6'], ['strong', 'Opus 5.6, twice the price']], (model) => save({ team: { [k]: { ...team[k], model } } }))), field('How hard they think', pick(team[k]?.effort ?? 'medium', [['low', 'Quickly'], ['medium', 'Normally'], ['high', 'Hard, and at more cost']], (x) => act(() => save({ team: { [k]: { ...team[k], effort: x } } }))())), mine ? h('button', { type: 'button', onclick: act(() => save({ own: own.filter((o) => o.key !== k) }, 'Removed.')) }, 'Remove this specialist') : null)); };
  const n = { name: h('input', { maxlength: 40, placeholder: 'The export clerk' }), does: h('input', { maxlength: 160, placeholder: 'Checks what the company says about export rules' }), brief: h('textarea', { rows: 4, maxlength: 1500, placeholder: 'You look for…' }), sets: S.studio.toolsets.map((t) => { const i = h('input', { type: 'checkbox', value: t, checked: t === 'filings' || t === 'figures' }); return [i, h('label.tick', i, t)]; }) }, ta = (list, on, rows = 4) => h('textarea', { rows, onchange: act((e) => on(e.currentTarget.value.split('\n'))) }, list.join('\n'));
  put($('#main'), h('div.wrap.dark', h('h2', 'How she works for you'), h('p.lead', 'You can also just tell her, for example “read this as a lender” or “leave rivals out of it”.'),
    h('div.set', field('You are reading as', pick(v.reader, S.studio.readers.map((r) => [r, r[0].toUpperCase() + r.slice(1)]), (x) => act(() => save({ reader: x }))()), 'Changes what she puts first.'), field('Too small to raise, as a percent of a quarter’s sales', h('input', { type: 'number', min: 0, max: 20, step: 0.1, value: v.materiality, onchange: act((e) => save({ materiality: e.currentTarget.value })) })), field('Always compare with', h('input', { value: v.sisters.join(', '), placeholder: 'DELL, HPE', onchange: act((e) => save({ sisters: e.currentTarget.value.split(',') })) }), 'Tickers. Leave empty and the specialist chooses.'), field('Quarters on the easel', h('input', { type: 'number', min: 4, max: 12, value: v.quarters, onchange: act((e) => save({ quarters: e.currentTarget.value })) }))),
    field('Standing instructions, one on each line', ta(v.rules, (rules) => save({ rules }))), h('h3', 'Who works for her'), h('div.team', Object.entries(S.studio.crew).map(member)),
    h('details.new', h('summary', 'Hire a specialist of your own'), field('Name', n.name), field('What they do, in one line', n.does), field('Their brief', n.brief), h('div.ticks', n.sets.map((x) => x[1])), h('button.go', { type: 'button', onclick: act(async () => { if (!n.name.value.trim() || !n.brief.value.trim()) throw new Error('Give them a name and a brief.'); await save({ own: [...own, { name: n.name.value, does: n.does.value || n.name.value, brief: n.brief.value, toolsets: n.sets.filter(([i]) => i.checked).map(([i]) => i.value) }] }, 'Hired.'); }) }, 'Hire them')),
    h('h3', 'Money'), h('div.set', field('Most she may spend on one examination, in dollars', h('input', { type: 'number', min: 0.5, max: 20, step: 0.5, value: v.limit, onchange: act((e) => save({ limit: e.currentTarget.value })) })), field('Most she may spend in a day, in dollars', h('input', { type: 'number', min: 0, max: 100, step: 0.5, value: v.daily, onchange: act((e) => save({ daily: e.currentTarget.value })) })), field('Most she may ever spend, in dollars', h('input', { type: 'number', min: 0, max: 100, step: 0.5, value: v.allowance, onchange: act((e) => save({ allowance: e.currentTarget.value })) }), `$${S.studio.spent.usd.toFixed(2)} used so far.`)),
    h('h3', 'Box'), tick(v.box, 'Read case files from Box, and file reports there', (box) => save({ box }, box ? 'She uses Box again.' : 'She leaves Box alone.')), c ? h('p', `Put private files for this company in Box, in Under the Varnish / ${c.name} / Case files. She opens nothing outside that folder.`) : null,
    h('h3', 'The night porter'), h('p', 'Once a day he reads the SEC’s list of new filings for each company on the wall. That costs nothing.'), tick(v.porter.on, 'Watch for new filings', (on) => save({ porter: { ...v.porter, on } }, on ? 'The night porter is on duty.' : 'The night porter is off.')), tick(v.porter.begins, 'When a quarterly or yearly report arrives, let her begin by herself', (begins) => save({ porter: { ...v.porter, begins } })), h('p.start', h('button', { type: 'button', onclick: act(async () => { const r = await ask('porter', {}); await refresh(false); tell(r.join('. ')); }) }, 'Look now'), S.studio.porter ? h('small', `Last looked ${day(S.studio.porter.at)}: ${S.studio.porter.result.join('. ')}`) : null),
    h('h3', 'The SEC'), field('Contact address for the SEC', h('input', { type: 'email', placeholder: v.contact ? 'Set. Type a new one to change it.' : 'you@example.com', onchange: act((e) => save({ contact: e.currentTarget.value }, 'Saved.')) }), 'The SEC asks automated readers for one. It is sent only to the SEC and never shown again, not even here.'),
    c ? [h('h3', 'This company'), tick(c.open, `Show ${c.name} on the visitors’ page`, (open) => ask('open', { cik: c.cik, open }).then(() => refresh(false)).then(() => tell(open ? 'Visitors can see it.' : 'Hidden from visitors.'))), h('p', h('button', { type: 'button', onclick: act(async () => { if (!confirm(`Take ${c.name} off the wall? Its examinations stay on the Sprite.`)) return; await ask('take', { cik: c.cik }); S.cik = null; await refresh(true); }) }, 'Take it off the wall'))] : null));
}

// ---------- the side: Ottoline herself
function side() {
  const c = here(), own = S.studio.owner, job = S.studio.job, look = h('form.look', { onsubmit: async (e) => { e.preventDefault(); const f = e.currentTarget, q = f.q.value.trim(); if (!q) return; f.b.disabled = true; try { if (own) { const x = await ask('hang', { ticker: q }); S.cik = x.cik; S.look = null; } else { S.look = await ask(`easel?ticker=${encodeURIComponent(q)}`); S.cik = null; } S.id = null; S.finding = null; S.view = 'easel'; await refresh(true); } catch (x) { tell(x.message); } finally { f.b.disabled = false; } } }, h('label', { for: 'q' }, own ? 'Hang another company' : 'Put any US company under the lens'), h('span', h('input#q', { name: 'q', placeholder: 'Ticker or name', autocomplete: 'off', maxlength: 60 }), h('button', { name: 'b' }, 'Look')));
  if (!own) return put($('#side'), h('h2', 'Ottoline'), h('p.role', 'An AI that examines company accounts'), h('p', 'I lead a studio of agents. We read what a company files with the US regulator, look under the surface, and hand you questions worth asking, each with its source.'), S.studio.companies.length ? h('p', S.exam?.report ? 'Move the lens over the figures, then read what we found. The studio tab replays how we got there.' : 'Pick a company I have examined, above.') : null, look, h('small', 'New companies get the lens and the standard tests, which run without AI. My full examinations cost money, so only the owner can start one.'));
  const box = $('#talk'), typed = box?.value ?? '', had = document.activeElement === box, chat = c?.chat ?? [];
  const log = h('div#log', { 'aria-live': 'polite' }, S.exam?.report && c ? h('p', told(S.exam.report.opening)) : c ? h('p', `${c.name} is on the easel. I have not examined it yet, but you can move the lens or ask me something.`) : h('p', 'Name a company and I will put it on the easel.'), (c?.news ?? []).map((n) => h('p.news', 'The night porter: ', h('a', { href: n.url, target: '_blank', rel: 'noreferrer' }, `a new ${n.form}`), ` arrived on ${day(n.filed)}.`)), chat.map((x) => h(`p.${x.who === 'owner' ? 'me' : 'her'}`, told(x.text, x.book))), job?.kind === 'talk' && job.cik === c?.cik ? h('p.doing', job.doing ? `She ${job.doing}…` : 'She is thinking…') : null);
  const t = h('textarea#talk', { rows: 2, maxlength: 2000, placeholder: 'Ask her, or tell her how to work', 'aria-label': 'Message to Ottoline', onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.currentTarget.form.requestSubmit(); } } }); t.value = typed;
  put($('#side'), h('h2', 'Ottoline'), h('p.role', job?.kind === 'examination' ? h('button.link', { type: 'button', onclick: async () => { S.cik = job.cik; S.id = job.id; S.view = 'studio'; await refresh(true); } }, 'Examining now. Watch the studio') : 'Conservator of company accounts'), log, c ? h('form', { onsubmit: async (e) => { e.preventDefault(); const words = t.value.trim(); if (!words) return; t.value = ''; try { await ask('talk', { cik: c.cik, words }); await refresh(false); } catch (x) { t.value = words; tell(x.message); } } }, t, h('button.go', { disabled: !!job }, job ? 'Busy' : 'Send')) : null, look);
  log.scrollTop = log.scrollHeight; if (had) t.focus();
}
function bar() {
  const own = S.studio.owner, tab = (k, t) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(S.view === k), onclick: () => { S.view = k; draw(); } }, t);
  put($('#wall'), S.studio.companies.map((c) => h('button', { type: 'button', 'aria-pressed': String(c.cik === S.cik), onclick: () => { S.cik = c.cik; S.look = null; S.id = null; S.finding = null; S.at = null; refresh(true); } }, c.name.replace(/,? (Inc|Corp|Corporation|Ltd|PLC)\.?$/i, ''), c.news?.length ? h('i', { title: 'New filings' }, c.news.length) : null)), S.look ? h('button', { type: 'button', 'aria-pressed': 'true' }, S.look.company.name) : null);
  put($('#tabs'), tab('easel', 'On the easel'), S.exam?.log?.length || own ? tab('studio', 'In the studio') : null, own ? tab('settings', 'Settings') : null, S.exam?.id && S.studio.exams.filter((e) => e.cik === S.cik).length > 1 ? h('select', { 'aria-label': 'Which examination', onchange: (e) => { S.id = e.target.value; S.finding = null; S.at = null; refresh(true); } }, S.studio.exams.filter((e) => e.cik === S.cik).map((e) => h('option', { value: e.id, selected: e.id === S.exam.id }, `${day(e.started)}${e.status === 'done' ? '' : `, ${e.status}`}`))) : null);
}
const draw = () => { clearInterval(play); play = null; document.body.dataset.view = S.view; document.body.classList.toggle('visitor', !S.studio.owner); bar(); side(); ({ easel, studio, settings })[S.view](); };

async function refresh(all) {
  S.studio = await ask('studio'); if (!S.look) S.cik ??= S.studio.companies[0]?.cik ?? null; const mine = S.studio.exams.filter((e) => e.cik === S.cik);
  if (all) {
    if (S.look) S.exam = S.look; else if (!S.cik) S.exam = null;
    else {
      const id = S.id ?? (mine.find((e) => e.status === 'working') ?? mine.find((e) => e.status === 'done') ?? mine[0])?.id, e = id ? await ask(`exam?id=${id}`) : null; S.id = id ?? null;
      // Until she has examined a company, the canvas and the standard tests stand by themselves.
      S.exam = e?.easel ? e : { ...e, ...(await ask(`easel?cik=${S.cik}`)) };
    }
    S.finding = S.exam?.report?.keep.some((k) => k.finding === S.finding) ? S.finding : (S.exam?.report?.keep[0]?.finding ?? null); draw();
  } else { bar(); side(); if (S.view === 'settings' && !$('#main').contains(document.activeElement)) settings(); }
}
/** While something is running, look again every two seconds. Otherwise leave the Sprite to sleep. */
async function watch() {
  const busy = S.studio?.job;
  if (busy && !document.hidden) try {
    const was = busy.id; await refresh(false); if (S.exam?.status === 'working' && S.exam.id) { const e = await ask(`exam?id=${S.exam.id}&from=${S.exam.log.length}`), log = [...S.exam.log, ...e.log]; S.exam = { ...S.exam, ...e, log, easel: S.exam.easel, tests: S.exam.tests }; if (e.status !== 'working') { S.view = e.status === 'done' ? 'easel' : 'studio'; await refresh(true); } else if (S.view === 'studio' && !play) studio(); } else if (was && !S.studio.job) await refresh(true);
  } catch (e) { tell(e.message); }
  setTimeout(watch, 2000);
}
$('#slip-close').onclick = () => $('#slip').close(); $('#slip').onclick = (e) => { if (e.target === $('#slip')) $('#slip').close(); };
refresh(true).catch((e) => tell(e.message)).then(watch);
