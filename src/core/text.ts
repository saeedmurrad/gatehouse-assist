const ZONE = 'Europe/London';

/** Search key only. The registration as typed is kept beside it, so foreign plates are fine. */
export const registrationKey = (raw: string) => raw.toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');
export const tidy = (raw: string) => raw.trim().replace(/\s+/g, ' ');
export const nameKey = (raw: string) => raw.toUpperCase().replace(/['’.]/g, '').replace(/[^\p{L}\p{N}&]+/gu, ' ').trim();

const parts = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, ...options });
const timeFormat = parts({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const dateFormat = parts({ day: '2-digit', month: 'short', year: 'numeric' });
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

export const ukTime = (iso: string | null) => (iso ? timeFormat.format(new Date(iso)) : '');
export const ukDate = (iso: string | null) => (iso ? dateFormat.format(new Date(iso)) : '');
/** YYYY-MM-DD in UK local time, so filters follow the UK calendar day across clock changes. */
export const ukDay = (iso: string) => dayFormat.format(new Date(iso));

export const minutesBetween = (from: string, to: string) => Math.max(0, Math.floor((Date.parse(to) - Date.parse(from)) / 60000));
const weekdayFormat = parts({ weekday: 'short', day: 'numeric', month: 'short' });
export const ukWeekday = (iso: string) => weekdayFormat.format(new Date(iso));

export function elapsed(from: string, to: string): string {
  const minutes = minutesBetween(from, to);
  const h = Math.floor(minutes / 60);
  return h ? `${h} h ${String(minutes % 60).padStart(2, '0')} min` : `${minutes} min`;
}

/** Quotes a CSV cell and stops spreadsheets from running user text as a formula. */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}
/** A length of time in words, whichever way it points. */
export function span(minutes: number): string {
  const m = Math.abs(Math.round(minutes));
  const h = Math.floor(m / 60);
  return h ? `${h} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`;
}
/** "Sun 27 Dec" for a YYYY-MM-DD day. */
export const dayLabel = (day: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));
/** "Wexley, Stanmoor and Penmarsh" */
export const listed = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
