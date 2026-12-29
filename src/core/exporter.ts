import type { Grid } from './grid';
import type { Column } from './columns';
import type { RowNode } from './rowModel';
import type { CsvExportParams, ExcelExportParams, ExportParams } from './types';
import { dateToIso } from './utils';

export interface ExportRow {
  node: RowNode;
  kind: 'data' | 'group' | 'footer' | 'pinned';
  values: any[];
}

export interface ExportData {
  columns: Column[];
  headers: string[];
  rows: ExportRow[];
}

/** Gather the header and the rows to export: every row after filter and sort, whatever the page or the open groups. */
export function collectExport(grid: Grid, params: ExportParams = {}): ExportData {
  const o = grid.options;
  const rm = grid.rowModel;
  let columns: Column[];
  if (params.columnKeys) columns = params.columnKeys.map((k) => grid.columns.get(k)).filter(Boolean) as Column[];
  else if (params.allColumns) columns = [...grid.columns.displayed.filter((c) => c.auto === 'group'), ...grid.columns.all];
  else columns = grid.columns.displayed.filter((c) => c.auto !== 'selection');

  const headers = columns.map((c) =>
    params.processHeaderCallback
      ? params.processHeaderCallback({ column: c, api: grid, context: o.context })
      : grid.columns.getHeaderName(c)
  );
  const labelIndex = Math.max(0, columns.findIndex((c) => c.auto === 'group'));
  const rows: ExportRow[] = [];
  const push = (node: RowNode, kind: ExportRow['kind']): void => {
    const values = columns.map((c) => {
      let v = grid.exportValue(c, node);
      if (params.processCellCallback) v = params.processCellCallback({ value: v, node, column: c, api: grid, context: o.context });
      return v;
    });
    if (kind === 'group') values[labelIndex] = '  '.repeat(Math.max(0, node.level)) + grid.groupKeyText(node);
    else if (kind === 'footer') {
      const of = node.sibling === rm.root ? '' : ' ' + grid.groupKeyText(node);
      values[labelIndex] = '  '.repeat(Math.max(0, node.level)) + grid.t('total', 'Total') + of;
    }
    rows.push({ node, kind, values });
  };

  if (!params.skipPinnedTop) for (const n of grid.pinnedTop) push(n, n.footer ? 'footer' : 'pinned');
  if (params.onlySelected) {
    const wanted = new Set(grid.selection.getSelectedNodes());
    rm.forEachAfterFilterAndSort((n) => {
      if (wanted.has(n)) push(n, 'data');
    });
  } else {
    const totalRow = o.groupTotalRow ?? (o.groupIncludeFooter ? 'bottom' : undefined);
    const grand = o.grandTotalRow ?? (o.groupIncludeTotalFooter ? 'bottom' : undefined);
    const visit = (nodes: RowNode[]): void => {
      for (const n of nodes) {
        const pureGroup = n.group && (n.data === undefined || n.data === null);
        if (pureGroup) {
          if (!params.skipRowGroups) push(n, 'group');
          if (totalRow === 'top' && !params.skipRowGroups) push(rm.footerFor(n), 'footer');
          if (n.childrenAfterSort) visit(n.childrenAfterSort);
          if (totalRow === 'bottom' && !params.skipRowGroups) push(rm.footerFor(n), 'footer');
        } else {
          push(n, 'data');
          if (n.childrenAfterSort && n.childrenAfterSort.length) visit(n.childrenAfterSort);
        }
      }
    };
    if (grand === 'top') push(rm.footerFor(rm.root), 'footer');
    visit(rm.root.childrenAfterSort ?? []);
    if (grand === 'bottom') push(rm.footerFor(rm.root), 'footer');
  }
  if (!params.skipPinnedBottom) for (const n of grid.pinnedBottom) push(n, n.footer ? 'footer' : 'pinned');
  return { columns, headers, rows };
}

