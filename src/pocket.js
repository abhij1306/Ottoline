// A visitor's own files. They stand where Box stands for the owner, so her agents read them with the same tools, but they
// live in memory only: nothing is written down, and all of it is gone an hour after it was last used, or at once if asked.
import { randomBytes } from 'node:crypto';
import { readFile } from './box.js';
import { readCsv, textOf } from './sheets.js';
import { guessColumns } from './tests.js';

const HOUR = 36e5, MB = 1e6, MOST = { files: 8, one: 5 * MB, all: 15 * MB, pockets: 40, everyone: 150 * MB };
const KINDS = /\.(xlsx|csv|tsv|pdf|docx|txt|md)$/i, MARKS = [['GBP', /£|\bGBP\b/], ['EUR', /€|\bEUR\b/], ['INR', /₹|\bINR\b|\bRs\.?\b/], ['USD', /\$|\bUSD\b/]];

class Pocket {
  constructor(id) { Object.assign(this, { id, at: Date.now(), files: new Map(), size: 0, unit: 'amount' }); }
  add(name, data) {
    name = String(name).replace(/[/\\\u0000-\u001f]/g, ' ').trim().slice(0, 80) || 'file'; if (!KINDS.test(name)) throw new Error('I can read spreadsheets (.xlsx, .csv), PDFs, Word files (.docx) and text. Save an older .xls or .doc file as one of those.');
    if (!data.length) throw new Error(`${name} is empty.`); if (data.length > MOST.one) throw new Error(`${name} is over 5 MB.`); const old = [...this.files.values()].find((f) => f.name === name); if (!old && this.files.size >= MOST.files) throw new Error('That is eight files, which is all I hold at once.'); if (this.size + data.length - (old?.size ?? 0) > MOST.all) throw new Error('Together these files are over 15 MB, which is all I hold at once.');
    const id = old?.id ?? `p${this.files.size + 1}`, meta = { id, name, size: data.length, changed: '' }; let f; try { f = readFile(meta, data); } catch (e) { throw new Error(/^I can read/.test(e.message) ? e.message : `I could not open ${name}. It may be damaged or locked with a password.`); }
    // A list saved as plain text is still a list.
    if (/\.txt$/i.test(name)) { const rows = readCsv(textOf(data)), sheet = { name, rows }; if (guessColumns(sheet)) f = { ...meta, kind: 'sheets', sheets: [sheet] }; }
    if (f.sheets?.some((s) => s.rows.length > 60_000)) throw new Error(`${name} has over 60,000 rows, which is more than I test here.`); if (f.pages && !f.pages.join('').trim()) throw new Error(`I found no words in ${name}. It may be an empty file, or a scan.`); if (f.kind === 'pdf' && !f.pages) throw new Error(`${name} looks like a scan, with no words in it that I can check. Give me one with real text.`);
    this.size += data.length - (old?.size ?? 0); this.files.set(id, f); if (f.sheets && this.unit === 'amount') { const seen = f.sheets.flatMap((s) => s.rows.slice(0, 40)).flat().join(' '); this.unit = MARKS.find(([, re]) => re.test(seen))?.[0] ?? 'amount'; }
    // Where a date could be read both ways, the money tells which country wrote it.
    for (const s of f.sheets ?? []) if (['GBP', 'EUR', 'INR'].includes(this.unit) || s.rows.slice(0, 40).flat().some((v) => /^-?[\d.]+,\d\d$/.test(String(v).trim()))) s.dayFirst = true;
    return f;
  }
  // The two things her tools ask of Box.
  async caseFiles() { return [...this.files.values()].map(({ id, name, size, changed }) => ({ id, name, size, changed })); }
  async open(_, id) { const f = this.files.get(String(id)); if (!f) throw new Error('There is no such file.'); return f; }
}

export class Pockets {
  constructor(now = Date.now) { this.all = new Map(); this.now = now; }
  tidy() { for (const [id, p] of this.all) if (this.now() - p.at > HOUR && !p.busy) this.all.delete(id); }
  /** An address nobody can guess, because whoever has it can read the files. */
  make() { this.tidy(); if (this.all.size >= MOST.pockets || [...this.all.values()].reduce((a, p) => a + p.size, 0) > MOST.everyone) throw new Error('Many people have given me files just now. Try again in an hour.'); const p = new Pocket(randomBytes(18).toString('base64url')); p.at = this.now(); this.all.set(p.id, p); clearTimeout(this.timer); this.timer = setTimeout(() => this.tidy(), HOUR + 1000); this.timer.unref?.(); return p; }
  get(id) { this.tidy(); const p = this.all.get(String(id)); if (!p) throw new Error('I no longer have those files. I keep them for an hour and never save them. Give them to me again.'); p.at = this.now(); return p; }
  forget(id) { return this.all.delete(String(id)); }
}
