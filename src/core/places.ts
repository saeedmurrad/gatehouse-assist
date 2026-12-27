import { Activity, BayUse, Place, SiteContent, VisitView } from './types';

/** Matches typed text such as "bay 3, chilled store" to a place on the plan. The earliest, longest name wins. */
export function placeFor(content: SiteContent, text: string): Place | undefined {
  return content.places
    .map((place) => ({ place, at: text.search(new RegExp(`\\b${place.name}\\b`, 'i')) }))
    .filter((m) => m.at >= 0)
    .sort((a, b) => a.at - b.at || b.place.name.length - a.place.name.length)[0]?.place;
}

const isLive = (a: Activity) => a.status === 'AWAITING' || a.status === 'BOOKED';

/**
 * Where a vehicle was last told to go. With a delivery and a collection, the later instruction wins,
 * and unloading comes first when both were given together. It is where the vehicle was sent, not a tracked position.
 */
export function whereIs(content: SiteContent, visit: VisitView): { place: Place; activity: Activity } | undefined {
  return visit.activities
    .filter(isLive)
    .map((activity) => ({ activity, place: placeFor(content, activity.reportingPoint) }))
    .filter((x): x is { activity: Activity; place: Place } => !!x.place)
    .sort((a, b) => (b.activity.sentAt ?? '').localeCompare(a.activity.sentAt ?? '') || a.activity.sequence - b.activity.sequence)[0];
}

/** The open vehicles given this place, the longest there first. */
export function usesOf(content: SiteContent, open: VisitView[], place: string): BayUse[] {
  return open
    .flatMap((visit): BayUse[] => {
      const at = whereIs(content, visit);
      if (at?.place.name !== place) return [];
      const base = visit.status === 'AT_GATE' ? visit.arrivedAt : (visit.enteredAt ?? visit.arrivedAt);
      const since = at.activity.sentAt && at.activity.sentAt > base ? at.activity.sentAt : base;
      return [{ visit, activity: at.activity, state: visit.status === 'AT_GATE' ? 'ALLOCATED' : 'IN_USE', since }];
    })
    .sort((a, b) => a.since.localeCompare(b.since));
}
