// Ottoline's filing cabinet: one folder in the owner's Box account. She reads the case files put there and files her reports back.
// She opens nothing outside that folder.
import { readPdf } from './pdf.js';
import { amount, readCsv, readDocx, readXlsx, textOf } from './sheets.js';
const HOME = process.env.BOX_FOLDER || 'Ottoline';
const safe = (s) => String(s).replace(/[/\\\u0000-\u001f]/g, ' ').trim().slice(0, 120) || 'Untitled';

/** Files already read, by their id and the time they last changed, so the same one is not fetched and read twice. The oldest go first. */
const READ = new Map(), KEEP = 40, FOLDERS = new Map();
const kept = (key, make) => { let p = READ.get(key); READ.delete(key); if (!p) { p = make(); p.catch(() => READ.delete(key)); } READ.set(key, p); if (READ.size > KEEP) READ.delete(READ.keys().next().value); return p; };

/** The words or the rows of a file, whatever it is. */
export function readFile(file, buf) {
  const kind = file.name.split('.').pop().toLowerCase();
  if (kind === 'xlsx') return { ...file, kind: 'sheets', sheets: readXlsx(buf) }; if (['csv', 'tsv'].includes(kind)) return { ...file, kind: 'sheets', sheets: [{ name: file.name, rows: readCsv(textOf(buf)) }] };
  if (kind === 'pdf') return { ...file, kind: 'pdf', data: buf.toString('base64'), pages: readPdf(buf) }; if (['txt', 'md', 'json', 'htm', 'html'].includes(kind)) return { ...file, kind: 'text', pages: [kind.startsWith('htm') ? textOf(buf).replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<\/(p|div|tr|li|h\d)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&') : textOf(buf)] };
  if (['mp3', 'm4a', 'wav'].includes(kind)) return { ...file, kind: 'sound', data: buf };
  if (kind === 'docx') return { ...file, kind: 'text', pages: [readDocx(buf)] };
  throw new Error(`I can read spreadsheets (.xlsx, .csv), PDFs, Word files and text, but not .${kind} files.`);
}

export class Box {
  constructor({ base, get = fetch }) { Object.assign(this, { base, get }); }
  async ask(path, init = {}) {
    for (let again = 0; ; again++) {
      const res = await this.get(`${this.base}${path}`, { ...init, signal: AbortSignal.timeout(60_000) });
      if (res.ok) return res; const text = (await res.text()).slice(0, 300);
      if ([429, 500, 502, 503].includes(res.status) && (res.status !== 500 || /gateway error/.test(text)) && again < 2) { await new Promise((r) => setTimeout(r, 1500 * (again + 1))); continue; }
      if (res.status === 404) FOLDERS.clear(); throw Object.assign(new Error(`Box answered ${res.status}: ${text}`), { status: res.status });
    }
  }
  async items(folder) {
    const out = []; let r;
    do { r = await (await this.ask(`/2.0/folders/${folder}/items?limit=200&offset=${out.length}&fields=id,type,name,size,modified_at`)).json(); out.push(...r.entries); } while (r.entries.length && out.length < Math.min(r.total_count, 1000));
    return out;
  }
  async folder(parent, name) {
    const key = `${this.base}|${parent}/${name}`; if (this.get === fetch && FOLDERS.has(key)) return FOLDERS.get(key);
    let f = (await this.items(parent)).find((i) => i.type === 'folder' && i.name === name);
    if (!f) f = await (await this.ask('/2.0/folders', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, parent: { id: parent } }) })).json();
    FOLDERS.set(key, f.id); return f.id;
  }
  /** Each company has a folder with two drawers: files for her to read, and reports from her. */
  async drawers(company) { const home = await this.folder('0', HOME), own = await this.folder(home, safe(company)); return { own, cases: await this.folder(own, 'Case files'), reports: await this.folder(own, 'Reports') }; }
  async caseFiles(company) {
    // A folder may have been moved or deleted in Box since it was last found.
    const look = async () => this.items((await this.drawers(company)).cases), all = await look().catch((e) => { if (e.status !== 404) throw e; return look(); }); return all.filter((i) => i.type === 'file').map(({ id, name, size, modified_at }) => ({ id, name, size, changed: modified_at }));
  }
  async open(company, id) {
    // One look at the folder serves every file opened in the next few seconds.
    const now = Date.now(); if (this.seen?.company !== company || now - this.seen.at > 5000) this.seen = { company, at: now, list: this.caseFiles(company) }; const file = (await this.seen.list).find((f) => f.id === String(id)); if (!file) throw new Error('That file is not in this company’s case folder.');
    if (file.size > (/\.(?:mp3|m4a|wav)$/i.test(file.name) ? 48e6 : 25e6)) throw new Error(`${file.name} is over ${/\.(?:mp3|m4a|wav)$/i.test(file.name) ? 48 : 25} MB, which is more than I open.`);
    return kept(`${this.base}|${file.id}|${file.name}|${file.changed}|${file.size}`, () => this.fetched(file));
  }
  async fetched(file) {
    return readFile(file, Buffer.from(await (await this.ask(`/2.0/files/${file.id}/content`)).arrayBuffer()));
  }
  /** A file from the owner goes with the case files. */
  give(company, name, data) { return this.file(company, name, data, 'application/octet-stream', 'cases'); }
  async file(company, name, data, type, drawer = 'reports') {
    const reports = (await this.drawers(company))[drawer], title = safe(name), old = (await this.items(reports)).find((i) => i.type === 'file' && i.name === title), form = new FormData();
    form.append('attributes', JSON.stringify(old ? { name: title } : { name: title, parent: { id: reports } })); form.append('file', new Blob([data], { type }), title);
    const r = await (await this.ask(`/upload/files/${old ? `${old.id}/` : ''}content`, { method: 'POST', body: form })).json(); return { id: r.entries[0].id, name: title, url: `https://app.box.com/file/${r.entries[0].id}` };
  }
}
export { amount };
