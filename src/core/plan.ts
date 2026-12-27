import { PlanDrop, PlanLayout, PlanLoadDraft } from './types';

/** A cell as it comes out of a spreadsheet or a CSV file. */
export type Cell = string | number | boolean | Date | null | undefined;
export interface ParsedPlan {
  layout: PlanLayout | null;
  loads: PlanLoadDraft[];
  /** Days named on the sheet, oldest first. Empty when the sheet carries no collection date. */
  days: string[];
  warnings: string[];
}

export const LAYOUT_NAMES: Record<PlanLayout, string> = { LOAD_SHEET: 'Load sheet', DEPOT_DAY: 'Depot day sheet', BY_HAND: 'Added by hand' };

/** Compares references as an officer would: case, spaces and punctuation do not matter, and neither do leading zeros. */
export const referenceKey = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^0+(?=\d)/, '');

const pad = (n: number) => String(n).padStart(2, '0');
const label = (c: Cell) => (typeof c === 'string' ? c.toLowerCase().replace(/[^a-z]/g, '') : '');
const text = (c: Cell): string => (c === null || c === undefined || c instanceof Date ? '' : String(c).trim().replace(/\s+/g, ' '));
/** Blank cells and ditto marks both mean "same as the row above". */
const same = (c: Cell) => /^["'″〃”.\-–—\s]*$/.test(text(c)) && !(c instanceof Date);

export function toDay(c: Cell): string {
  if (c instanceof Date) return Number.isNaN(c.getTime()) ? '' : `${c.getUTCFullYear()}-${pad(c.getUTCMonth() + 1)}-${pad(c.getUTCDate())}`;
  if (typeof c === 'number') return c > 20000 && c < 80000 ? toDay(new Date(Date.UTC(1899, 11, 30) + Math.floor(c) * 86_400_000)) : '';
  const s = text(c);
  const uk = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s);
  if (uk) {
    const [d, m, y] = [Number(uk[1]), Number(uk[2]), Number(uk[3].length === 2 ? `20${uk[3]}` : uk[3])];
    return d >= 1 && d <= 31 && m >= 1 && m <= 12 ? `${y}-${pad(m)}-${pad(d)}` : '';
  }
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}
export function toTime(c: Cell): string {
  if (c instanceof Date) return Number.isNaN(c.getTime()) ? '' : `${pad(c.getUTCHours())}:${pad(c.getUTCMinutes())}`;
  if (typeof c === 'number') {
    if (c < 0 || c >= 1) return '';
    const minutes = Math.round(c * 1440);
    return `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;
  }
  const m = /^(\d{1,2})[:.](\d{2})(?::\d{2})?$/.exec(text(c));
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? `${pad(Number(m[1]))}:${m[2]}` : '';
}
const toCount = (c: Cell): number | null => {
  const n = typeof c === 'number' ? c : Number(text(c));
  return text(c) !== '' && Number.isFinite(n) ? n : null;
};

/** Splits pasted or uploaded text into rows. Works out whether the columns are split by tabs, commas or semicolons. */
export function parseDelimited(raw: string): string[][] {
  const input = raw.replace(/^\uFEFF/, '');
  const head = input.split(/\r?\n/).slice(0, 12).join('\n');
  const count = (ch: string) => head.split(ch).length - 1;
  const sep = count('\t') ? '\t' : count(';') > count(',') ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') (cell += '"'), i++;
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === sep) (row.push(cell), (cell = ''));
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      [row, cell] = [[], ''];
    } else cell += ch;
  }
  if (cell !== '' || row.length) (row.push(cell), rows.push(row));
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

type Columns = Record<string, number>;
const find = (row: Cell[], test: RegExp, not?: RegExp) => row.findIndex((c) => test.test(label(c)) && !not?.test(label(c)));

const LOAD_SHEET: [string, RegExp, RegExp?][] = [
  ['reference', /^load(id|no|number|ref)?$/], ['to', /^delivery(point|depot)?$|^deliverto$/], ['customer', /^customer$/], ['from', /^collectionpoint$|^collectfrom$/],
  ['pallets', /pallets?$/], ['temperature', /^temp/], ['collect', /^coll(ect(ion)?)?(time)?$/], ['shipment', /^shipment/],
];
const DEPOT_DAY: [string, RegExp, RegExp?][] = [
  ['reference', /^ref(erence)?$/], ['to', /^depot$/], ['mode', /^direct(or)?hub$/], ['shipment', /^shipment/], ['pallets', /pallets?$/, /space/],
  ['collect', /^collect(?!ionpoint)/], ['depart', /^depart/], ['booking', /^booking/], ['loading', /^loading/],
];
/** Column positions for a heading row. Headings may be split over the two rows above, as merged cells are. */
function columns(rows: Cell[][], at: number, wanted: [string, RegExp, RegExp?][]): Columns {
  const cols: Columns = {};
  for (const [name, test, not] of wanted) {
    for (let r = at; r >= Math.max(0, at - 2) && cols[name] === undefined; r--) {
      const i = find(rows[r], test, not);
      // A heading from an earlier row only counts if this row has nothing in that column.
      if (i >= 0 && (r === at || label(rows[at][i]) === '')) cols[name] = i;
    }
  }
  return cols;
}

/**
 * Reads a haulier's daily plan. Two layouts are known:
 *  - a load sheet: one row per delivery point, with a Load ID that repeats when one lorry has several drops
 *  - a depot day sheet: dated blocks with a Reference column, where merged cells and ditto marks mean "same load"
 * Nothing is guessed. A row that cannot be read is reported and left out.
 */
export function parsePlan(rows: Cell[][]): ParsedPlan {
  const isLoadSheet = (r: Cell[]) => find(r, LOAD_SHEET[0][1]) >= 0 && find(r, LOAD_SHEET[1][1]) >= 0;
  const isDepotDay = (r: Cell[]) => find(r, DEPOT_DAY[0][1]) >= 0;
  const first = rows.findIndex((r) => isLoadSheet(r) || isDepotDay(r));
  if (first < 0) return { layout: null, loads: [], days: [], warnings: ['No heading row was found. The sheet needs a "Load ID" or a "Reference" column.'] };
  return isLoadSheet(rows[first]) ? loadSheet(rows, first) : depotDay(rows, first, isDepotDay);
}

function loadSheet(rows: Cell[][], head: number): ParsedPlan {
  const cols = columns(rows, head, LOAD_SHEET);
  const at = (r: Cell[], name: string) => (cols[name] === undefined ? undefined : r[cols[name]]);
  const loads = new Map<string, PlanLoadDraft>();
  const warnings: string[] = [];
  rows.slice(head + 1).forEach((r, i) => {
    const to = text(at(r, 'to'));
    const reference = text(at(r, 'reference'));
    if (!to && !reference) return;
    if (label(at(r, 'reference')) && find(r, LOAD_SHEET[1][1]) >= 0) return; // the heading printed again
    if (!reference) return void warnings.push(`Row ${head + i + 2} (${to}) has no Load ID, so it was left out.`);
    const key = referenceKey(reference);
    const load = loads.get(key) ?? { reference, day: '', collect: '', depart: '', mode: '', customer: text(at(r, 'customer')), from: text(at(r, 'from')), temperature: text(at(r, 'temperature')), drops: [] };
    load.collect ||= toTime(at(r, 'collect'));
    load.drops.push({ to, pallets: toCount(at(r, 'pallets')), shipment: text(at(r, 'shipment')), booking: '', loading: '' });
    loads.set(key, load);
  });
  return { layout: 'LOAD_SHEET', loads: [...loads.values()], days: [], warnings };
}

function depotDay(rows: Cell[][], head: number, isHeading: (r: Cell[]) => boolean): ParsedPlan {
  const loads: PlanLoadDraft[] = [];
  const warnings: string[] = [];
  const dateIn = (r: Cell[] | undefined) => (r ?? []).map(toDay).find(Boolean) ?? '';
  let sheetDay = '';
  for (const r of rows.slice(0, head)) sheetDay = dateIn(r) || sheetDay;
  let cols: Columns = {};
  let day = '';
  let current: PlanLoadDraft | null = null;
  let waitingDay = '';
  for (let i = head; i < rows.length; i++) {
    const r = rows[i];
    if (isHeading(r)) {
      cols = columns(rows, i, DEPOT_DAY);
      // The block's date sits in the heading rows, above the pallet columns.
      day = dateIn(r) || waitingDay || dateIn(rows[i - 1]) || dateIn(rows[i - 2]) || sheetDay;
      [current, waitingDay] = [null, ''];
      continue;
    }
    const at = (name: string) => (cols[name] === undefined ? undefined : r[cols[name]]);
    const to = text(at('to'));
    if (!to || same(at('to')) || /^(collect|depot|total)s?$/i.test(to)) {
      // Not a load: a totals line, or the lead-in to the next block, which may carry that block's date.
      waitingDay = dateIn(r) || waitingDay;
      continue;
    }
    const reference = same(at('reference')) ? '' : text(at('reference'));
    const collect = toTime(at('collect'));
    const drop: PlanDrop = { to, pallets: toCount(at('pallets')), shipment: text(at('shipment')), booking: toTime(at('booking')) || (same(at('booking')) ? '' : text(at('booking'))), loading: same(at('loading')) ? '' : text(at('loading')) };
    // A blank or ditto reference means this depot rides on the load above, unless the row gives its own collection time.
    if (!reference && current && (!collect || collect === current.collect)) {
      const before = current.drops.at(-1)!;
      current.drops.push({ ...drop, booking: drop.booking || before.booking, loading: drop.loading || (drop.booking ? '' : before.loading) });
      continue;
    }
    if (!reference) warnings.push(`Row ${i + 1} (${to}) has no reference yet. It is listed, but it cannot be checked at the gate.`);
    current = { reference, day, collect, depart: toTime(at('depart')), mode: same(at('mode')) ? '' : text(at('mode')), customer: '', from: '', temperature: '', drops: [drop] };
    loads.push(current);
  }
  if (loads.some((l) => !l.day)) warnings.push('No collection date was found on the sheet, so the date you choose is used.');
  return { layout: 'DEPOT_DAY', loads, days: [...new Set(loads.map((l) => l.day).filter(Boolean))].sort(), warnings };
}

/* ---------- Writing a plan out in its sheet layout (sample files and tests) ---------- */
const ukDate = (day: string) => day.split('-').reverse().join('/');
const weekday = (day: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));

export function loadSheetRows(loads: PlanLoadDraft[], day: string): string[][] {
  return [
    ['Customer', 'Collection Point', 'Delivery Point', 'Del Date', 'Pallets', 'Temperature', 'Collection Time', 'Shipment', 'Load ID'],
    ...loads.flatMap((l) => l.drops.map((d, i) => [l.customer, l.from, d.to, ukDate(day), String(d.pallets ?? ''), l.temperature, i ? '' : l.collect, d.shipment, l.reference])),
  ];
}
export function depotDayRows(site: string, loads: PlanLoadDraft[], day: string): string[][] {
  const days = [...new Set(loads.map((l) => l.day || day))].sort();
  return [
    [site, '', 'Depot day', weekday(day), ukDate(day)],
    ...days.flatMap((d) => [
      [],
      ['Collect', '', weekday(d), ukDate(d)],
      ['Depot', 'Direct / Hub', 'Shipment', 'Pallets', 'Total pallet space', 'Collect', 'Depart', 'Booking', 'Loading', 'Reference'],
      ...loads.filter((l) => (l.day || day) === d).flatMap((l) =>
        l.drops.map((x, i) => [x.to, i ? '"' : l.mode, x.shipment, String(x.pallets ?? ''), x.pallets === null ? '' : x.pallets.toFixed(2), i ? '' : l.collect, i ? '' : l.depart, x.booking, x.loading || (i ? '' : 'N/A'), i ? '' : l.reference])),
    ]),
  ];
}
export const toCsv = (rows: string[][]) => rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\r\n');
