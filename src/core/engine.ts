import { Company, Draft, Evaluation, EvaluationInput, FIELD_NAMES, FieldName, FieldSuggestion, Rule, SiteContent } from './types';
import { nameKey } from './text';

/** Exact name or alias only. A near miss stays unknown, so spelling can never choose a route. */
export function findCompany(content: SiteContent, text: string): Company | undefined {
  const key = nameKey(text);
  return key ? content.companies.find((c) => [c.name, ...c.aliases].some((n) => nameKey(n) === key)) : undefined;
}

const isGeneralVan = (r: Rule) => !!r.match.vehicleType && !r.match.goods && !r.match.purpose && !r.match.companyAliases;

/** Only the yard team carries a radio. Everybody else is phoned from the gatehouse. */
export const byRadio = (content: SiteContent, who: string) => who === `the ${content.calls.team}`;
/** "Phone Dispatch", "Radio the Yardman". */
export const reach = (content: SiteContent, who: string) => `${byRadio(content, who) ? 'Radio' : 'Phone'} ${who}`;

export function evaluate(content: SiteContent, input: EvaluationInput): Evaluation {
  const company = findCompany(content, input.company);
  const names = [input.company, ...(company ? [company.name, ...company.aliases] : [])].map(nameKey);
  const goods = content.goods.find((g) => g.code === input.goods);
  const title = (r: Rule) => content.notes[r.id]?.title ?? r.id;
  const hasCompany = (r: Rule) => !!r.match.companyAliases?.some((a) => names.includes(nameKey(a)));
  const matches = (r: Rule) =>
    (!r.match.goods || r.match.goods === input.goods) &&
    (!r.match.purpose || r.match.purpose === input.purpose) &&
    (!r.match.vehicleType || r.match.vehicleType === input.vehicle) &&
    (!r.match.companyAliases || hasCompany(r));

  const review = (why: string, candidates: Rule[] = [], clarify: string | null = null): Evaluation =>
    build(content, input, null, why, candidates.map((r) => ({ id: r.id, title: title(r) })), clarify, company);
  const match = (r: Rule) => build(content, input, r, content.notes[r.id]?.why ?? r.source, [], null, company);

  if (!goods) return review('Choose what the vehicle is carrying.', [], 'Choose the goods.');
  if (goods.clarify) return review('The load has not been identified, so no route can be suggested.', [], goods.clarify);

  const all = content.rules.filter(matches);

  // 1. A company with a fixed route: everything must fit, otherwise a person decides.
  const fixed = content.rules.filter((r) => r.match.companyAliases && !r.match.goods && hasCompany(r));
  if (fixed.length) {
    const fits = fixed.filter((r) => matches(r) && content.notes[r.id]?.compatibleGoods?.includes(input.goods));
    if (fits.length === 1) return match(fits[0]);
    return review(
      `${company?.name ?? input.company} has a fixed route, but this purpose, vehicle or load does not fit it. Check with the driver and phone the office.`,
      [...fixed, ...all.filter((r) => !fixed.includes(r) && !isGeneralVan(r))],
    );
  }

  // 2. Rules for a particular kind of goods. One that also names the company is more specific.
  if (input.goods !== 'STANDARD') {
    const specific = all.filter((r) => r.match.goods);
    const named = specific.filter((r) => r.match.companyAliases);
    const best = named.length ? named : specific;
    if (best.length === 1) return match(best[0]);
    if (best.length > 1) return review('More than one rule fits. Phone the office to ask which applies.', best);
    const sameGoods = content.rules.filter((r) => r.match.goods === input.goods);
    const wrongWay = sameGoods.length > 0 && sameGoods.every((r) => r.match.purpose && r.match.purpose !== input.purpose);
    if (wrongWay) {
      const only = sameGoods[0].match.purpose === 'DELIVERING' ? 'delivery' : 'collection';
      return review(
        `There is only a ${only} rule for ${goods.label}.`,
        sameGoods,
        `Check what the vehicle is actually ${input.purpose === 'COLLECTING' ? 'collecting' : 'delivering'}.`,
      );
    }
    return review(`No rule covers ${goods.label.toLowerCase()} for this company and purpose.`, sameGoods);
  }

  // 3. Ordinary goods: vans follow the general van rule, everything else the standard rules.
  const van = all.find(isGeneralVan);
  if (van) return match(van);
  const standard = all.filter((r) => r.match.goods === 'STANDARD');
  return standard.length === 1 ? match(standard[0]) : review('No single rule fits. Phone the office.', standard);
}

function build(
  content: SiteContent,
  input: EvaluationInput,
  rule: Rule | null,
  why: string,
  candidates: Evaluation['candidates'],
  clarify: string | null,
  company: Company | undefined,
): Evaluation {
  const note = rule ? content.notes[rule.id] : undefined;
  const ask = note?.ask ?? 'the office';
  const fields = Object.fromEntries(FIELD_NAMES.map((f) => [f, field(content, input, rule, f, ask, company)])) as Evaluation['fields'];
  const reference = fields.reference.kind === 'DRIVER' ? '' : fields.reference.value;
  const fill = (s: string) =>
    s.replace(/\{company\}/g, company?.name ?? (input.company || 'the company')).replace(/\{reference\}/g, reference || '[job number]');
  const actions = rule?.actions ?? [];
  const warnings: string[] = [];
  if (company && !company.verified) warnings.push(`The spelling or status of ${company.name} still needs confirming. Check the name with the driver.`);
  if (content.unverifiedNames.some((n) => nameKey(n) === nameKey(input.company))) warnings.push(content.unverifiedNameNote);
  if (company?.hint) warnings.push(company.hint);
  return {
    outcome: rule ? 'MATCHED' : 'REVIEW',
    ruleId: rule?.id ?? null,
    rulesVersion: content.rulesVersion,
    title: note?.title ?? 'Needs a manual check',
    why,
    ask,
    clarify,
    fields,
    acknowledge: (note?.acknowledge ?? []).map((index) => ({ index, text: actions[index].text })),
    driver: actions.filter((a) => a.kind === 'driver').map((a) => fill(a.text)),
    say: actions
      .filter((a) => a.kind === 'phone' || a.kind === 'radio')
      .map((a) => ({ by: a.kind === 'radio' ? 'RADIO' : 'PHONE', to: a.to ?? ask, text: fill(a.text) })),
    notes: actions
      .filter((a, i) => (a.kind === 'note' || a.kind === 'require') && !note?.acknowledge?.includes(i))
      .map((a) => a.text),
    warnings,
    candidates,
  };
}

