// The opening of a case. Every payment or figure she read goes past, page by page. The ones that do not fit stay where they
// are, and then move into place as the two sides of the finding. Nothing here is made up: each line is a real entry.
import { h } from './evidence.js';

const B = '#1f2fd8', P = '#ffc9d6', N = '#10154f', ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2), mix = (a, b, t) => a + (b - a) * t;
export const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches || document.hidden;
/**
 * @param stage the element that already holds the finished finding
 * @param rows  {id, name, sum}, in the order they were filed
 * @param to    Map of row id to the bar on the page it ends as
 * @param tick  told how many rows have gone by, and how far along she is from 0 to 1
 */
export function sweep(stage, rows, to, tick, done) {
  const box = stage.getBoundingClientRect(), W = box.width, H = box.height, dpr = Math.min(2, devicePixelRatio || 1), cv = h('canvas.sweep', { 'aria-hidden': 'true', width: Math.round(W * dpr), height: Math.round(H * dpr) }), g = cv.getContext('2d'); g.scale(dpr, dpr);
  const small = W < 700, full = Math.max(1, Math.floor(W / 330)) * Math.floor(H / 30), big = rows.length < full * 4, size = small ? 15 : big ? 22 : 16, line = small ? 27 : big ? 42 : 30, pad = small ? 16 : 44, gap = small ? 18 : 40, cols = small ? (W > 480 ? 2 : 1) : Math.max(2, Math.round(W / (big ? 460 : 350))), seen0 = Math.min(H, (document.querySelector('#talkbar')?.getBoundingClientRect().top ?? innerHeight) - box.top), deep = Math.max(4, Math.floor((seen0 - 12) / line)), page = cols * deep, wide = (W - pad * 2 - gap * (cols - 1)) / cols, top = Math.max(4, (seen0 - deep * line) / 2), pages = Math.ceil(rows.length / page), font = (w) => `${w} ${size}px "Familjen Grotesk",sans-serif`;
  const spot = (i) => ({ x: pad + Math.floor((i % page) / deep) * (wide + gap), y: top + (i % page % deep) * line, w: wide, h: line - 3 }), held = [], taken = new Set();
  rows.forEach((r, i) => { if (!to.has(r.id)) return; if (taken.size >= page) taken.clear(); let j = i % page; while (taken.has(j)) j = (j + 1) % page; taken.add(j); held.push({ ...r, i, ...spot(j), el: to.get(r.id) }); });
  const read = Math.min(3000, Math.max(1700, pages * 280)), HOLD = 700, FLY = 850; let start = 0, frame, over = false;
  const cell = (r, s, on) => { if (on) { g.fillStyle = B; g.fillRect(s.x - 8, s.y, s.w + 16, s.h); } g.fillStyle = on ? '#fff' : N; g.font = font(600); const m = g.measureText(r.sum).width, y = s.y + s.h / 2 + 1; g.textAlign = 'right'; g.fillText(r.sum, s.x + s.w, y); g.font = font(400); g.textAlign = 'left'; g.globalAlpha *= on ? 1 : 0.72; let n = r.name; const room = s.w - m - 14; if (g.measureText(n).width > room) { while (n.length > 3 && g.measureText(`${n}…`).width > room) n = n.slice(0, -2); n = `${n.trim()}…`; } g.fillText(n, s.x, y); if (!on) g.globalAlpha /= 0.72; };
  const end = () => { if (over) return; over = true; cancelAnimationFrame(frame); tick(rows.length, 1); stage.classList.remove('sweeping'); cv.classList.add('gone'); setTimeout(() => cv.remove(), 380); done(); };
  const draw = (now) => {
    if (!cv.isConnected) { over = true; return; } start ||= now; const t = now - start, k = Math.min(1, t / read), at = Math.min(pages - 1, Math.floor(k * pages)), first = at * page, seen = Math.min(rows.length, Math.round(k * rows.length)); tick(seen, k);
    g.globalAlpha = 1; g.textBaseline = 'middle'; g.clearRect(0, 0, W, H); const f = ease(Math.min(1, Math.max(0, t - read - HOLD) / FLY)), fade = 1 - Math.min(1, Math.max(0, t - read) / HOLD) * 0.8; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.globalAlpha = fade * (1 - f); const covered = new Set(held.filter((x) => first + page > x.i).map((x) => `${x.x}|${x.y}`)); for (let i = first; i < Math.min(rows.length, first + page) && fade * (1 - f) > 0.01; i++) { const s = spot(i); if (!covered.has(`${s.x}|${s.y}`)) cell(rows[i], s, false); }
    g.globalAlpha = 1; if (f) { g.fillStyle = B; g.fillRect(0, 0, (W / 2) * f, H); g.fillStyle = P; g.fillRect(W - (W / 2) * f, 0, (W / 2) * f, H); }
    for (const x of held) if (x.i < seen) { if (!f) { cell(x, x, true); continue; } const r = x.el.getBoundingClientRect(), o = stage.getBoundingClientRect(), left = r.right - o.left <= W / 2 + 2; g.fillStyle = f < 0.55 ? B : left ? P : B; g.fillRect(mix(x.x - 8, r.left - o.left, f), mix(x.y, r.top - o.top, f), mix(x.w + 16, r.width, f), mix(x.h, r.height, f)); }
    if (t > read + HOLD + FLY) end(); else frame = requestAnimationFrame(draw);
  };
  stage.append(cv); stage.classList.add('sweeping'); cv.onclick = end; frame = requestAnimationFrame(draw); return end;
}
