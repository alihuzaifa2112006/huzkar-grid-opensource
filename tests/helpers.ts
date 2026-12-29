import { createGrid, type GridApi, type GridOptions } from 'huzkar-grid';

export interface Person {
  id: number;
  name: string;
  country: string;
  dept: string;
  salary: number | null;
  joined: string;
  active: boolean;
}

export const PEOPLE: Person[] = [
  { id: 1, name: 'Ali Khan', country: 'Pakistan', dept: 'Sales', salary: 500, joined: '2020-01-15', active: true },
  { id: 2, name: 'Emma Stone', country: 'Germany', dept: 'Sales', salary: 900, joined: '2019-06-01', active: false },
  { id: 3, name: 'Bilal Raza', country: 'Pakistan', dept: 'Finance', salary: 700, joined: '2021-03-20', active: true },
  { id: 4, name: 'Chen Li', country: 'Japan', dept: 'Finance', salary: null, joined: '2022-11-05', active: true },
  { id: 5, name: 'Dana Weber', country: 'Germany', dept: 'Engineering', salary: 1200, joined: '2018-09-09', active: false },
  { id: 6, name: 'omar aziz', country: 'Pakistan', dept: 'Engineering', salary: 1100, joined: '2020-01-15', active: true },
];

export const people = (): Person[] => PEOPLE.map((p) => ({ ...p }));

const grids: GridApi[] = [];

export function make<T = Person>(options: GridOptions<T>): GridApi<T> {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const api = createGrid<T>(host, options);
  grids.push(api as GridApi);
  return api;
}

export function cleanup(): void {
  while (grids.length) grids.pop()!.destroy();
  document.body.innerHTML = '';
}

/** Ids of the displayed rows, in order (groups and totals rows show as their id). */
export function shown(api: GridApi<any>): string[] {
  const out: string[] = [];
  for (let i = 0; i < api.getDisplayedRowCount(); i++) out.push(api.getDisplayedRowAtIndex(i)!.id);
  return out;
}

/** Read every entry of a zip file (stored or deflated) into text. */
export async function unzip(bytes: Uint8Array): Promise<Record<string, string>> {
  const { inflateRawSync } = await import('node:zlib');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: Record<string, string> = {};
  const dec = new TextDecoder();
  let pos = 0;
  while (pos + 4 <= bytes.length && view.getUint32(pos, true) === 0x04034b50) {
    const method = view.getUint16(pos + 8, true);
    const compSize = view.getUint32(pos + 18, true);
    const nameLen = view.getUint16(pos + 26, true);
    const extraLen = view.getUint16(pos + 28, true);
    const name = dec.decode(bytes.subarray(pos + 30, pos + 30 + nameLen));
    const start = pos + 30 + nameLen + extraLen;
    const body = bytes.subarray(start, start + compSize);
    out[name] = method === 8 ? inflateRawSync(body).toString('utf8') : dec.decode(body);
    pos = start + compSize;
  }
  return out;
}
