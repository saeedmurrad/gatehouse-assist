import { Place, SiteContent } from './types';

/** Matches typed text such as "door 3, chilled store" to a place on the plan. The earliest, longest name wins. */
export function placeFor(content: SiteContent, text: string): Place | undefined {
  return content.places
    .map((place) => ({ place, at: text.search(new RegExp(`\\b${place.name}\\b`, 'i')) }))
    .filter((m) => m.at >= 0)
    .sort((a, b) => a.at - b.at || b.place.name.length - a.place.name.length)[0]?.place;
}
