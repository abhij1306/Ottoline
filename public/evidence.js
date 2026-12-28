// What Ottoline lays out: evidence slips, the figures by quarter, payments drawn as dots, and charts. Every figure is a
// reference into the evidence book, and pressing it shows where it came from.
/** What the workspace lends to this file. */
export const hooks = {};
const $ = (s, at = document) => at.querySelector(s);
/** h('p.note', {onclick}, 'text', child): text is always set as text, never as HTML. */
function h(spec, ...rest) {
  const [head, ...cls] = spec.split('.'), [tag, id] = head.split('#'), el = document.createElement(tag || 'div'); if (id) el.id = id; if (cls.length) el.className = cls.join(' ');
  for (const r of rest.flat(3)) { if (r === null || r === undefined || r === false) continue; if (r instanceof Node) el.append(r); else if (typeof r === 'object') for (const [k, v] of Object.entries(r)) { if (k.startsWith('on')) el[k] = v; else if (k === 'style') el.style.cssText = v; else if (v === true) el.setAttribute(k, ''); else if (v !== false && v !== undefined && v !== null) el.setAttribute(k, v); } else el.append(String(r)); }
  return el;
}
const s = (tag, a, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); e.append(...kids.filter((k) => k !== null)); return e; };
const put = (at, ...kids) => { at.replaceChildren(...kids.flat(3).filter((k) => k !== null && k !== undefined && k !== false)); return at; };
/** A Sprite that was asleep can take a moment to answer, so a question that changes nothing is asked again. */
const reach = async (url, init) => {
  for (let i = 1; ; i++) {
    const last = init.method || i > 3; let r = null; try { r = await fetch(url, init); } catch { if (last) throw new Error('Ottoline can’t be reached. Check your connection.'); }
    if (r && (last || ![502, 503, 504].includes(r.status))) return r; await new Promise((go) => setTimeout(go, 600 * i));
  }
};
const ask = async (path, body) => { const r = await reach(`/api/${path}`, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), j = await r.json().catch(() => ({ error: 'I could not reach my own server.' })); if (!r.ok) throw new Error(j.error); return j; };
let timer; const tell = (t) => { const n = $('#notice'); ($('dialog[open]') ?? document.body).append(n); n.textContent = t; n.hidden = false; clearTimeout(timer); timer = setTimeout(() => (n.hidden = true), 6000); };
const act = (fn) => async (ev) => { const b = ev?.currentTarget; if (b instanceof HTMLButtonElement) b.disabled = true; try { await fn(ev); } catch (e) { tell(e.message); } finally { if (b instanceof HTMLButtonElement) b.disabled = false; } };

const month = (d) => new Date(d).toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }), day = (d) => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const num = (x, d = 0) => x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }), sign = (v) => (v < 0 ? '−' : '');
const MARK = { USD: '$', GBP: '£', EUR: '€', INR: '₹' };
/** A value in words, as large as it needs to be. */
function worth(e) {
  if (typeof e.value !== 'number') return e.note ? e.text : `“${e.text}”`; const v = e.value, a = Math.abs(v), u = e.unit;
  if (MARK[u]) return `${sign(v)}${MARK[u]}${a >= 1e9 ? `${num(a / 1e9, a < 1e11 ? 2 : 0)} billion` : a >= 1e6 ? `${num(a / 1e6, a < 1e8 ? 1 : 0)} million` : num(a, a < 100 && a % 1 ? 2 : 0)}`;
  if (u === '%') return `${sign(v)}${num(a, 1)}%`; return `${sign(v)}${num(a, a % 1 ? (a < 1 ? 3 : 1) : 0)}${['amount', 'count', 'pure'].includes(u) ? '' : ` ${u}`}`;
}
const brief = (e) => { const v = e.value, a = Math.abs(v), m = MARK[e.unit]; if (!m && !e.small) return `${sign(v)}${num(a, a % 1 ? 1 : 0)}${e.unit === '%' ? '%' : ''}`; return `${sign(v)}${m ?? ''}${a >= 1e9 ? `${num(a / 1e9, 1)}bn` : a >= 1e6 ? `${num(a / 1e6, a < 1e7 && a % 1e6 ? 1 : 0)}m` : a >= 1e4 ? `${num(a / 1e3)}k` : num(a)}`; };

