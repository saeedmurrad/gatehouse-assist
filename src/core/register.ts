import { minutesBetween, ukDay, ukTime } from './text';
import { SiteContent, TrafficRow } from './types';

/** The columns a register can be saved with. The first nine follow the usual gatehouse sheet, in its order. */
export const COLUMNS = [
  { id: 'date', head: 'Date', width: 12 }, { id: 'haulier', head: 'Haulier', width: 26 }, { id: 'reference', head: 'Reference', width: 16 }, { id: 'depot', head: 'Depot', width: 18 },
  { id: 'registration', head: 'Registration', width: 14 }, { id: 'trailer', head: 'Trailer number', width: 15 }, { id: 'in', head: 'Time in', width: 9 }, { id: 'out', head: 'Time out', width: 9 },
  { id: 'purpose', head: 'Collecting or delivering', width: 22 }, { id: 'load', head: 'Load', width: 18 }, { id: 'sent', head: 'Sent to', width: 26 }, { id: 'minutes', head: 'Minutes on site', width: 15 },
  { id: 'status', head: 'Status', width: 20 }, { id: 'stamp', head: 'Stamp or paperwork', width: 18 }, { id: 'pass', head: 'Gate pass back', width: 15 }, { id: 'trailerOut', head: 'Left with trailer', width: 17 }, { id: 'by', head: 'Signed in by', width: 16 },
] as const;
export type ColumnId = (typeof COLUMNS)[number]['id'];
export const USUAL: ColumnId[] = COLUMNS.slice(0, 9).map((c) => c.id);
export interface SaveAs {
  columns: ColumnId[];
  /** One running sheet, or a sheet for each day. */
  sheets: 'ONE' | 'DAILY';
}
export interface Table {
  name: string;
  /** Used as the title of a printed report. */
  title: string;
  columns: (typeof COLUMNS)[number][];
  rows: (string | number)[][];
}
const STATUS: Record<string, string> = { AWAITING: 'Awaiting direction', BOOKED: 'Open', COMPLETED: 'Completed', NOT_COMPLETED: 'Left without it', CANCELLED: 'Cancelled' };

/** The register as rows, oldest first, ready for Excel or PDF. An empty Time out means the vehicle has not left. */
export function table(content: SiteContent, rows: TrafficRow[], ids: ColumnId[], name: string, title = name): Table {
  const columns = COLUMNS.filter((c) => ids.includes(c.id));
  const cell = ({ visit: v, activity: a }: TrafficRow, id: ColumnId): string | number => {
    switch (id) {
      case 'date': return ukDay(v.arrivedAt).split('-').reverse().join('/');
      case 'haulier': return v.company;
      case 'reference': return a.reference;
      case 'depot': return a.depot;
      case 'registration': return v.registration;
      case 'trailer': return v.trailer;
      case 'in': return ukTime(v.arrivedAt);
      case 'out': return ukTime(v.departedAt);
      case 'purpose': return a.purpose === 'COLLECTING' ? 'Collecting' : 'Delivering';
      case 'load': return content.goods.find((g) => g.code === a.goods)?.label ?? a.goods;
      case 'sent': return a.reportingPoint;
      case 'minutes': return v.departedAt ? minutesBetween(v.arrivedAt, v.departedAt) : '';
      case 'status': return STATUS[a.status] ?? a.status;
      case 'stamp': return a.stamp ? (a.stamp === 'SEEN' ? 'Seen' : 'Missing') : '';
      case 'pass': return a.passBack ? (a.passBack === 'RETURNED' ? 'Yes' : 'Missing') : '';
      case 'trailerOut': return v.trailerOut;
      case 'by': return v.createdBy;
    }
  };
  const inOrder = [...rows].sort((a, b) => a.visit.arrivedAt.localeCompare(b.visit.arrivedAt) || a.activity.sequence - b.activity.sequence);
  return { name, title, columns, rows: inOrder.map((r) => columns.map((c) => cell(r, c.id))) };
}

/** The sheets of a whole workbook. */
export function workbook(content: SiteContent, rows: TrafficRow[], as: SaveAs): Table[] {
  const open = table(content, rows.filter((r) => ['AT_GATE', 'ON_SITE'].includes(r.visit.status)), as.columns, 'Here now');
  if (as.sheets === 'ONE') return [table(content, rows, as.columns, 'Register'), open];
  const days = [...new Set(rows.map((r) => ukDay(r.visit.arrivedAt)))].sort().reverse();
  // Excel does not allow a slash in a sheet name, so the day is written with dashes.
  return [open, ...days.map((d) => table(content, rows.filter((r) => ukDay(r.visit.arrivedAt) === d), as.columns, d.split('-').reverse().join('-')))];
}
