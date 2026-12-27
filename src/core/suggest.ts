import { placeFor, whereIs } from './places';
import { nameKey, registrationKey, tidy } from './text';
import { Place, SiteContent, Visit, VisitView } from './types';

/** A vehicle that is here, offered while somebody is signing one out. */
export interface Leaving {
  visit: VisitView;
  place?: Place;
}
/** A vehicle that has been before, with what it did last time. */
export interface Seen {
  visit: VisitView;
  times: number;
}

/** How well a vehicle fits what was typed: 0 is best, null is no match. */
function fit(content: SiteContent, v: VisitView, typed: string, place?: Place): number | null {
  const text = tidy(typed);
  const key = registrationKey(text);
  if (!key) return null;
  // "Bay 7", or just "7", means the bay and not every plate with a 7 in it.
  const bay = /^(?:bay\s*)?(\d{1,2})$/i.exec(text);
  if (bay && placeFor(content, `Bay ${Number(bay[1])}`) && place?.name === `Bay ${Number(bay[1])}`) return 0;
  if (v.registrationKey.startsWith(key)) return 1;
  if (v.registrationKey.includes(key)) return 2;
  const words = nameKey(text);
  if (words && nameKey(v.company).split(' ').some((_, i, all) => all.slice(i).join(' ').startsWith(words))) return 3;
  if (words.length > 2 && place && nameKey(place.name).startsWith(words)) return 4;
  if (key.length > 2 && [v.trailer, ...v.activities.map((a) => a.reference)].some((n) => registrationKey(n).includes(key))) return 5;
  return null;
}

/** Vehicles that may be leaving: the longest here first, or the best match first once something is typed. */
export function leaving(content: SiteContent, open: VisitView[], typed: string): Leaving[] {
  const here: Leaving[] = open.filter((v) => v.status === 'ON_SITE').map((visit) => ({ visit, place: whereIs(content, visit)?.place }));
  const byTime = (a: Leaving, b: Leaving) => a.visit.arrivedAt.localeCompare(b.visit.arrivedAt);
  if (!typed.trim()) return here.sort(byTime);
  return here
    .map((l) => ({ l, rank: fit(content, l.visit, typed, l.place) }))
    .filter((x): x is { l: Leaving; rank: number } => x.rank !== null)
    .sort((a, b) => a.rank - b.rank || byTime(a.l, b.l))
    .map((x) => x.l);
}

/** Plates on site that are nearly what was typed, for when one was read or typed wrongly at sign in. */
export function closeTo(content: SiteContent, open: VisitView[], typed: string): Leaving[] {
  const key = lookalike(typed);
  if (key.length < 5) return [];
  return leaving(content, open, '')
    .map((l) => ({ l, off: distance(key, lookalike(l.visit.registration)) }))
    .filter((x) => x.off <= 2)
    .sort((a, b) => a.off - b.off)
    .map((x) => x.l);
}
/** Letters and digits that are easily mistaken for each other on a plate count as the same. */
const lookalike = (plate: string) => registrationKey(plate).replace(/[OQD]/g, '0').replace(/[IL]/g, '1').replace(/Z/g, '2').replace(/S/g, '5').replace(/B/g, '8');
/** How many letters have to be added, dropped or changed to turn one plate into the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + Number(a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length];
}

/** Vehicles that have been before and are not here now, matched by plate or haulier, the latest first. */
export function seenBefore(content: SiteContent, visits: Visit[], view: (v: Visit) => VisitView, typed: string): Seen[] {
  if (registrationKey(typed).length < 2) return [];
  const byPlate = new Map<string, Visit[]>();
  for (const v of visits) byPlate.set(v.registrationKey, [...(byPlate.get(v.registrationKey) ?? []), v]);
  return [...byPlate.values()]
    .filter((all) => all.every((v) => v.status === 'DEPARTED' || v.status === 'CANCELLED') && all.some((v) => v.status === 'DEPARTED'))
    .map((all) => {
      const gone = all.filter((v) => v.status === 'DEPARTED').sort((a, b) => b.arrivedAt.localeCompare(a.arrivedAt));
      return { visit: view(gone[0]), times: gone.length };
    })
    .map((s) => ({ s, rank: fit(content, { ...s.visit, trailer: '', activities: [] }, typed) }))
    .filter((x): x is { s: Seen; rank: number } => x.rank !== null)
    .sort((a, b) => a.rank - b.rank || b.s.visit.arrivedAt.localeCompare(a.s.visit.arrivedAt))
    .map((x) => x.s);
}

/** Splits text around the letters that were typed, ignoring spaces, so they can be picked out on screen. */
export function split(text: string, typed: string): [string, string, string] {
  const key = registrationKey(typed);
  if (!key) return [text, '', ''];
  const at = registrationKey(text).indexOf(key);
  if (at < 0) return [text, '', ''];
  let [seen, from, to] = [0, 0, text.length];
  for (let i = 0; i < text.length; i++) {
    if (!registrationKey(text[i])) continue;
    if (seen === at) from = i;
    if (++seen === at + key.length) {
      to = i + 1;
      break;
    }
  }
  return [text.slice(0, from), text.slice(from, to), text.slice(to)];
}