const S = { studio: null, cik: null, exam: null, id: null, settings: false, deep: null, lamp: 0, finding: null, look: null, said: {}, seat: null, more: 0 };
const here = () => S.studio?.companies.find((c) => c.cik === S.cik), book = () => S.exam?.book ?? {};

// ---------- evidence slips
const at = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** One player for the page. It plays only the words that are quoted, and marks each one as it is spoken. */
const player = new Audio(); let playing = null; player.preload = 'none';
const quiet = () => { player.pause(); cancelAnimationFrame(playing?.tick); playing?.end(); playing = null; };
function moment(e) {
  const H = e.heard, words = H.words.map(([t]) => h('span', t)), label = () => [h('i', { 'aria-hidden': 'true' }, playing?.b === b ? '■' : '▶'), playing?.b === b ? 'Stop' : 'Hear it'], b = h('button.play', { type: 'button', 'aria-label': `Hear this, at ${at(H.start)} in the recording`, onclick: (ev) => {
    ev.stopPropagation(); const mine = playing?.b === b; quiet(); if (mine) return;
    playing = { b, end: () => { put(b, label()); b.removeAttribute('aria-busy'); words.forEach((w) => (w.className = '')); } }; b.setAttribute('aria-busy', 'true'); put(b, label()); if (player.src !== new URL(H.src, location.href).href) player.src = H.src;
    const step = () => { if (playing?.b !== b) return; const t = player.currentTime; if (!player.paused && t >= H.start - 0.5) b.removeAttribute('aria-busy'); words.forEach((w, i) => (w.className = t >= H.words[i][1] - 0.05 ? 'said' : '')); if (t > H.end + 0.35 || player.ended || !b.isConnected) return quiet(); playing.tick = requestAnimationFrame(step); };
    player.currentTime = Math.max(0, H.start - 0.25); player.play().then(step).catch((x) => { if (x.name === 'AbortError') return; quiet(); tell('The recording did not play here. You can open it on the company’s page.'); });
  } }); playing ??= null; put(b, label()); return { button: b, words: h('q', words.map((w, i) => [i ? ' ' : '', w])) };
}
const chip = (id, from) => (from ?? book())[id]?.heard ? h('button.ref.ear', { type: 'button', title: 'Hear it', 'aria-label': 'Hear these words', onclick: () => { slip(id, from); $('#slip-body .play')?.click(); } }, '▶') : h('button.ref', { type: 'button', title: from?.[id]?.label ?? 'Where this came from', 'aria-label': 'Where this came from', onclick: () => slip(id, from) }, 'i');
/** Text with its references turned into buttons. */
/** A long list waits behind its count. */
const more = (items, what) => (items.length ? h('details', h('summary', `${items.length} ${what}`), h('ul', items.map((x) => h('li', typeof x === 'string' ? told(x) : x)))) : null);
/** Older logs hold the names the agents had before. */
const NAMES = { 'the plumb line': 'the sums checker', 'raking light': 'the sudden-change finder', 'the scales': 'the cash checker', 'the sister piece': 'the rival comparer', provenance: 'the relationship checker', ultraviolet: 'the wording checker', 'the sitter': 'the earnings-call listener', 'the ledger clerk': 'the payments checker', 'the paymaster': 'the supplier checker', 'the archivist': 'the contracts and rules checker', 'the devil’s advocate': 'the explanation finder', 'the defence': 'the explanation finder', 'hangs the condition report': 'finishes the report', 'writes the condition report': 'writes the report' };
/** Saved work keeps the words it was written in. The page shows plainer ones. */
const PLAINER = [[/\b(t)he (?:defence|devil’s advocate)\b/gi, '$1he explanation finder'], [/\binnocent\b/g, 'normal'], [/^rests the case for the company$/, 'finishes its explanations'], [/^rest case: /, ''], [/^runs the ledger tests$/, 'runs the payment checks'], [/^puts (.+) on the easel$/, 'opens $1'], [/^picks out entries for /, 'looks up payments for '], [/^picks out entries$/, 'looks through the payments'], [/^adds up entries/, 'adds up payments'], [/^notes /, 'copies out: '], [/\b(?:Value of )?flagged entry B\d+/g, 'the size of one odd payment']], plainer = (t) => PLAINER.reduce((s, [a, b]) => s.replace(a, b), String(t ?? ''));
const today = (t) => plainer(t.replace(/^(sends out |sends |asks |hangs |writes |the |raking|provenance|ultraviolet)[^.|]{0,60}/i, (m) => m.replace(new RegExp(Object.keys(NAMES).join('|'), 'gi'), (x) => { const y = NAMES[x.toLowerCase()]; return /^[A-Z]/.test(x) ? y.replace(/^the /, '').replace(/^./, (c) => c.toUpperCase()) : y; })));
const bare = (t) => plainer(t).replace(/\s?\[[FSQB]\d+(?:\s*,\s*[FSQB]\d+)*\]/g, '');
/** Words of accounting, for whoever has not met them. Shown under any text that uses them. */
const WORDS = [['gross margin', /gross margin|\bmargins?\b/i, 'What is left of each dollar of sales after paying for the goods themselves, as a percent.'], ['gross profit', /gross profit/i, 'Sales minus what the goods cost to make or buy.'], ['deferred revenue', /deferred revenue|paid ahead/i, 'Money customers have paid or been billed before they get the goods.'], ['receivables', /receivables?\b|owed by customers|customer bills/i, 'Money customers still owe.'], ['inventory', /\binventor(?:y|ies)\b/i, 'Goods and parts the company holds and has not sold yet.'], ['write-down', /write-?downs?|written down|inventory reserves?/i, 'Lowering the value of stock that has become worth less. It cuts profit.'], ['cash from operations', /operations used|cash from operations|operating cash/i, 'The cash the everyday business brought in or used up. Profit can be high while this is low.'], ['purchase commitments', /purchase commitments|promised to suppliers/i, 'Orders to suppliers that the company cannot cancel.'], ['cost of sales', /cost of sales/i, 'What the goods that were sold cost to make or buy.'], ['net income', /\bnet (?:income|loss|profit)\b/i, 'Profit after every cost and tax. A loss if it is below zero.'], ['EBITDA', /\bEBITDA\b/, 'Profit before interest, tax and the wear of equipment. Companies often adjust it in their own way.'], ['GAAP', /\b(?:non-)?GAAP\b/, 'The official US accounting rules. Non-GAAP figures are the company’s own version.'], ['equity', /\bequity\b/i, 'What would belong to the owners after every debt was paid.'], ['guidance', /\bguide[ds]?\b|guidance (?:was|of)|guided/i, 'The company’s own forecast.'], ['10-K and 10-Q', /10-[KQ]/, 'The yearly and the quarterly report every US-listed company files with the regulator.'], ['8-K', /8-K/, 'A short notice a US-listed company files when something important happens.'], ['covenant', /covenants?/i, 'A condition a lender sets, such as a limit on debt.'], ['convertible', /convertible/i, 'Something that can turn into ordinary shares later.']];
/** A small note beside a word. It opens on a press, a key or a hover, and closes with Escape or a press elsewhere. */
const hint = (at, text) => { const t = $('#tip'); t.textContent = text; t.showPopover(); const a = at.getBoundingClientRect(), b = t.getBoundingClientRect(); t.style.left = `${Math.max(8, Math.min(innerWidth - b.width - 8, a.left + a.width / 2 - b.width / 2))}px`; t.style.top = `${a.bottom + 8 + b.height > innerHeight ? Math.max(8, a.top - b.height - 8) : a.bottom + 8}px`; };
const hides = () => $('#tip').hidePopover(), noted = (label, text, cls) => h(`button.${cls}`, { type: 'button', 'aria-label': cls === 'q' ? `Help: ${text}` : `${label}: ${text}`, onclick: (e) => { e.preventDefault(); e.stopPropagation(); hint(e.currentTarget, text); }, onpointerenter: (e) => e.pointerType === 'mouse' && hint(e.currentTarget, text), onpointerleave: (e) => e.pointerType === 'mouse' && hides(), onfocus: (e) => e.currentTarget.matches(':focus-visible') && hint(e.currentTarget, text), onblur: hides }, label);
const q = (text) => noted('?', text, 'q');
/** Explains each word of accounting where it first appears. */
const termed = (text, seen = new Set()) => { let best; for (const [t, re, d] of WORDS) { if (seen.has(t)) continue; const m = re.exec(text); if (m && (!best || m.index < best.i)) best = { i: m.index, m: m[0], t, d }; } if (!best) return text; seen.add(best.t); return [text.slice(0, best.i), noted(best.m, best.d, 'term'), termed(text.slice(best.i + best.m.length), seen)]; };
const told = (text, from, seen) => plainer(text).replace(/ (?=\[[FSQB]\d)/g, '\u00a0').split(/(\[[FSQB]\d+(?:\s*,\s*[FSQB]\d+)*\])/).map((p) => (/^\[[FSQB]\d/.test(p) ? p.slice(1, -1).split(/\s*,\s*/).map((id) => chip(id, from)) : seen ? termed(p, seen) : p));
const paras = (text, seen = new Set()) => String(text ?? '').split(/\n+/).filter(Boolean).map((p) => h('p', told(p, undefined, seen)));
function slip(id, from) {
  const B = from ?? book(), d = $('#slip'); let depth = 0;
  const tree = (id) => {
    const e = B[id]; if (!e) return h('p.gone', `${id} is not on show here.`); const filings = (e.from ?? []).filter((x) => typeof x === 'object'), parts = (e.from ?? []).filter((x) => typeof x === 'string');
    return h('div.leaf', h('p.what', h('b', id), ' ', e.label), ...(e.heard ? ((m) => [h('p.worth', m.words), h('p', m.button)])(moment(e)) : [typeof e.value !== 'number' && (e.before || e.after) ? null : h('p.worth', worth(e))]), e.before || e.after ? h('blockquote.near', e.before ? `… ${e.before} ` : '', h('mark', e.text), e.after ? ` ${e.after} …` : '') : e.text && typeof e.value === 'number' ? h('blockquote', e.text) : null,
      h('p.how', id[0] === 'S' ? ['Worked out by code: ', h('code', e.how)] : filings.length > 1 ? [`Not printed anywhere. ${e.how[0].toUpperCase()}${e.how.slice(1)}.`] : id[0] === 'Q' && !e.note ? `Exact words, ${e.how}` : `${e.how[0].toUpperCase()}${e.how.slice(1)}`, e.cell ? `, cell ${e.cell.split('!').at(-1)}` : ''),
      filings.length ? h('ul.from', filings.map((f) => h('li', h('a', { href: f.url, target: '_blank', rel: 'noreferrer' }, `${f.form} filed ${day(f.filed)}`), h('small', `${f.start ? `${day(f.start)} to ` : ''}${day(f.end)} · ${f.concept}`)))) : null,
      e.url ? h('p', h('a', { href: e.url, target: '_blank', rel: 'noreferrer' }, id[0] === 'B' ? 'Open the file in Box' : e.note ? 'Open the filing' : e.heard || /^silent/.test(e.key ?? '') ? 'Open the company’s page with the recording' : e.outside ? 'Open the page at these words' : 'Open the filing at these words')) : null,
      parts.length && depth++ < 14 ? h('div.under-it', h('small', 'Built from'), parts.map(tree)) : null);
  };
  put($('#slip-body'), tree(id)); if (!d.open) d.showModal(); d.scrollTop = 0;
}

// ---------- the numbers, read two ways
const GROUPS = [['Quarter by quarter', ['sales', 'cost_of_sales', 'gross_profit', 'gross_margin', 'operating_income', 'net_income']], ['Cash flow, printed as the year so far', ['inventory_write_down', 'paid_ahead_change', 'cash_from_operations', 'capital_spending', 'buybacks']], ['On the last day', ['cash', 'receivables', 'inventory', 'finished_goods', 'payables', 'deferred_revenue', 'debt', 'equity', 'contracted_sales', 'purchase_commitments']]];
const LAMPS = [
  ['Each quarter alone', 'Each quarter alone', 'Companies print some figures as “the year so far”, and never print their last quarter by itself. On the right is what each quarter was alone. Outlined figures appear nowhere in the company’s own reports. Ottoline worked them out.'],
  ['Change since the quarter before', 'Change on the quarter before', 'On the right is how much each figure moved in three months. An outline marks an unusually big move.'],
  ['Share of sales', 'As a part of sales', 'On the right is each figure as a percent of that quarter’s sales. It shows whether something grew just because the company grew.']];
const cellOf = (ids) => { const set = new Set(), walk = (id) => { if (set.has(id)) return; set.add(id); for (const f of book()[id]?.from ?? []) if (typeof f === 'string') walk(f); }; ids.forEach(walk); return set; };
/** `again` draws it once more after a choice. */
function canvas(again) {
  if (S.exam?.company?.own) return dabs(again); const E = S.exam?.easel; if (!E) return h('p.quiet', 'There are no figures here yet.'); const B = book(), by = Object.fromEntries(E.lines.map((l) => [l.key, l])), sales = by.sales?.quarter ?? [], odd = new Set((S.exam.tests ?? []).filter((t) => t.result === 'stands out').flatMap((t) => t.figures ?? []));
  const kept = S.exam.report?.keep.map((k) => S.exam.findings[k.finding]) ?? [], pins = new Map(); kept.forEach((f, i) => { for (const id of cellOf([f.amount])) if (!pins.has(id)) pins.set(id, [i + 1, f.id]); });
  const val = (id) => B[id]?.value, mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? 0, small = Math.max(0, ...[...sales, ...(by.total_assets?.quarter ?? [])].map((id) => Math.abs(val(id) ?? 0))) < 2e8, unit = small ? 1e3 : 1e6, units = small ? 'thousands' : 'millions';
  const paint = (lamp) => h('table', h('thead', h('tr', h('th', lamp < 0 || !lamp ? `US$ ${units}` : LAMPS[lamp][1]), E.ends.map((e) => h('th', month(e))))), GROUPS.map(([name, keys]) => {
    const rows = keys.filter((k) => by[k]); if (!rows.length) return null;
    return h('tbody', h('tr.sec', h('th', { colspan: E.ends.length + 1 }, name)), rows.map((k) => {
      const l = by[k], pc = k === 'gross_margin', ch = l.quarter.map((id, i) => (i && id && l.quarter[i - 1] && val(l.quarter[i - 1]) ? (pc ? val(id) - val(l.quarter[i - 1]) : ((val(id) - val(l.quarter[i - 1])) / Math.abs(val(l.quarter[i - 1]))) * 100) : null)), usual = mid(ch.filter((x) => x !== null).map(Math.abs));
      return h('tr', { 'data-k': k }, h('th', { scope: 'row' }, lamp < 0 ? termed(l.label) : l.label), E.ends.map((_, i) => {
        const q = l.quarter[i], p = l.printed[i]; let t = '–', hot = false, under = '';
        if (lamp < 0) { if (p) { t = pc ? `${num(val(p), 1)}%` : `${sign(val(p))}${num(Math.abs(val(p)) / unit)}`; const m = B[p].months; if (m > 3) under = `${m} mo`; const pin = pins.get(q) ?? pins.get(p); return h('td', { 'data-id': p }, pin ? h('button.pin', { type: 'button', 'aria-label': `Finding ${pin[0]}`, onclick: (e) => { e.stopPropagation(); hooks.choose(pin[1]); } }, pin[0]) : null, t, under ? h('sup', under) : null); } }
        else if (lamp === 0) { if (q) { t = pc ? `${num(val(q), 1)}%` : `${sign(val(q))}${num(Math.abs(val(q)) / unit)}`; hot = q !== p; } }
        else if (lamp === 1) { if (ch[i] !== null) { t = `${ch[i] > 0 ? '+' : sign(ch[i])}${Math.abs(ch[i]) >= 1000 ? 'over 1,000' : num(Math.abs(ch[i]), pc ? 1 : 0)}${pc ? ' pts' : '%'}`; hot = Math.abs(ch[i]) > (pc ? 3 : 40) && Math.abs(ch[i]) >= usual; } }
        else if (q && !pc && sales[i] && val(sales[i])) { const x = (val(q) / val(sales[i])) * 100; t = `${sign(x)}${num(Math.abs(x), Math.abs(x) < 10 ? 1 : 0)}%`; hot = odd.has(q); } else if (pc && q) t = `${num(val(q), 1)}%`;
        return h(`td${hot ? '.hot' : ''}${odd.has(q) && lamp === 0 ? '.odd' : ''}`, t);
      }));
    }));
  }));
  const edge = line(), under = h('div.under', { 'aria-hidden': 'true' }, paint(S.lamp)), face = h('div.top', paint(-1)), cv = h('div.cv', { style: `--x:${S.at ?? 50}%` }, face, under, edge), scroll = h('div.scroll', cv), set = curtain(cv, edge);
  // A press opens the source of the figure that is showing: the printed one, or the one worked out.
  cv.onclick = (e) => { const i = [...document.elementsFromPoint(e.clientX, e.clientY)].find((x) => x.matches?.('.top td')); if (!i) return; const l = by[i.parentNode.dataset.k], n = i.cellIndex - 1, b = cv.getBoundingClientRect(), right = e.clientX - b.left > (b.width * (S.at ?? 50)) / 100, id = right ? l.quarter[n] : l.printed[n]; if (id) slip(id); };
  // Left alone, the line waits just before the figure most worth uncovering.
  S.aim = (ids) => { const want = new Set(ids ? cellOf(ids) : []); let best = -1, most = -1; for (const l of E.lines) if (GROUPS.some(([, g]) => g.includes(l.key))) l.quarter.forEach((q, i) => { if (!q) return; const p = l.printed[i], w = (want.has(q) ? 20 : 0) + (p && q !== p ? 5 : 0) + (odd.has(q) ? 3 : 0) + i / 10; if (w > most) { most = w; best = i; } }); const td = best < 0 ? null : $('.top thead tr', cv).cells[best + 1]; if (!td) return; const b = cv.getBoundingClientRect(), a = td.getBoundingClientRect(); set(((a.left - b.left) / b.width) * 100); scroll.scrollLeft = a.left - b.left - scroll.clientWidth / 2; };
  return [facing('As printed', `What the company published, in ${units} of dollars`, LAMPS[S.lamp][0], ['Worked out by Ottoline. Drag the line. ', q(LAMPS[S.lamp][2])]), h('div.lamps', { role: 'group', 'aria-label': 'What the right side shows' }, LAMPS.map((l, i) => h('button', { type: 'button', 'aria-pressed': String(S.lamp === i), onclick: () => { S.lamp = i; again(); } }, l[0]))), scroll, h('p.cap', 'Press any figure to see where it came from.')];
}

// ---------- the owner's own books: every entry is a dab of paint
const TESTS = { 'Same day, same sum, new number': 'Possible repeats', 'Entered twice': 'Same invoice twice', 'One invoice, written two ways': 'Invoice written two ways', 'Round sums': 'Round amounts', 'A few carry the total': 'The biggest few', 'Just under the limit': 'Just under a limit', 'Weekend entries': 'Weekend payments', 'The last days of the period': 'Last days of the period', 'First digits': 'Digit pattern', 'The total adds up': 'Total adds up', 'Repainted figures': 'Figures changed later', 'Just beating forecasts': 'Just beating forecasts' };
function dabs(again) {
  const L = S.exam.ledger, papers = S.exam.papers ?? [], c = here(), own = S.studio.owner;
  const folder = own && c ? h('p.start', hooks.boxDoor('Open the files in Box'), h('button', { type: 'button', onclick: act(async () => { S.id = null; await hooks.refresh(true); tell('Checked the folder.'); }) }, 'Check the folder for new files')) : null;
  if (!L) return h('section.read', h('p.what', papers.length ? `In the case folder: ${papers.map((p) => p.name).join(', ')}. None of it is a list of entries, so there is nothing to draw here, but Ottoline can still read it.` : S.exam.empty ?? 'The folder is empty. Put payments, invoices or contracts in it, as spreadsheets, PDFs or text.'), folder);
  const lamps = S.exam.tests.filter((t) => t.result === 'stands out' && t.rows?.length), lamp = lamps[S.lamp] ?? lamps[0], hot = new Set(lamp?.rows ?? []), W = 940, H = 540, dated = L.entries.filter((x) => x.d), size = L.entries.map((x) => Math.abs(x.a)), lo = Math.log10(Math.max(1, size.reduce((a, b) => Math.min(a, b), Infinity))), hi = Math.log10(size.reduce((a, b) => Math.max(a, b), 1)), d0 = Date.parse(dated.reduce((a, x) => (x.d < a ? x.d : a), dated[0]?.d ?? '2000-01-01')), d1 = Date.parse(dated.reduce((a, x) => (x.d > a ? x.d : a), dated[0]?.d ?? '2000-01-02')), step = (W - 130) / ((d1 - d0) / 864e5 + 1);
  const spread = (n) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); }, x = (e) => (e.d ? 76 + ((Date.parse(e.d) - d0) / 864e5 + 0.15 + spread(e.n + e.f * 977) * 0.7) * step : W - 30 + spread(e.n) * 20), y = (v) => H - 34 - ((Math.log10(Math.max(1, Math.abs(v))) - lo) / (hi - lo || 1)) * (H - 74), r = (v) => 3 + ((Math.log10(Math.max(1, Math.abs(v))) - lo) / (hi - lo || 1)) * 9;
  const at = L.entries.map((e) => [x(e), y(e.a), e]), money = (v) => worth({ value: v, unit: L.unit });
  const paint = (lit) => { const g = s('svg', { viewBox: `0 0 ${W} ${H}`, class: lit ? 'dabs lit' : 'dabs', 'aria-hidden': 'true' }); for (let p = Math.ceil(lo); p <= hi; p++) g.append(s('line', { x1: 70, x2: W, y1: y(10 ** p), y2: y(10 ** p), class: 'axis' }), s('text', { x: 64, y: y(10 ** p) + 4, 'text-anchor': 'end' }, brief({ value: 10 ** p, unit: L.unit, small: true })));
    for (let m = new Date(d0), i = 0; dated.length && i < 40 && +m <= d1; i++) { const t = Math.max(d0, +m); g.append(s('text', { x: 76 + ((t - d0) / 864e5) * step, y: H - 8 }, new Date(t).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }))); m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1)); }
    for (const [cx, cy, e] of at) if (!lit || !hot.has(e.k)) g.append(s('circle', { cx, cy, r: r(e.a), class: e.a < 0 ? 'back' : '' })); if (lit) for (const [cx, cy, e] of at) if (hot.has(e.k)) g.append(s('circle', { cx, cy, r: r(e.a) + 2, class: 'hot' })); return g; };
  const edge = line(), cv = h('div.cv', { style: `--x:${S.at ?? 50}%` }, h('div.top', paint(false)), h('div.under', paint(true)), edge), set = curtain(cv, edge);
  const near = (ev) => { const b = cv.getBoundingClientRect(), px = ((ev.clientX - b.left) / b.width) * W, py = ((ev.clientY - b.top) / b.height) * H; let best, d = 26 ** 2; for (const [cx, cy, e] of at) { const q = (cx - px) ** 2 + (cy - py) ** 2 - (hot.has(e.k) ? 60 : 0); if (q < d) { d = q; best = e; } } return best; };
  cv.onclick = (ev) => { const e = near(ev); if (e) entry(e); };
  // The line waits just before the largest payment a check picked out.
  S.aim = () => { if (S.at !== null || !hot.size) return; const big = at.filter(([, , e]) => hot.has(e.k)).sort((a, b) => Math.abs(b[2].a) - Math.abs(a[2].a))[0]; if (!big) return; set((big[0] / W) * 100 - 9); const w = cv.offsetWidth; cv.parentNode.scrollLeft = (w * S.at) / 100 - cv.parentNode.clientWidth / 2; };
  return [facing(`${num(L.rows)} payments`, `${money(L.total)} in all. Higher is more money, further right is later`, lamp ? (TESTS[lamp.test] ?? lamp.test) : 'Nothing stands out', lamp ? ['What the check picked out. Drag the line. ', q(`${lamp.test === 'Same day, same sum, new number' ? 'Payments to the same party, on the same day, for the same amount. Most have an ordinary reason. ' : `${lamp.asks} `}A hollow dot is money coming back.`)] : ''), lamps.length > 1 ? h('div.lamps', { role: 'group', 'aria-label': 'What the right side shows' }, lamps.map((t, i) => h('button', { type: 'button', 'aria-pressed': String(t === lamp), onclick: () => { S.lamp = i; S.at = null; again(); } }, TESTS[t.test] ?? t.test))) : null,
    h('div.scroll', cv), h('div.cap', h('p', 'Press a dot to read the payment.'), folder)];
}
function entry(e) {
  const L = S.exam.ledger, kin = L.entries.filter((x) => x.k !== e.k && x.w && x.w.toLowerCase() === e.w.toLowerCase()).sort((a, b) => (Math.abs(a.a) === Math.abs(e.a) ? -1 : 0) - (Math.abs(b.a) === Math.abs(e.a) ? -1 : 0) || Math.abs(b.a) - Math.abs(a.a)), money = (v) => worth({ value: v, unit: L.unit }), when = (x) => (x.d ? day(x.d) : 'no date'), marks = S.exam.tests.filter((t) => t.rows?.includes(e.k)), d = $('#slip');
  put($('#slip-body'), h('div.leaf', h('p.what', e.w || 'No name given'), h('p.worth', money(e.a)), h('p.how', `${when(e)}${e.r ? ` · number ${e.r}` : ''}`), e.t ? h('p', e.t.length < 90 ? e.t : `${e.t.replace(/[\s-]+\S*$/, '')}…`) : null, h('p', S.studio.owner && !S.look ? h('a', { href: `https://app.box.com/file/${L.files[e.f].id}`, target: '_blank', rel: 'noreferrer' }, `${L.files[e.f].name}, row ${e.n}`) : `${L.files[e.f].name}, row ${e.n}`), marks.length ? [h('h4', 'Why it is marked'), h('ul', marks.map((t) => h('li', h('b', `${TESTS[t.test] ?? t.test}. `), t.asks)))] : null, kin.length ? [h('h4', `${num(kin.length)} more to the same party`), h('ul', kin.slice(0, 12).map((x) => h('li', `${money(x.a)}, ${when(x)}${x.r ? `, number ${x.r}` : ''}`, Math.abs(x.a) === Math.abs(e.a) ? h('b', ' (same amount)') : null)))] : null));
  if (!d.open) d.showModal(); d.scrollTop = 0;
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

/** The two readings of the numbers, and the line between them that can be dragged. */
function curtain(cv, line) {
  const set = (x) => { S.at = Math.max(0, Math.min(100, x)); cv.style.setProperty('--x', `${S.at}%`); line.setAttribute('aria-valuenow', Math.round(S.at)); }, go = (px) => { const b = cv.getBoundingClientRect(); set(((px - b.left) / b.width) * 100); };
  line.onpointerdown = (e) => { line.setPointerCapture(e.pointerId); e.preventDefault(); line.focus(); }; line.onpointermove = (e) => { if (line.hasPointerCapture(e.pointerId)) go(e.clientX); }; line.onclick = (e) => e.stopPropagation();
  line.onkeydown = (e) => { const d = { ArrowLeft: -5, ArrowRight: 5, Home: -100, End: 100 }[e.key]; if (d) { e.preventDefault(); set((S.at ?? 50) + d); } }; return set;
}
const line = () => h('div.bar', { tabindex: 0, role: 'slider', 'aria-label': 'Drag to see more of either side', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(S.at ?? 50) });
const facing = (a, as, b, bs) => h('section.top2', h('div.l', h('h2', a), h('p', as)), h('div.r', h('h2', b), h('p', bs)));
export { $, S, act, ask, moment, quiet, book, brief, canvas, chart, chip, curtain, day, entry, h, here, hint, line, month, more, num, paras, put, q, reach, s, sign, slip, tell, termed, TESTS, today, told, bare, worth, MARK };