function field(
  content: SiteContent,
  input: EvaluationInput,
  rule: Rule | null,
  name: FieldName,
  ask: string,
  company: Company | undefined,
): FieldSuggestion {
  const ruleNote = rule ? content.notes[rule.id] : undefined;
  const hint = ruleNote?.hints?.[name] ?? (name === 'reportingPoint' && ruleNote?.either ? `It will be ${ruleNote.either.join(' or ')}.` : undefined);
  const make = (kind: FieldSuggestion['kind'], note: string, value = '', options?: string[]): FieldSuggestion => ({
    kind,
    value,
    note: hint ? `${note} ${hint}` : note,
    ...(options ? { options } : {}),
  });
  const pending = (note = `Not settled yet. ${reach(content, ask)} and enter what they say.`) => make('PENDING', note);
  const spec = rule?.fields[name];

  if (name === 'trailer') {
    if (spec?.value && spec.status === 'CONFIRMED') return make('SUGGESTED', 'There is no separate trailer, so the vehicle type goes here.', spec.value);
    if (input.vehicle === 'ARTIC') return make('DRIVER', 'Read it from the trailer.');
    return make('SUGGESTED', 'There is no separate trailer, so the vehicle type goes here.', input.vehicle === 'OTHER' ? 'NONE' : input.vehicle);
  }
  if (!spec || spec.value === null || spec.status !== 'CONFIRMED') return pending();

  switch (spec.value) {
    case 'TRAILER_NUMBER':
      return input.trailer && input.vehicle !== 'VAN' && input.vehicle !== 'RIGID'
        ? make('SUGGESTED', 'Deliveries use the trailer number.', input.trailer)
        : make('DRIVER', input.vehicle === 'ARTIC' ? 'Deliveries use the trailer number. Enter it here too.' : 'There is no trailer number, so use the number on the delivery note.');
    case 'JOB_NUMBER':
      return make('DRIVER', 'Ask the driver for the job number. Any length or format is accepted.');
    case 'PLANNED_DEPOT':
      return make('DRIVER', 'Take it from the plan for this job.');
    case 'DEPOT_OR_COMPANY': {
      const code = company?.name ?? input.company.toUpperCase();
      const base = rule!.fields.depot?.value ?? '';
      return make('SUGGESTED', 'Any of the three forms is accepted. There is no job number.', `${base}/${code}`, [`${base}/${code}`, base, code]);
    }
    case 'OFFICE_DIRECTION':
      return make('ADVICE', `${reach(content, ask)} for the bay. Do not send the vehicle until they answer.`);
    case 'YARD_DIRECTION':
      return make('ADVICE', `${reach(content, ask)} and enter where they say to go. Hold the driver at the gatehouse until then.`);
    default:
      return make('SUGGESTED', 'Set by this rule.', name === 'reportingPoint' ? (content.points[spec.value] ?? spec.value) : spec.value);
  }
}

export const FIELD_LABELS: Record<FieldName, string> = {
  trailer: 'Trailer',
  reference: 'Reference',
  depot: 'Depot',
  reportingPoint: 'Reporting point',
};

export function needsAdvice(e: Evaluation, skipTrailer: boolean): boolean {
  return FIELD_NAMES.some((f) => !(f === 'trailer' && skipTrailer) && ['ADVICE', 'PENDING'].includes(e.fields[f].kind));
}

export function changedFields(e: Evaluation, d: Draft, skipTrailer: boolean): FieldName[] {
  return FIELD_NAMES.filter((f) => {
    if (f === 'trailer' && skipTrailer) return false;
    const s = e.fields[f];
    const allowed = s.options ?? [s.value];
    return s.kind === 'SUGGESTED' && !!d[f].trim() && !allowed.includes(d[f].trim());
  });
}

/** Everything still needed before the entry counts as booked. Empty means complete. */
export function missingItems(e: Evaluation, d: Draft, skipTrailer = false): string[] {
  const out: string[] = [];
  if (e.clarify) return [e.clarify];
  for (const f of FIELD_NAMES) {
    if (f === 'trailer' && skipTrailer) continue;
    if (!d[f].trim()) out.push(`${FIELD_LABELS[f]} is empty.`);
  }
  if (needsAdvice(e, skipTrailer) && !d.adviceFrom.trim()) out.push('Record who gave the advice.');
  if (changedFields(e, d, skipTrailer).length && !d.overrideReason.trim()) out.push('Give a reason for changing a suggested value.');
  for (const a of e.acknowledge) if (!d.acks.includes(a.index)) out.push(`Tick: ${a.text}`);
  return out;
}
