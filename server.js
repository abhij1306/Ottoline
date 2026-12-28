// Two doors. The owner's door does everything and stays private on Fly.io. The visitors' door only shows what the owner opened.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { Studio } from './src/studio.js';

const studio = new Studio(), OWNER = +(process.env.OWNER_PORT || 3000), VISITOR = +(process.env.PORT || 8080);
const FILES = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/evidence.js': ['evidence.js', 'text/javascript'], '/sweep.js': ['sweep.js', 'text/javascript'], '/case.js': ['case.js', 'text/javascript'], '/plain.js': ['plain.js', 'text/javascript'], '/learned.js': ['learned.js', 'text/javascript'], '/memory.js': ['memory.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'], '/card.png': ['card.png', 'image/png'], '/FamiljenGrotesk.woff2': ['FamiljenGrotesk.woff2', 'font/woff2'] };
const HEADERS = { 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' https:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'", 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
const PRIVATE_WORK = ['ledger', 'paymaster', 'archivist'];
const squeeze = promisify(gzip);
/** Answers are packed small, and a page that already holds the same answer is told so. */
async function send(res, code, body, type = 'application/json') {
  let out = Buffer.from(type === 'application/json' ? JSON.stringify(body) : body); const { ['accept-encoding']: takes = '', ['if-none-match']: holds } = res.req.headers, font = /^(?:font|image)/.test(type), tag = `"${createHash('sha1').update(out).digest('base64url')}"`, head = { ...HEADERS, 'content-type': font ? type : `${type}; charset=utf-8`, 'cache-control': font ? 'max-age=604800' : 'no-cache, private', etag: tag, vary: 'accept-encoding' };
  if (code === 200 && holds === tag) { res.writeHead(304, head); return res.end(); }
  if (out.length > 1200 && !font && /gzip/.test(takes)) { out = await squeeze(out); head['content-encoding'] = 'gzip'; } res.writeHead(code, { ...head, 'content-length': out.length }); res.end(out);
}
const bodyOf = async (req) => { let s = ''; for await (const c of req) if ((s += c).length > 100_000) throw new Error('That is too long.'); return JSON.parse(s || '{}'); };

const DO = {
  look: ({ words }) => studio.sec.lookUp(words), hang: ({ ticker }) => studio.hang(String(ticker)), hangown: ({ name, unit }) => studio.hangOwn(name, unit), drawer: ({ cik }) => studio.drawer(cik), take: ({ cik }) => studio.take(cik), examine: ({ cik, focus, id }) => studio.examine(cik, focus, id), stop: () => studio.stop(), learn: ({ ideas }) => studio.learn(ideas === true), unlearn: () => studio.unlearn(), talk: ({ cik, words }) => studio.talk(cik, words),
  rule: ({ id, finding, ruling, why }) => studio.rule(id, finding, ruling, why), save: (v) => studio.save(v), refile: ({ id }) => studio.refile(id), listen: ({ cik, words, url, file }) => studio.hear(cik, { words, url, file }), explain: ({ id }) => studio.explain(id), open: ({ cik, open }) => studio.show(cik, open), porter: ({ daily }) => studio.porter(daily === true), schedule: (v) => studio.schedule(v),
};
let drops = { hour: 0, n: 0 };
/** Reads a file sent as the body of a request. */
const fileOf = async (req, most) => { const parts = []; let n = 0; for await (const c of req) { if ((n += c.length) > most * 1e6) throw new Error(`That file is over ${most} MB.`); parts.push(c); } return Buffer.concat(parts); };
async function drop(req, q) {
  const hour = Math.floor(Date.now() / 36e5); if (drops.hour !== hour) drops = { hour, n: 0 }; if (++drops.n > 120) throw new Error('Many people are dropping files just now. Try again in an hour.');
  return studio.pocket(q.get('box'), q.get('name') || 'list.csv', await fileOf(req, 5));
}
/** Where a visitor comes from, as Fly.io's own proxy reports it. */
const from = (req) => String(req.headers['fly-client-ip'] ?? '').slice(0, 60) || String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim().slice(0, 60);
const door = (owner) => createServer(async (req, res) => {
  try {
    const { pathname, searchParams: q } = new URL(req.url, 'http://x');
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (FILES[pathname]) { const [f, type] = FILES[pathname]; const file = await readFile(new URL(`./public/${f}`, import.meta.url)), host = /^[\w.-]+(?::\d+)?$/.exec(req.headers.host ?? '')?.[0] ?? 'localhost'; return send(res, 200, pathname === '/' ? String(file).replaceAll('SITE/', `${/^(?:localhost|127\.)/.test(host) ? 'http' : 'https'}://${host}/`) : file, type); }
      if (pathname === '/api/studio') return send(res, 200, await studio.view(owner));
      if (pathname === '/api/exam') { let e = studio.exam(q.get('id')); if (!owner && !studio.onShow(e.id)) return send(res, 404, { error: 'That is not on show.' }); if (!owner) e = studio.open(e);
        const { book, log = [], ...rest } = e, from = Math.max(0, +q.get('from') || 0); if (owner) return send(res, 200, { ...rest, book, log: log.slice(from), logged: log.length });
        // Visitors see the examination, but not the owner's rulings, Box files or costs.
        const { rulings, filed, box_problem, spent, focus, settings, notes, ...open } = rest; return send(res, 200, { ...open, ...(rest.company.own ? { book: Object.fromEntries(Object.entries(book).map(([k, { url, ...v }]) => [k, v])), log: log.filter((l) => l.kind !== 'hears') } : { book: Object.fromEntries(Object.entries(book).filter(([k]) => k[0] !== 'B')), log: log.filter((l) => !PRIVATE_WORK.includes(l.who) && l.kind !== 'hears') }), logged: log.length }); }
      if (pathname === '/api/easel') return send(res, 200, await studio.easel(q.get('cik') ?? q.get('ticker'), owner, from(req)));
      if (pathname === '/api/beside') return send(res, 200, await studio.beside(q.get('cik'), q.get('rival') ?? '', owner, from(req)));
      if (pathname === '/api/plain') return send(res, 200, await studio.plain(q.get('cik'), q.get('ask'), owner, from(req)));
      if (pathname === '/api/since') return send(res, 200, await studio.since((q.get('of') ?? '').slice(0, 200).split(',')));
      if (pathname === '/api/learned') return send(res, 200, studio.learned(owner));
      if (pathname === '/api/said') return send(res, 200, studio.said(q.get('cik'), q.get('about') ?? '', owner));
      if (pathname === '/api/rivals') return send(res, 200, await studio.rivals(q.get('cik')));
      if (pathname === '/api/find') return send(res, 200, (await studio.sec.lookUp((q.get('words') ?? '').slice(0, 60))).slice(0, 6));
      if (pathname === '/api/check') { const e = studio.exam(q.get('id')); if (!owner && !studio.onShow(e.id)) return send(res, 404, { error: 'That is not on show.' }); return send(res, 200, studio.check(q.get('id'), q.get('finding'), q.get('text') ?? '')); }
      if (pathname === '/api/sound' && owner) {
        const b = await studio.sound(q.get('id') ?? ''), m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? ''), from = m ? Math.min(+m[1], b.length - 1) : 0, to = m?.[2] ? Math.min(+m[2], b.length - 1) : b.length - 1;
        res.writeHead(m ? 206 : 200, { ...HEADERS, 'content-type': 'audio/mpeg', 'accept-ranges': 'bytes', 'content-length': to - from + 1, ...(m && { 'content-range': `bytes ${from}-${to}/${b.length}` }), 'cache-control': 'private, max-age=600' }); return res.end(b.subarray(from, to + 1)); }
      if (pathname === '/api/case') return send(res, 200, studio.caseOf(q.get('id'), Math.max(0, +q.get('from') || 0)));
      if (pathname === '/api/file') { const f = studio.download({ exam: q.get('exam'), of: q.get('case'), kind: q.get('kind') }, owner), body = Buffer.from(f.data); res.writeHead(200, { ...HEADERS, 'content-type': f.type, 'content-length': body.length, 'cache-control': 'no-store', 'content-disposition': `attachment; filename="${f.name.replace(/[^\w .,-]/g, '')}"; filename*=UTF-8''${encodeURIComponent(f.name)}` }); return res.end(body); }
      if (pathname === '/health') return send(res, 200, { ok: true });
    } else if (req.method === 'POST' && pathname === '/api/drop') { if (!/^application\/octet-stream/.test(req.headers['content-type'] ?? '')) return send(res, 415, { error: 'Send a file.' }); studio.share(from(req), 'drops', 40, 'You have tested 40 files today, which is one visitor’s share.'); return send(res, 200, await drop(req, q));
    } else if (req.method === 'POST' && owner && pathname === '/api/give') {
      if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return send(res, 403, { error: 'That came from another site.' }); if (!/^application\/octet-stream/.test(req.headers['content-type'] ?? '')) return send(res, 415, { error: 'Send a file.' }); return send(res, 200, await studio.give(q.get('cik'), q.get('name') || 'file.txt', await fileOf(req, /\.(?:mp3|m4a|wav)$/i.test(q.get('name') ?? '') ? 45 : 20)));
    } else if (req.method === 'POST' && ['/api/case', '/api/forget'].includes(pathname)) {
      if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return send(res, 403, { error: 'That came from another site.' }); if (!/^application\/json/.test(req.headers['content-type'] ?? '')) return send(res, 415, { error: 'Send JSON.' });
      const { cik, box, sample, again } = await bodyOf(req); return send(res, 200, pathname === '/api/forget' ? studio.forget(String(box ?? '')) : await studio.investigate({ cik, box, sample: sample === true, again: again === true }, from(req), owner));
    } else if (req.method === 'POST' && pathname === '/api/ask') {
      if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return send(res, 403, { error: 'That came from another site.' }); if (!/^application\/json/.test(req.headers['content-type'] ?? '')) return send(res, 415, { error: 'Send JSON.' });
      const { id, cik, words, chat, why, box } = await bodyOf(req); if (!/ndjson/.test(req.headers.accept ?? '')) return send(res, 200, await studio.guest(id, words, chat, from(req), cik, { box, why }));
      // Her steps are sent as she takes them, one line of JSON each, and the answer last.
      const line = (x) => { if (!res.headersSent) res.writeHead(200, { ...HEADERS, 'content-type': 'application/x-ndjson', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }); if (!res.destroyed) res.write(`${JSON.stringify(x)}\n`); };
      try { line(await studio.guest(id, words, chat, from(req), cik, { box, why, step: (x) => line({ step: x }) })); } catch (e) { line({ error: e.message }); } return res.end();
    } else if (req.method === 'POST' && owner && DO[pathname.slice(5)] && pathname.startsWith('/api/')) {
      // A page on another site must not be able to press the owner's buttons.
      if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return send(res, 403, { error: 'That came from another site.' }); if (!/^application\/json/.test(req.headers['content-type'] ?? '')) return send(res, 415, { error: 'Send JSON.' });
      return send(res, 200, (await DO[pathname.slice(5)](await bodyOf(req))) ?? { ok: true });
    }
    send(res, 404, { error: 'There is nothing here.' });
  } catch (e) { send(res, 400, { error: e.message.replace(/^The SEC answered (\d+) for .*/, 'The SEC’s website did not give an answer just now ($1). It usually works again within a minute.') }); }
});
door(true).listen(OWNER); door(false).listen(VISITOR); console.log(`Owner on ${OWNER}, visitors on ${VISITOR}`);
