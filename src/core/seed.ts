import { emptyDraft, Gatehouse, Storage } from './gatehouse';
import { depotDayRows, loadSheetRows, parsePlan } from './plan';
import { ukDay, ukTime } from './text';
import { FIELD_NAMES, PlanLoadDraft, SamplePlan, SiteContent, State } from './types';

/** Fills an empty store by running the dummy visits through the same steps an officer would. */
export function seed(content: SiteContent, storage: Storage, at: Date): void {
  let clock = at.getTime();
  let memory: State | null = null;
  // Build in memory and write once at the end, so a failed seed leaves nothing half done.
  const scratch: Storage = { read: () => memory, write: (s) => void (memory = s) };
  const officer = { id: 'seed', name: 'Demo Officer', role: 'OFFICER' as const };
  let actor: { id: string; name: string; role: 'OFFICER' | 'SUPERVISOR' } = officer;
  const app = new Gatehouse(content, scratch, () => actor, () => new Date(clock).toISOString());
  const setClock = (minutesAgo: number) => (clock = at.getTime() - minutesAgo * 60000);

  // The night shift handed over this morning, with one job still to do about a vehicle that is here now.
  const { demoHandover: h } = content;
  actor = { ...officer, name: h.from };
  setClock(h.minutesAgo);
  const given = h.instructions.map((i) => app.addInstruction({ text: i.text, important: i.important }));
  app.handOver(h.to, h.notes, content.handoverChecks.filter((c) => !h.undone.includes(c)));
  actor = officer;
  setClock(h.minutesAgo - 50);
  h.instructions.forEach((i, n) => i.done && app.completeInstruction(given[n].id));

  [...content.demo].sort((a, b) => b.minutesAgo - a.minutesAgo).forEach((d, i) => {
    setClock(d.minutesAgo);
    const trailer = d.activities[0].trailer ?? '';
    const drafts = d.activities.map((a) => {
      const draft = { ...emptyDraft(a.purpose, a.goods), trailer, ...a };
      const e = app.evaluate({ company: d.company, vehicle: d.vehicle, purpose: a.purpose, goods: a.goods, trailer });
      for (const f of FIELD_NAMES) if (!draft[f] && e.fields[f].kind === 'SUGGESTED') draft[f] = e.fields[f].value;
      return draft;
    });
    let v = app.createVisit({ requestId: `seed-${i}`, registration: d.registration, registrationChecked: true, vehicle: d.vehicle, company: d.company, drafts });
    if (d.entered) {
      setClock(d.minutesAgo - 3);
      v = app.confirmEntry(v.id, v.rowVersion);
    }
    if (d.emptiedMinutesAgo !== undefined) {
      setClock(d.emptiedMinutesAgo);
      v = app.finishJob(v.activities[0].id, v.rowVersion);
      v = app.sendToJob(v.activities[1].id, v.rowVersion);
    }
    if (d.departedMinutesAgo !== undefined) {
      setClock(d.departedMinutesAgo);
      app.checkout(v.id, v.rowVersion, true, v.activities.map((a) => ({ activityId: a.id, outcome: 'COMPLETED', stamp: 'SEEN', pass: 'RETURNED', reason: '' })));
    }
  });
  // The notices were pinned up by a supervisor the afternoon before.
  setClock(22 * 60);
  actor = { id: 'seed-supervisor', name: 'Demo Supervisor', role: 'SUPERVISOR' };
  for (const notice of content.dutyNotices) app.postNotice(notice);
  actor = officer;
  // Plans go through the same sheet reader as an upload, so the demo shows what a real file would produce.
  setClock(330);
  for (const plan of content.plans) {
    for (const { day, rows } of sampleSheets(content, plan, at)) {
      const parsed = parsePlan(rows);
      app.importPlan({ haulier: plan.haulier, day, layout: parsed.layout!, source: `${plan.haulier.toLowerCase().replace(/ /g, '-')}-plan.csv`, loads: parsed.loads });
    }
  }
  // The seed jumps about in time, so put the trail in the order the events are dated before anyone reads it.
  const state: State = memory!;
  state.audit.sort((a, b) => a.at.localeCompare(b.at));
  storage.write(state);
}

/** The sample plans as the hauliers would send them: one sheet a day for a load sheet, one sheet with dated blocks for a depot day sheet. */
export function sampleSheets(content: SiteContent, plan: SamplePlan, at: Date): { day: string; rows: string[][] }[] {
  const dayOf = (offset: number) => ukDay(new Date(at.getTime() + offset * 86_400_000).toISOString());
  const [h, m] = ukTime(at.toISOString()).split(':').map(Number);
  // Planned times sit on the half hour and stay inside the day they belong to.
  const clock = (minutes: number) => {
    const t = Math.min(23 * 60 + 30, Math.max(0, Math.round((h * 60 + m + minutes) / 30) * 30));
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  };
  const loads: PlanLoadDraft[] = plan.loads.map((l) => ({
    reference: l.reference, day: dayOf(l.dayOffset ?? 0), collect: clock(l.collectIn), depart: l.depart ?? (plan.layout === 'DEPOT_DAY' ? clock(l.collectIn + 60) : ''),
    mode: l.mode ?? '', customer: l.customer ?? '', from: l.from ?? '', temperature: l.temperature ?? '',
    drops: l.drops.map((d) => ({ to: d.to, pallets: d.pallets ?? null, shipment: d.shipment ?? '', booking: d.booking ?? '', loading: d.loading ?? '' })),
  }));
  const today = dayOf(0);
  if (plan.layout === 'DEPOT_DAY') return [{ day: today, rows: depotDayRows(content.siteName.replace(/ sample site$/, ''), loads, today) }];
  return [...new Set(loads.map((l) => l.day))].sort().map((day) => ({ day, rows: loadSheetRows(loads.filter((l) => l.day === day), day) }));
}
