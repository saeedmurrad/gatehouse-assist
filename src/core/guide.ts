import { reach } from './engine';
import { placeFor } from './places';
import { BayGuideRow, Purpose, Rule, SiteContent } from './types';

const VEHICLES: Record<string, string> = { VAN: 'Vans', RIGID: 'Rigids', ARTIC: 'Artics' };
const titled = (name: string) => name.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase());

/**
 * The bay guide, as it would be pinned up in a gatehouse: one line per kind of load, saying where it reports.
 * It is made from the same rules Sign in uses, so the two cannot disagree.
 */
export function bayGuide(content: SiteContent): BayGuideRow[] {
  return content.rules.map((rule) => row(content, rule));
}

/** The kinds of load that report to a place, so a free bay can say what it is for. */
export function usualLoads(content: SiteContent, place: string): string {
  const names = bayGuide(content)
    .filter((r) => (r.kind === 'BAY' ? r.place === place : r.either.includes(place)))
    .map((r) => {
      const { match } = content.rules.find((x) => x.id === r.ruleId)!;
      return (content.goods.find((g) => g.code === match.goods)?.label ?? r.title);
    });
  return [...new Set(names)].join('; ');
}

function row(content: SiteContent, rule: Rule): BayGuideRow {
  const note = content.notes[rule.id];
  const ask = note?.ask ?? 'the office';
  const m = rule.match;
  const goods = content.goods.find((g) => g.code === (m.goods ?? note?.compatibleGoods?.[0]));
  const companies = (m.companyAliases ?? []).map(titled);
  const either = note?.either ?? [];
  const base = {
    either,
    ruleId: rule.id,
    title: note?.title ?? rule.id,
    icon: goods?.icon ?? 'truck',
    purpose: (m.purpose === 'COLLECTING' || m.purpose === 'DELIVERING' ? m.purpose : null) as Purpose | null,
    who: [m.vehicleType && VEHICLES[m.vehicleType], companies.length ? `${companies.join(' and ')} only` : ''].filter(Boolean).join(', '),
  };
  const point = rule.fields.reportingPoint;
  const hint = note?.hints?.reportingPoint;
  if (!point?.value || point.status !== 'CONFIRMED') {
    return { ...base, kind: 'OPEN', sendTo: ask, place: '', note: [`Not settled yet. ${reach(content, ask)} each time and enter what they say.`, hint].filter(Boolean).join(' ') };
  }
  if (point.value === 'OFFICE_DIRECTION') {
    return { ...base, kind: 'CALL', sendTo: ask, place: '', note: `${reach(content, ask)} each time and they name the bay. Keep the driver at the gatehouse until they answer.` };
  }
  if (point.value === 'YARD_DIRECTION') {
    const fallback = m.goods ? content.calls.fallback[m.goods] : undefined;
    const after = fallback ? ` If ${content.calls.attempts} radio calls go unanswered, the fallback is ${fallback}.` : '';
    return { ...base, kind: 'CALL', sendTo: ask, place: fallback ? (placeFor(content, fallback)?.name ?? '') : '', note: `Hold the driver at the gatehouse and radio the ${content.calls.team} first.${either.length ? ` It will be ${either.join(' or ')}.` : ''}${after}` };
  }
  const sendTo = content.points[point.value] ?? point.value;
  return { ...base, kind: 'BAY', sendTo, place: placeFor(content, sendTo)?.name ?? '', note: note?.why ?? '' };
}
