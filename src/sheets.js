// Reads .csv and .xlsx files and writes .docx reports, with nothing but Node's own zip support.
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';

const unxml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');
const xml = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function unzip(buf) {
  let at = buf.length - 22; while (at >= 0 && buf.readUInt32LE(at) !== 0x06054b50) at--; if (at < 0) throw new Error('This file is not a readable spreadsheet.');
  const files = {}, n = buf.readUInt16LE(at + 10); let p = buf.readUInt32LE(at + 16), total = 0;
  for (let i = 0; i < n; i++) {
    const how = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), full = buf.readUInt32LE(p + 24), a = buf.readUInt16LE(p + 28), b = buf.readUInt16LE(p + 30), c = buf.readUInt16LE(p + 32), start = buf.readUInt32LE(p + 42), name = buf.toString('utf8', p + 46, p + 46 + a);
    if ((total += full) > 200e6) throw new Error('This file is too large to open.');
    const body = start + 30 + buf.readUInt16LE(start + 26) + buf.readUInt16LE(start + 28), raw = buf.subarray(body, body + size);
    files[name] = how ? inflateRawSync(raw, { maxOutputLength: 200e6 }) : raw; p += 46 + a + b + c;
  }
  return files;
}
const colOf = (ref) => [...ref.replace(/\d+/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
export const colName = (i) => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };

export function readXlsx(buf) {
  const z = unzip(buf), get = (n) => z[n]?.toString('utf8') ?? '', texts = [...get('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => unxml([...m[1].replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')));
  const styles = get('xl/styles.xml'), own = new Map([...styles.matchAll(/<numFmt [^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)].map((m) => [+m[1], m[2]]));
  const dates = [...(styles.match(/<cellXfs[\s\S]*?<\/cellXfs>/)?.[0] ?? '').matchAll(/<xf [^>]*numFmtId="(\d+)"/g)].map((m) => (+m[1] > 13 && +m[1] < 23) || /[dy]/i.test((own.get(+m[1]) ?? '').replace(/"[^"]*"|\[[^\]]*\]/g, '')));
  const links = new Map([...get('xl/_rels/workbook.xml.rels').matchAll(/<Relationship [^>]*>/g)].map((m) => [/Id="([^"]+)"/.exec(m[0])[1], /Target="([^"]+)"/.exec(m[0])[1]]));
  return [...get('xl/workbook.xml').matchAll(/<sheet [^>]*name="([^"]*)"[^>]*r:id="([^"]*)"/g)].map(([, name, id]) => {
    const target = links.get(id).replace(/^\//, ''), body = get(target.startsWith('xl/') ? target : `xl/${target}`), rows = [];
    for (const r of body.matchAll(/<row [^>]*?r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
      const row = (rows[+r[1] - 1] = []);
      for (const c of r[2].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = /r="([A-Z]+)\d+"/.exec(c[1])?.[1], kind = /t="(\w+)"/.exec(c[1])?.[1], style = +(/s="(\d+)"/.exec(c[1])?.[1] ?? 0), v = /<v>([\s\S]*?)<\/v>/.exec(c[2] ?? '')?.[1];
        let out = kind === 's' ? texts[+v] : kind === 'inlineStr' ? unxml(/<t[^>]*>([\s\S]*?)<\/t>/.exec(c[2])?.[1] ?? '') : kind === 'str' ? unxml(v ?? '') : v === undefined ? '' : +v;
        if (!kind && typeof out === 'number' && dates[style]) out = new Date(Math.round((out - 25569) * 864e5)).toISOString().slice(0, 10);
        row[ref ? colOf(ref) : row.length] = out;
      }
    }
    return { name: unxml(name), rows: Array.from(rows, (r) => Array.from(r ?? [], (c) => c ?? '')) };
  });
}
export function readCsv(text) {
  const rows = [[]]; let cell = '', q = false; const src = text.replace(/^\ufeff/, ''), mark = (src.split('\n')[0].match(/;/g) ?? []).length > (src.split('\n')[0].match(/,/g) ?? []).length ? ';' : src.split('\n')[0].includes('\t') ? '\t' : ',';
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && !cell) q = true; else if (c === mark) { rows.at(-1).push(cell); cell = ''; } else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); } else cell += c;
  }
  if (cell || rows.at(-1).length) rows.at(-1).push(cell); return rows.filter((r) => r.length && r.some((c) => c !== ''));
}
export function amount(v) {
  if (typeof v === 'number') return v; const s = String(v ?? '').trim().replace(/^([-+(]?\s?)(?:gbp|eur|usd|inr|cad|aud|chf|rs\.?)\s?(?=[-+\d])|\s?(?:gbp|eur|usd|inr|cad|aud|chf)(?=\)?$)/gi, '$1'); if (!/\d/.test(s) || !/^[-+($€£₹\s\d,.'’)]+(?:\s?(?:cr|dr))?$/i.test(s)) return null;
  // Two figures after a comma are cents, as much of Europe writes them: 1.234,56 or 89,90.
  const n = +(/,\d{1,2}\D*$/.test(s) ? s.replace(/[^\d,]/g, '').replace(/,(?=.*,)/g, '').replace(',', '.') : (s.match(/\./g) ?? []).length > 1 ? s.replace(/[^\d]/g, '') : s.replace(/[^\d.]/g, '')); return Number.isFinite(n) ? (/^\(.*\)$|^-|-$|\bcr$/i.test(s) ? -n : n) : null;
}
/** Reads a date. Days and months in figures alone look the same, so the caller says which comes first. */
export const dateOf = (v, dayFirst = false) => {
  const s = String(v ?? '').trim(), two = (x) => String(x).padStart(2, '0'); let m;
  if ((m = /^(\d{4})-(\d\d?)-(\d\d?)/.exec(s))) return `${m[1]}-${two(m[2])}-${two(m[3])}`;
  if ((m = /^(\d\d?)[/.-](\d\d?)[/.-](\d{4}|\d\d)(?!\d)/.exec(s))) { const [d, mo] = dayFirst || +m[1] > 12 ? [m[1], m[2]] : [m[2], m[1]]; return +mo > 12 || +d > 31 ? null : `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${two(mo)}-${two(d)}`; }
  const d = /[a-z]{3}/i.test(s) ? new Date(`${s} UTC`) : NaN; return Number.isNaN(+d) ? null : d.toISOString().slice(0, 10);
};
/** True if the day comes first in a column of dates, false if the month does, null if the column can't tell us. */
export const dayComesFirst = (list) => { for (const v of list) { const m = /^\s*(\d\d?)[/.-](\d\d?)[/.-]\d\d/.exec(String(v)); if (m && +m[1] > 12) return true; if (m && +m[2] > 12) return false; } return null; };
/** Text saved by older spreadsheet programs is not UTF-8. */
export const textOf = (buf) => { const s = buf.toString('utf8'); return s.includes('\ufffd') ? new TextDecoder('windows-1252').decode(buf) : s; };

export function zip(files) {
  const parts = [], index = []; let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text), data = deflateRawSync(raw), n = Buffer.from(name), h = Buffer.alloc(30), c = Buffer.alloc(46), sum = crc32(raw);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt32LE(0x5c210000, 10); h.writeUInt32LE(sum, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 28); c.writeUInt32LE(at, 42);
    parts.push(h, n, data); index.push(c, n); at += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(index), end = Buffer.alloc(22), count = Object.keys(files).length; end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, dir, end]);
}
/** A Word file from simple blocks: { h1 | h2 | h3 | p | small | item, link? } or { table: [[...]] }. */
/** The words of a Word file, one paragraph to a line. Cells of a table row stay on one line. */
export function readDocx(buf) {
  const x = unzip(buf)['word/document.xml']?.toString('utf8') ?? ''; const plain = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');
  return x.replace(/<w:tr[ >][\s\S]*?<\/w:tr>/g, (r) => `${r.replace(/<\/w:p>/g, ' ').replace(/<\/w:tc>/g, '<w:tab/>')}</w:p>`).split('</w:p>').map((p) => plain([...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:(tab|br)\b[^>]*\/>/g)].map((m) => m[1] ?? ' ').join(''))).map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}

