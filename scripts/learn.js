// One round of learning. It uses no AI by itself and takes about 20 seconds.
// Usage: node scripts/learn.js [--from FILE] [--ideas FILE] [--misses FILE] [--keep FILE] [--final]
//   --from     the method to start from, src/method.json if left out; "none" starts from nothing learned
//   --ideas    checks proposed elsewhere, tried like her own     --misses  writes the practice cases she got wrong, and stops
//   --keep     where to write the method that comes out          --final   opens the last set of cases, for the honest mark
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { adopt, finalMark, learn, prepare, round, total } from '../src/learn.js';
import { START } from '../src/method.js';
import { missesOf } from '../src/propose.js';
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? null : process.argv[i + 1]; }, json = (f) => JSON.parse(readFileSync(f)), NONE = { version: 0, checks: [], weights: {} };
const cases = JSON.parse(gunzipSync(readFileSync(new URL('../known/cases.json.gz', import.meta.url)))), from = arg('from'), was = from === 'none' ? NONE : from ? json(from) : START;
if (arg('misses')) { writeFileSync(arg('misses'), missesOf(prepare(cases, was), (r) => total(r, was.weights))); process.exit(); }
const ideas = arg('ideas') ? json(arg('ideas')) : [], r = learn(cases, was, { more: ideas, say: console.log }), told = round(r, was);
for (const x of r.log) console.log(x.kept ? 'KEPT   ' : 'dropped', x.name, '-', x.why); console.log(JSON.stringify({ before: told.before, after: told.after }));
if (process.argv.includes('--final')) console.log('final', JSON.stringify(finalMark(r, Object.fromEntries(r.start.names.map((n) => [n, 1])))));
if (arg('keep')) writeFileSync(arg('keep'), `${JSON.stringify(adopt(was, r, told), null, 1)}\n`);