function dateText(d: Date): string {
  if (d.getHours() || d.getMinutes() || d.getSeconds()) {
    const p = (n: number): string => (n < 10 ? '0' + n : String(n));
    return `${dateToIso(d)} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }
  return dateToIso(d);
}

export function toCsv(data: ExportData, params: CsvExportParams = {}): string {
  const sep = params.columnSeparator ?? ',';
  const esc = (v: any): string => {
    if (v === null || v === undefined) return '';
    let s = v instanceof Date ? dateText(v) : String(v);
    if (s.indexOf(sep) >= 0 || /["\n\r]/.test(s) || /^\s|\s$/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  };
  const lines: string[] = [];
  if (!params.skipColumnHeaders) lines.push(data.headers.map(esc).join(sep));
  for (const r of data.rows) lines.push(r.values.map(esc).join(sep));
  return lines.join('\r\n');
}

// ---------------------------------------------------------------- xlsx

const xmlEsc = (s: string): string =>
  s
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function colName(index: number): string {
  let s = '';
  let n = index + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

// style indexes of styles.xml below
const S_HEADER = 1;
const S_BOLD = 2;
const S_DATE = 3;
const S_DATETIME = 5;

function cellXml(ci: number, r: number, v: any, bold: boolean, header = false): string {
  const ref = colName(ci) + r;
  const base = header ? S_HEADER : bold ? S_BOLD : 0;
  const s = base ? ` s="${base}"` : '';
  if (v === null || v === undefined || v === '') return base ? `<c r="${ref}"${s}/>` : '';
  if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"${s}><v>${v}</v></c>`;
  if (typeof v === 'boolean') return `<c r="${ref}" t="b"${s}><v>${v ? 1 : 0}</v></c>`;
  if (v instanceof Date && !isNaN(v.getTime())) {
    const hasTime = !!(v.getHours() || v.getMinutes() || v.getSeconds());
    const serial =
      Date.UTC(v.getFullYear(), v.getMonth(), v.getDate(), v.getHours(), v.getMinutes(), v.getSeconds()) / 86400000 + 25569;
    const style = (hasTime ? S_DATETIME : S_DATE) + (bold ? 1 : 0);
    return `<c r="${ref}" s="${style}"><v>${serial}</v></c>`;
  }
  return `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${xmlEsc(String(v))}</t></is></c>`;
}

function sheetXml(data: ExportData, params: ExcelExportParams): string {
  const parts: string[] = [];
  const header = !params.skipColumnHeaders;
  const nCols = data.columns.length;
  parts.push(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
  );
  if (header && params.freezeHeader !== false) {
    parts.push(
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    );
  }
  if (nCols) {
    parts.push('<cols>');
    data.columns.forEach((c, i) => {
      const width = Math.max(6, Math.min(80, Math.round((c.width / 7) * 10) / 10));
      parts.push(`<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`);
    });
    parts.push('</cols>');
  }
  parts.push('<sheetData>');
  let r = 1;
  if (header) {
    parts.push(`<row r="1">${data.headers.map((t, i) => cellXml(i, 1, t ?? '', false, true)).join('')}</row>`);
    r++;
  }
  for (const row of data.rows) {
    const bold = row.kind !== 'data';
    let cells = '';
    for (let i = 0; i < row.values.length; i++) cells += cellXml(i, r, row.values[i], bold);
    parts.push(`<row r="${r}">${cells}</row>`);
    r++;
  }
  parts.push('</sheetData>');
  if (header && params.autoFilter !== false && nCols > 0 && data.rows.length > 0) {
    parts.push(`<autoFilter ref="A1:${colName(nCols - 1)}${r - 1}"/>`);
  }
  parts.push('</worksheet>');
  return parts.join('');
}

const STYLES_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FFEDF1F5"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
  '<border><left/><right/><top/><bottom style="thin"><color rgb="FFB4BCC8"/></bottom><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="7">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>' +
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '<xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="14" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>' +
  '<xf numFmtId="22" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="22" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>' +
  '</cellXfs></styleSheet>';

let crcTable: Uint32Array | null = null;

function crc32(buf: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Compress with the browser's own deflate when it has one; otherwise the file is stored uncompressed. */
async function deflateRaw(data: Uint8Array): Promise<Uint8Array | null> {
  const CS: any = (globalThis as any).CompressionStream;
  if (!CS) return null;
  try {
    const cs = new CS('deflate-raw');
    const writer = cs.writable.getWriter();
    writer.write(data);
    writer.close();
    const reader = cs.readable.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
    }
    const out = new Uint8Array(size);
    let off = 0;
    for (const c of chunks) {
      out.set(c, off);
      off += c.length;
    }
    return out;
  } catch {
    return null;
  }
}

async function zip(files: { name: string; data: Uint8Array }[]): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const crc = crc32(f.data);
    const packed = await deflateRaw(f.data);
    const method = packed ? 8 : 0;
    const body = packed ?? f.data;

    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // names are UTF-8
    lv.setUint16(8, method, true);
    lv.setUint16(10, time, true);
    lv.setUint16(12, date, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, body.length, true);
    lv.setUint32(22, f.data.length, true);
    lv.setUint16(26, name.length, true);
    local.set(name, 30);

    const cen = new Uint8Array(46 + name.length);
    const cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, method, true);
    cv.setUint16(12, time, true);
    cv.setUint16(14, date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, body.length, true);
    cv.setUint32(24, f.data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    cen.set(name, 46);

    chunks.push(local, body);
    central.push(cen);
    offset += local.length + body.length;
  }
  const cenSize = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cenSize, true);
  ev.setUint32(16, offset, true);

  const all = [...chunks, ...central, end];
  const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0));
  let pos = 0;
  for (const c of all) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Build a real .xlsx file (Office Open XML in a zip) without any library. */
export async function toXlsx(data: ExportData, params: ExcelExportParams = {}): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const sheetName = xmlEsc((params.sheetName || 'Sheet1').replace(/[[\]:*?/\\]/g, ' ').slice(0, 31) || 'Sheet1');
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const files = [
    {
      name: '[Content_Types].xml',
      text:
        xml +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '</Types>',
    },
    {
      name: '_rels/.rels',
      text:
        xml +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>',
    },
    {
      name: 'xl/workbook.xml',
      text:
        xml +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        `<sheets><sheet name="${sheetName}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      text:
        xml +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        '</Relationships>',
    },
    { name: 'xl/styles.xml', text: STYLES_XML },
    { name: 'xl/worksheets/sheet1.xml', text: sheetXml(data, params) },
  ];
  return zip(files.map((f) => ({ name: f.name, data: enc.encode(f.text) })));
}