export function writeDocx(blocks) {
  const links = [], run = (t, look = '') => `<w:r><w:rPr>${look}</w:rPr><w:t xml:space="preserve">${xml(t)}</w:t></w:r>`;
  const para = (inner, style, extra = '') => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${extra}</w:pPr>${inner}</w:p>`;
  const linked = (b, t, look) => { if (!b.link) return run(t, look); links.push(b.link); return `<w:hyperlink r:id="r${links.length + 1}">${run(t, `${look ?? ''}<w:color w:val="7A1628"/><w:u w:val="single"/>`)}</w:hyperlink>`; };
  const body = blocks.map((b) => {
    if (b.table) return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders><w:insideH w:val="single" w:sz="4" w:color="B9ADA0"/><w:bottom w:val="single" w:sz="4" w:color="B9ADA0"/></w:tblBorders></w:tblPr>${b.table.map((r, i) => `<w:tr>${r.map((c, j) => `<w:tc><w:tcPr/>${para(run(c, `${i ? '' : '<w:b/>'}<w:sz w:val="18"/>`), '', j ? '<w:jc w:val="right"/>' : '')}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>${para('')}`;
    if (b.h1) return para(run(b.h1), 'H1'); if (b.h2) return para(run(b.h2), 'H2'); if (b.h3) return para(run(b.h3), 'H3');
    if (b.small) return para(linked(b, b.small, '<w:color w:val="6B5751"/><w:sz w:val="18"/>')); if (b.item) return para(`${run('•  ')}${linked(b, b.item)}`, '', '<w:ind w:left="360" w:hanging="260"/>'); return para(linked(b, b.p ?? ''));
  }).join('');
  const style = (id, size, before) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="heading ${id[1]}"/><w:pPr><w:keepNext/><w:spacing w:before="${before}" w:after="100"/><w:outlineLvl w:val="${id[1] - 1}"/></w:pPr><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/><w:color w:val="5B1521"/><w:sz w:val="${size}"/></w:rPr></w:style>`;
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"', T = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', CT = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
  return zip({
    '[Content_Types].xml': `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${CT}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${CT}.styles+xml"/></Types>`,
    '_rels/.rels': `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="${T}/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/_rels/document.xml.rels': `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="${T}/styles" Target="styles.xml"/>${links.map((l, i) => `<Relationship Id="r${i + 2}" Type="${T}/hyperlink" Target="${xml(l)}" TargetMode="External"/>`).join('')}</Relationships>`,
    'word/styles.xml': `${X}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>${style('H1', 44, 0)}${style('H2', 30, 360)}${style('H3', 24, 200)}</w:styles>`,
    'word/document.xml': `${X}<w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1200" w:right="1200" w:bottom="1200" w:left="1200"/></w:sectPr></w:body></w:document>`,
  });
}
